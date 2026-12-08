import type { RealtimeEvent } from "@/lib/realtime-bus";

export const SIGNAL_SEGMENT_REGEX = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_SIGNAL_PAYLOAD_BYTES = 512;
export const DEFAULT_WRITE_TIMEOUT_MS = 2_000;
export const DEFAULT_FAILURE_THRESHOLD = 3;
export const DEFAULT_CIRCUIT_COOLDOWN_MS = 30_000;
export const DEFAULT_MAX_SUBSCRIBERS = 200;

export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export type CommunityRealtimeEvent = Extract<
  RealtimeEvent,
  { type: `community:${string}` }
>;

export type CommunitySignalPayload = {
  type: CommunityRealtimeEvent["type"];
  postId: string;
  ts: number;
};

export type NotificationsSignalPayload = {
  type: "notifications:new";
  ts: number;
};

export type AdminSignalPayload = {
  type: "admin:updated";
  scope: string;
  ts: number;
};

export type RealtimeSignal =
  | {
      path: "/signals/community";
      payload: CommunitySignalPayload;
    }
  | {
      path: `/signals/users/${string}/notifications`;
      payload: NotificationsSignalPayload;
    }
  | {
      path: "/signals/admin";
      payload: AdminSignalPayload;
    };

export type RemoteSignalWriter = (
  path: RealtimeSignal["path"],
  payload: RealtimeSignal["payload"],
) => Promise<void>;

export type RealtimeEventListener = (event: RealtimeEvent) => void;

export interface RealtimeSignalDispatcherDeps {
  remoteWriter?: RemoteSignalWriter;
  now?: () => number;
  timeoutMs?: number;
  failureThreshold?: number;
  cooldownMs?: number;
  maxSubscribers?: number;
  logger?: Pick<Console, "warn">;
}

export interface RealtimeSignalDispatcher {
  publish: (event: RealtimeEvent) => Promise<void>;
  subscribe: (listener: RealtimeEventListener) => () => void;
  getCircuitState: () => CircuitState;
  getSubscriberCount: () => number;
  getConsecutiveFailures: () => number;
}

/**
 * Validates a dynamic RTDB path segment against `^[A-Za-z0-9_-]{1,64}$`,
 * blocking traversal and RTDB-forbidden characters (`.`, `#`, `$`, `[`, `]`, `/`, `..`).
 */
export function isValidSignalSegment(segment: string): boolean {
  return typeof segment === "string" && SIGNAL_SEGMENT_REGEX.test(segment);
}

function isWithinByteLimit(payload: unknown): boolean {
  return (
    Buffer.byteLength(JSON.stringify(payload), "utf8") <=
    MAX_SIGNAL_PAYLOAD_BYTES
  );
}

/**
 * Maps an internal `RealtimeEvent` into one of the 3 isolated, PII-free
 * cross-instance RTDB signal targets, or `null` if the event is not routed
 * or fails validation / size limits.
 */
export function mapEventToSignal(
  event: RealtimeEvent,
  now: number = Date.now(),
): RealtimeSignal | null {
  switch (event.type) {
    case "community:post_liked":
    case "community:post_commented":
    case "community:comment_updated":
    case "community:comment_deleted":
    case "community:comment_liked":
    case "community:post_created":
    case "community:post_updated":
    case "community:post_deleted": {
      const postId = event.payload?.postId;
      if (typeof postId !== "string" || postId.length === 0) {
        return null;
      }
      const payload: CommunitySignalPayload = {
        type: event.type,
        postId,
        ts: now,
      };
      if (!isWithinByteLimit(payload)) {
        return null;
      }
      return {
        path: "/signals/community",
        payload,
      };
    }

    case "notifications:new": {
      const userId = event.payload?.userId;
      if (!isValidSignalSegment(userId)) {
        return null;
      }
      const payload: NotificationsSignalPayload = {
        type: "notifications:new",
        ts: now,
      };
      if (!isWithinByteLimit(payload)) {
        return null;
      }
      return {
        path: `/signals/users/${userId}/notifications`,
        payload,
      };
    }

    case "admin:updated": {
      const scope = event.payload?.scope;
      if (!isValidSignalSegment(scope)) {
        return null;
      }
      const payload: AdminSignalPayload = {
        type: "admin:updated",
        scope,
        ts: now,
      };
      if (!isWithinByteLimit(payload)) {
        return null;
      }
      return {
        path: "/signals/admin",
        payload,
      };
    }

    default:
      return null;
  }
}

