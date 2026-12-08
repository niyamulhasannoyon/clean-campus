import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createRealtimeSignalDispatcher,
  isValidSignalSegment,
  mapEventToSignal,
  MAX_SIGNAL_PAYLOAD_BYTES,
  type CircuitState,
  type RealtimeSignal,
} from "@/lib/realtime-signals";
import type { RealtimeEvent } from "@/lib/realtime-bus";

describe("lib/realtime-signals", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T10:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe("mapEventToSignal & PII/size guards", () => {
    it("routes community:*, notifications:new, and admin:updated to 3 isolated paths and strips PII/bodies", () => {
      const ts = Date.now();

      const communityEvent = {
        type: "community:post_commented",
        payload: {
          postId: "rep_12",
          commentCount: 4,
          comment: {
            id: "cmt_1",
            body: "Huge text with phone +8801711000000 and email user@example.com",
            author: { id: "u_9", name: "Alice", email: "user@example.com" },
          } as unknown as Extract<
            RealtimeEvent,
            { type: "community:post_commented" }
          >["payload"]["comment"],
          parentId: null,
          actorId: "u_9",
        },
      } satisfies RealtimeEvent;

      const communitySignal = mapEventToSignal(communityEvent, ts);
      expect(communitySignal).toEqual({
        path: "/signals/community",
        payload: {
          type: "community:post_commented",
          postId: "rep_12",
          ts,
        },
      });
      const communityJson = JSON.stringify(communitySignal?.payload);
      expect(Buffer.byteLength(communityJson, "utf8")).toBeLessThanOrEqual(
        MAX_SIGNAL_PAYLOAD_BYTES,
      );
      expect(communityJson).not.toContain("Huge text");
      expect(communityJson).not.toContain("u_9");
      expect(communityJson).not.toContain("user@example.com");
      expect(communityJson).not.toContain("+8801711000000");

      const notifSignal = mapEventToSignal(
        { type: "notifications:new", payload: { userId: "usr_42" } },
        ts,
      );
      expect(notifSignal).toEqual({
        path: "/signals/users/usr_42/notifications",
        payload: { type: "notifications:new", ts },
      });
      expect(
        Buffer.byteLength(JSON.stringify(notifSignal?.payload), "utf8"),
      ).toBeLessThanOrEqual(MAX_SIGNAL_PAYLOAD_BYTES);

      const adminSignal = mapEventToSignal(
        { type: "admin:updated", payload: { scope: "reports" } },
        ts,
      );
      expect(adminSignal).toEqual({
        path: "/signals/admin",
        payload: { type: "admin:updated", scope: "reports", ts },
      });
      expect(
        Buffer.byteLength(JSON.stringify(adminSignal?.payload), "utf8"),
      ).toBeLessThanOrEqual(MAX_SIGNAL_PAYLOAD_BYTES);

      console.log(
        "[realtime-signals] Mapped sanitized payloads:",
        JSON.stringify({
          community: communitySignal,
          notifications: notifSignal,
          admin: adminSignal,
        }),
      );
    });

    it("rejects community payload if serialized size exceeds 512 bytes", () => {
      const oversizedPostId = "p".repeat(520);
      const signal = mapEventToSignal(
        {
          type: "community:post_updated",
          payload: { postId: oversizedPostId },
        },
        Date.now(),
      );
      expect(signal).toBeNull();
    });

    it("blocks path-traversal and invalid segment characters with zero remote writes", async () => {
      const invalidSegments = [
        "../admin",
        "usr.1#bad",
        "usr$bad",
        "usr[0]",
        "usr]bad",
        "usr/bad",
        "..",
        "",
        "a".repeat(65),
      ];

      for (const seg of invalidSegments) {
        expect(isValidSignalSegment(seg)).toBe(false);
      }
      expect(isValidSignalSegment("usr_42-OK")).toBe(true);

      const remoteWriter = vi.fn<
        (path: RealtimeSignal["path"], payload: RealtimeSignal["payload"]) => Promise<void>
      >(async () => {});
      const dispatcher = createRealtimeSignalDispatcher({
        remoteWriter,
        now: () => Date.now(),
      });

      await expect(
        dispatcher.publish({
          type: "notifications:new",
          payload: { userId: "../admin" },
        }),
      ).resolves.toBeUndefined();

      await expect(
        dispatcher.publish({
          type: "notifications:new",
          payload: { userId: "usr.1#bad" },
        }),
      ).resolves.toBeUndefined();

      await expect(
        dispatcher.publish({
          type: "admin:updated",
          payload: { scope: "../users" as unknown as "users" },
        }),
      ).resolves.toBeUndefined();

      expect(remoteWriter).not.toHaveBeenCalled();
    });
  });

  describe("timeout & circuit breaker", () => {
    it("times out hanging remote writes at 2000ms without rejecting caller", async () => {
      const warnSpy = vi.fn();
      const hangingWriter = vi.fn(
        () => new Promise<void>(() => {}), // Never resolves
      );

      const dispatcher = createRealtimeSignalDispatcher({
        remoteWriter: hangingWriter,
        now: () => Date.now(),
        timeoutMs: 2_000,
        logger: { warn: warnSpy },
      });

      const publishPromise = dispatcher.publish({
        type: "admin:updated",
        payload: { scope: "reports" },
      });

      await vi.advanceTimersByTimeAsync(2_000);
      await expect(publishPromise).resolves.toBeUndefined();

      expect(hangingWriter).toHaveBeenCalledTimes(1);
      expect(dispatcher.getConsecutiveFailures()).toBe(1);
      expect(dispatcher.getCircuitState()).toBe("CLOSED");
      expect(warnSpy).toHaveBeenCalledTimes(1);
    });

    it("transitions CLOSED -> OPEN -> HALF_OPEN -> CLOSED and keeps local delivery active", async () => {
      const warnSpy = vi.fn();
      const transitions: CircuitState[] = [];
      let shouldFail = true;
      let stateDuringProbe: CircuitState | null = null;

      const remoteWriter = vi.fn(async () => {
        if (shouldFail) {
          throw new Error("RTDB unavailable");
        }
      });

      const dispatcher = createRealtimeSignalDispatcher({
        remoteWriter,
        now: () => Date.now(),
        timeoutMs: 2_000,
        logger: { warn: warnSpy },
      });

      const localEvents: RealtimeEvent[] = [];
      dispatcher.subscribe((ev) => localEvents.push(ev));

      transitions.push(dispatcher.getCircuitState()); // CLOSED

      // 3 consecutive failures -> OPEN
      for (let i = 0; i < 3; i++) {
        await dispatcher.publish({
          type: "admin:updated",
          payload: { scope: "reports" },
        });
      }
      expect(dispatcher.getCircuitState()).toBe("OPEN");
      transitions.push(dispatcher.getCircuitState());

      // 4th event during 30_000ms cooldown -> skips remoteWriter, delivers locally
      await vi.advanceTimersByTimeAsync(10_000);
      await dispatcher.publish({
        type: "notifications:new",
        payload: { userId: "usr_42" },
      });
      expect(remoteWriter).toHaveBeenCalledTimes(3);
      expect(localEvents).toHaveLength(4);

      // Advance past 30_000ms cooldown -> next event probes remoteWriter (HALF_OPEN -> CLOSED)
      await vi.advanceTimersByTimeAsync(20_001);
      shouldFail = false;

      let resolveProbe!: () => void;
      remoteWriter.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            stateDuringProbe = dispatcher.getCircuitState();
            transitions.push(stateDuringProbe);
            resolveProbe = resolve;
          }),
      );

      const probePromise = dispatcher.publish({
        type: "community:post_created",
        payload: {
          postId: "rep_99",
          zoneId: "z_1",
          category: "GENERAL",
          urgency: "LOW",
        },
      });

      // Concurrent publish while probe is in flight should be skipped
      await dispatcher.publish({
        type: "admin:updated",
        payload: { scope: "overview" },
      });
      expect(remoteWriter).toHaveBeenCalledTimes(4);

      resolveProbe();
      await probePromise;

      expect(stateDuringProbe).toBe("HALF_OPEN");
      expect(dispatcher.getCircuitState()).toBe("CLOSED");
      expect(dispatcher.getConsecutiveFailures()).toBe(0);
      transitions.push(dispatcher.getCircuitState());

      console.log(
        `[realtime-signals] Circuit transitions: ${transitions.join(" -> ")}`,
      );
    });
  });

  describe("bounded subscriber registry", () => {
    it("enforces maxSubscribers=200 and supports idempotent unsubscribe()", () => {
      const warnSpy = vi.fn();
      const dispatcher = createRealtimeSignalDispatcher({
        logger: { warn: warnSpy },
      });

      const unsubscribers: Array<() => void> = [];
      for (let i = 0; i < 200; i++) {
        unsubscribers.push(dispatcher.subscribe(() => {}));
      }
      expect(dispatcher.getSubscriberCount()).toBe(200);

      // 201st subscription is rejected cleanly without crashing
      const overflowUnsub = dispatcher.subscribe(() => {});
      expect(dispatcher.getSubscriberCount()).toBe(200);
      expect(warnSpy).toHaveBeenCalledTimes(1);

      // Idempotent unsubscribe on overflow & active listeners
      overflowUnsub();
      overflowUnsub();
      expect(dispatcher.getSubscriberCount()).toBe(200);

      unsubscribers[0]();
      unsubscribers[0]();
      unsubscribers[0]();
      expect(dispatcher.getSubscriberCount()).toBe(199);

      // Slot is now available again
      const replacementUnsub = dispatcher.subscribe(() => {});
      expect(dispatcher.getSubscriberCount()).toBe(200);
      replacementUnsub();
      expect(dispatcher.getSubscriberCount()).toBe(199);
    });
  });
});
