import { after } from "next/server";
import { importPKCS8, SignJWT } from "jose";
import type { CommunityCommentItem } from "@/types/community";
import {
  createRealtimeSignalDispatcher,
  type RealtimeSignalDispatcher,
} from "@/lib/realtime-signals";

export type RealtimeEvent =
  | {
      type: "community:post_liked";
      payload: {
        postId: string;
        likeCount: number;
        actorId: string;
        liked: boolean;
      };
    }
  | {
      type: "community:post_commented";
      payload: {
        postId: string;
        commentCount: number;
        comment: CommunityCommentItem;
        parentId: string | null;
        actorId: string;
      };
    }
  | {
      type: "community:comment_updated";
      payload: {
        postId: string;
        comment: CommunityCommentItem;
      };
    }
  | {
      type: "community:comment_deleted";
      payload: {
        postId: string;
        commentId: string;
        commentCount: number;
      };
    }
  | {
      type: "community:comment_liked";
      payload: {
        postId: string;
        commentId: string;
        likeCount: number;
        actorId: string;
        liked: boolean;
      };
    }
  | {
      type: "community:post_created";
      payload: {
        postId: string;
        zoneId: string;
        category: string;
        urgency: string;
      };
    }
  | {
      type: "community:post_updated";
      payload: {
        postId: string;
        status?: string;
      };
    }
  | {
      type: "community:post_deleted";
      payload: {
        postId: string;
      };
    }
  | {
      type: "cleaning:report_accepted";
      payload: {
        postId: string;
        reporterId: string;
        staffId: string;
      };
    }
  | {
      type: "cleaning:report_completed";
      payload: {
        postId: string;
        reporterId: string;
        staffId: string;
      };
    }
  | {
      type: "cleaning:report_reopened";
      payload: {
        postId: string;
        reporterId: string;
        staffId: string | null;
      };
    }
  | {
      type: "notifications:new";
      payload: {
        userId: string;
      };
    }
  | {
      type: "admin:updated";
      payload: {
        scope:
          | "overview"
          | "reports"
          | "staff"
          | "zones"
          | "users"
          | "comments"
          | "likes"
          | "content_reports";
      };
    };

export type RtdbSignalTarget =
  | {
      path: "/signals/community.json";
      body: { type: string; postId: string; ts: number };
    }
  | {
      path: "/signals/cleaning.json";
      body: { type: string; postId: string; ts: number };
    }
  | {
      path: `/signals/users/${string}.json`;
      body: { type: "notifications:new"; ts: number };
    }
  | {
      path: "/signals/admin.json";
      body: { scope: string; ts: number };
    };

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const RTDB_SCOPES =
  "https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email";
const RTDB_TOKEN_TIMEOUT_MS = 4000;
const RTDB_PUT_TIMEOUT_MS = 3000;

interface RtdbConfig {
  databaseUrl: string;
  projectId: string;
  clientEmail: string;
  privateKey: string;
  cacheKey: string;
}

interface CachedRtdbToken {
  cacheKey: string;
  token: string;
  expiresAtMs: number;
}

const globalForRealtime = globalThis as unknown as {
  __cleancampusRealtimeDispatcher?: RealtimeSignalDispatcher;
  __cleancampusRtdbToken?: CachedRtdbToken | null;
  __cleancampusRtdbTokenPromise?: Promise<string> | null;
};

function scheduleBackgroundWork(promise: Promise<void>): void {
  try {
    after(() => promise);
  } catch {
    // Outside Next.js request scope (e.g. Vitest or CLI scripts)
    void promise;
  }
}

function getRtdbConfig(): RtdbConfig | null {
  const rawDatabaseUrl = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL?.trim();
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();

  if (!rawDatabaseUrl || !projectId || !clientEmail || !rawPrivateKey) {
    return null;
  }

  const databaseUrl = rawDatabaseUrl.replace(/\/+$/, "");
  return {
    databaseUrl,
    projectId,
    clientEmail,
    privateKey: rawPrivateKey.replace(/\\n/g, "\n"),
    cacheKey: `${databaseUrl}|${projectId}|${clientEmail}`,
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchRtdbAccessToken(config: RtdbConfig): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const signingKey = await importPKCS8(config.privateKey, "RS256");

  const assertion = await new SignJWT({ scope: RTDB_SCOPES })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(config.clientEmail)
    .setSubject(config.clientEmail)
    .setAudience(GOOGLE_TOKEN_URL)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + 3600)
    .sign(signingKey);

  const response = await fetchWithTimeout(
    GOOGLE_TOKEN_URL,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    },
    RTDB_TOKEN_TIMEOUT_MS,
  );

  if (!response.ok) {
    throw new Error(`OAuth token exchange failed (${response.status})`);
  }

  const json = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!json.access_token) {
    throw new Error("OAuth token response missing access_token");
  }

  const expiresInMs = Math.max(60, (json.expires_in ?? 3600) - 120) * 1000;
  globalForRealtime.__cleancampusRtdbToken = {
    cacheKey: config.cacheKey,
    token: json.access_token,
    expiresAtMs: Date.now() + expiresInMs,
  };
  return json.access_token;
}