async function runWithTimeout<T>(
  work: () => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(`RTDB signal write timed out after ${timeoutMs}ms`),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

/**
 * Creates a serverless-safe cross-instance realtime signal dispatcher with
 * bounded local subscribers, hard write timeouts, and a 3-state circuit breaker.
 */
export function createRealtimeSignalDispatcher(
  deps: RealtimeSignalDispatcherDeps = {},
): RealtimeSignalDispatcher {
  const remoteWriter = deps.remoteWriter;
  const now = deps.now ?? (() => Date.now());
  const timeoutMs = deps.timeoutMs ?? DEFAULT_WRITE_TIMEOUT_MS;
  const failureThreshold =
    deps.failureThreshold ?? DEFAULT_FAILURE_THRESHOLD;
  const cooldownMs = deps.cooldownMs ?? DEFAULT_CIRCUIT_COOLDOWN_MS;
  const maxSubscribers = deps.maxSubscribers ?? DEFAULT_MAX_SUBSCRIBERS;
  const logger = deps.logger ?? console;

  const subscribers = new Set<{ listener: RealtimeEventListener }>();

  let circuitState: CircuitState = "CLOSED";
  let consecutiveFailures = 0;
  let openedAtMs: number | null = null;
  let halfOpenProbeInFlight = false;

  function deliverLocally(event: RealtimeEvent): void {
    for (const entry of subscribers) {
      try {
        entry.listener(event);
      } catch {
        // Isolate subscriber errors so one bad listener never breaks others.
      }
    }
  }

  function canAttemptRemoteWrite(currentNow: number): {
    allowed: boolean;
    isProbe: boolean;
  } {
    if (circuitState === "CLOSED") {
      return { allowed: true, isProbe: false };
    }

    if (circuitState === "OPEN") {
      if (openedAtMs !== null && currentNow - openedAtMs >= cooldownMs) {
        circuitState = "HALF_OPEN";
        halfOpenProbeInFlight = true;
        return { allowed: true, isProbe: true };
      }
      return { allowed: false, isProbe: false };
    }

    // HALF_OPEN: allow only a single probe at a time.
    if (halfOpenProbeInFlight) {
      return { allowed: false, isProbe: false };
    }
    halfOpenProbeInFlight = true;
    return { allowed: true, isProbe: true };
  }

  function recordSuccess(): void {
    consecutiveFailures = 0;
    circuitState = "CLOSED";
    openedAtMs = null;
    halfOpenProbeInFlight = false;
  }

  function recordFailure(isProbe: boolean, currentNow: number): void {
    halfOpenProbeInFlight = false;
    consecutiveFailures += 1;
    if (isProbe || consecutiveFailures >= failureThreshold) {
      circuitState = "OPEN";
      openedAtMs = currentNow;
    }
  }

  async function publish(event: RealtimeEvent): Promise<void> {
    deliverLocally(event);

    if (!remoteWriter) {
      return;
    }

    const currentNow = now();
    const signal = mapEventToSignal(event, currentNow);
    if (!signal) {
      return;
    }

    const gate = canAttemptRemoteWrite(currentNow);
    if (!gate.allowed) {
      return;
    }

    try {
      await runWithTimeout(
        () => remoteWriter(signal.path, signal.payload),
        timeoutMs,
      );
      recordSuccess();
    } catch (error) {
      recordFailure(gate.isProbe, now());
      const message =
        error instanceof Error ? error.message : "Unknown RTDB signal error";
      logger.warn(
        `[realtime-signals] Remote write failed (${signal.path}): ${message}`,
      );
    }
  }

  function subscribe(listener: RealtimeEventListener): () => void {
    if (subscribers.size >= maxSubscribers) {
      logger.warn(
        `[realtime-signals] Subscriber cap (${maxSubscribers}) reached; rejecting new listener`,
      );
      return () => {};
    }

    const entry = { listener };
    subscribers.add(entry);

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      subscribers.delete(entry);
    };
  }

  return {
    publish,
    subscribe,
    getCircuitState: () => circuitState,
    getSubscriberCount: () => subscribers.size,
    getConsecutiveFailures: () => consecutiveFailures,
  };
}