async function getRtdbAccessToken(config: RtdbConfig): Promise<string> {
  const cached = globalForRealtime.__cleancampusRtdbToken;
  if (
    cached &&
    cached.cacheKey === config.cacheKey &&
    cached.expiresAtMs > Date.now()
  ) {
    return cached.token;
  }

  if (!globalForRealtime.__cleancampusRtdbTokenPromise) {
    globalForRealtime.__cleancampusRtdbTokenPromise = fetchRtdbAccessToken(
      config,
    ).finally(() => {
      globalForRealtime.__cleancampusRtdbTokenPromise = null;
    });
  }

  return globalForRealtime.__cleancampusRtdbTokenPromise;
}

export function mapEventToRtdbSignal(
  event: RealtimeEvent,
  ts = Date.now(),
): RtdbSignalTarget {
  switch (event.type) {
    case "community:post_liked":
    case "community:post_commented":
    case "community:comment_updated":
    case "community:comment_deleted":
    case "community:comment_liked":
    case "community:post_created":
    case "community:post_updated":
    case "community:post_deleted":
      return {
        path: "/signals/community.json",
        body: {
          type: event.type,
          postId: event.payload.postId,
          ts,
        },
      };
    case "cleaning:report_accepted":
    case "cleaning:report_completed":
    case "cleaning:report_reopened":
      return {
        path: "/signals/cleaning.json",
        body: {
          type: event.type,
          postId: event.payload.postId,
          ts,
        },
      };
    case "notifications:new":
      return {
        path: `/signals/users/${encodeURIComponent(event.payload.userId)}.json`,
        body: {
          type: "notifications:new",
          ts,
        },
      };
    case "admin:updated":
      return {
        path: "/signals/admin.json",
        body: {
          scope: event.payload.scope,
          ts,
        },
      };
  }
}

async function writeRtdbJson(
  path: string,
  body: unknown,
  throwOnError: boolean,
): Promise<void> {
  const config = getRtdbConfig();
  if (!config) return;

  const rtdbPath = path.endsWith(".json") ? path : `${path}.json`;
  try {
    const accessToken = await getRtdbAccessToken(config);
    const response = await fetchWithTimeout(
      `${config.databaseUrl}${rtdbPath}`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
      RTDB_PUT_TIMEOUT_MS,
    );

    if (response.status === 401) {
      globalForRealtime.__cleancampusRtdbToken = null;
    }

    if (!response.ok) {
      const error = new Error(
        `RTDB signal PUT failed (${response.status}) for ${rtdbPath}`,
      );
      if (throwOnError) {
        throw error;
      }
      console.warn(`[realtime] ${error.message}`);
    }
  } catch (error) {
    if (throwOnError) {
      throw error;
    }
    const message =
      error instanceof Error ? error.message : "Unknown RTDB publish error";
    console.warn(`[realtime] RTDB signal publish skipped (${rtdbPath}): ${message}`);
  }
}

function getDispatcher(): RealtimeSignalDispatcher {
  if (!globalForRealtime.__cleancampusRealtimeDispatcher) {
    globalForRealtime.__cleancampusRealtimeDispatcher =
      createRealtimeSignalDispatcher({
        remoteWriter: async (path, payload) => {
          await writeRtdbJson(path, payload, true);
        },
      });
  }
  return globalForRealtime.__cleancampusRealtimeDispatcher;
}

export function publishRealtimeEvent(event: RealtimeEvent): void {
  const remoteWork = getDispatcher().publish(event);
  scheduleBackgroundWork(remoteWork);

  if (event.type.startsWith("cleaning:")) {
    const signal = mapEventToRtdbSignal(event);
    scheduleBackgroundWork(writeRtdbJson(signal.path, signal.body, false));
  }
}

export function subscribeRealtimeEvents(
  listener: (event: RealtimeEvent) => void,
): () => void {
  return getDispatcher().subscribe(listener);
}
