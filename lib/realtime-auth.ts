import type { UserRole } from "@prisma/client";
import { NextRequest } from "next/server";
import { createApiHandler, type ApiGuardDependencies } from "@/lib/api-guard";
import { successResponse } from "@/lib/api-response";
import { getAuthTokenFromRequest, verifyAuthToken } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  getOneTimeTokenService,
  type OneTimeTokenService,
} from "@/lib/one-time-token";
import {
  subscribeRealtimeEvents,
  type RealtimeEvent,
} from "@/lib/realtime-bus";

export const REALTIME_TICKET_RATE_LIMIT = 30;
export const REALTIME_TICKET_RATE_WINDOW_MS = 60_000;
export const REALTIME_STREAM_HEARTBEAT_MS = 20_000;
export const REALTIME_STREAM_MAX_LIFETIME_MS = 55_000;

export interface RealtimeTicketResponseData {
  ticket: string;
  expiresAt: number;
}

export interface RealtimeTicketDependencies {
  tokenService?: OneTimeTokenService;
  guardDeps?: ApiGuardDependencies;
}

export interface RealtimeStreamUserRecord {
  id: string;
  role: UserRole;
  isSuspended: boolean;
}

export interface RealtimeStreamAuthDependencies {
  getAuthToken?: (request: NextRequest | Request) => string | null;
  verifyToken?: (token: string) => Promise<{ userId: string; role: UserRole }>;
  tokenService?: OneTimeTokenService;
  findUserById?: (userId: string) => Promise<RealtimeStreamUserRecord | null>;
}

export type RealtimeStreamAuthResult =
  | {
      ok: true;
      userId: string;
      role: UserRole;
      authMethod: "session" | "ticket";
    }
  | {
      ok: false;
      status: 401 | 403;
      code: "UNAUTHENTICATED" | "ACCOUNT_SUSPENDED";
      message: string;
    };

export interface RealtimeStreamDependencies extends RealtimeStreamAuthDependencies {
  subscribe?: (listener: (event: RealtimeEvent) => void) => () => void;
  heartbeatMs?: number;
  maxLifetimeMs?: number;
  now?: () => number;
}

function defaultFindUserById(
  userId: string,
): Promise<RealtimeStreamUserRecord | null> {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      isSuspended: true,
    },
  });
}

function getTicketFromRequest(request: NextRequest | Request): string | null {
  try {
    const searchParams =
      "nextUrl" in request && request.nextUrl
        ? request.nextUrl.searchParams
        : new URL(request.url).searchParams;
    const ticket = searchParams.get("ticket")?.trim();
    return ticket && ticket.length > 0 ? ticket : null;
  } catch {
    return null;
  }
}

export function createRealtimeTicketHandler(
  deps: RealtimeTicketDependencies = {},
) {
  return createApiHandler({
    auth: true,
    blockSuspended: true,
    rateLimit: {
      keyPrefix: "realtime:ticket",
      limit: REALTIME_TICKET_RATE_LIMIT,
      windowMs: REALTIME_TICKET_RATE_WINDOW_MS,
      scope: "user",
      message: "Too many realtime ticket requests. Please wait a moment.",
    },
    cacheControl: "no-store",
    deps: deps.guardDeps,
    handler: async ({ auth }) => {
      const tokenService = deps.tokenService ?? getOneTimeTokenService();
      const issued = await tokenService.issue({
        userId: auth.user.id,
        purpose: "sse_stream",
      });

      return successResponse<RealtimeTicketResponseData>({
        ticket: issued.code,
        expiresAt: issued.expiresAt,
      });
    },
  });
}

/**
 * Resolves SSE stream identity from either:
 * 1. Same-origin AUTH_COOKIE or Authorization: Bearer header, OR
 * 2. Single-use ?ticket=<opaque> atomically consumed with purpose "sse_stream".
 *
 * Raw ?token= query parameters are NEVER read or accepted.
 */
export async function resolveRealtimeStreamAuth(
  request: NextRequest | Request,
  deps: RealtimeStreamAuthDependencies = {},
): Promise<RealtimeStreamAuthResult> {
  const getAuthToken = deps.getAuthToken ?? getAuthTokenFromRequest;
  const verifyToken = deps.verifyToken ?? verifyAuthToken;
  const findUserById = deps.findUserById ?? defaultFindUserById;

  const sessionToken = getAuthToken(request);
  if (sessionToken) {
    let verified: { userId: string; role: UserRole };
    try {
      verified = await verifyToken(sessionToken);
    } catch {
      return {
        ok: false,
        status: 401,
        code: "UNAUTHENTICATED",
        message: "Unauthorized",
      };
    }

    const dbUser = await findUserById(verified.userId);
    if (!dbUser) {
      return {
        ok: false,
        status: 401,
        code: "UNAUTHENTICATED",
        message: "Unauthorized",
      };
    }

    if (dbUser.isSuspended) {
      return {
        ok: false,
        status: 403,
        code: "ACCOUNT_SUSPENDED",
        message: "Account suspended",
      };
    }

    return {
      ok: true,
      userId: dbUser.id,
      role: dbUser.role,
      authMethod: "session",
    };
  }

  const ticket = getTicketFromRequest(request);
  if (!ticket) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHENTICATED",
      message: "Unauthorized",
    };
  }

  const tokenService = deps.tokenService ?? getOneTimeTokenService();
  const payload = await tokenService.consume(ticket, "sse_stream");
  if (!payload) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHENTICATED",
      message: "Unauthorized",
    };
  }

  const dbUser = await findUserById(payload.userId);
  if (!dbUser) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHENTICATED",
      message: "Unauthorized",
    };
  }

  if (dbUser.isSuspended) {
    return {
      ok: false,
      status: 403,
      code: "ACCOUNT_SUSPENDED",
      message: "Account suspended",
    };
  }

  return {
    ok: true,
    userId: dbUser.id,
    role: dbUser.role,
    authMethod: "ticket",
  };
}

export function createRealtimeStreamHandler(
  deps: RealtimeStreamDependencies = {},
) {
  const subscribe = deps.subscribe ?? subscribeRealtimeEvents;
  const heartbeatMs = deps.heartbeatMs ?? REALTIME_STREAM_HEARTBEAT_MS;
  const maxLifetimeMs = deps.maxLifetimeMs ?? REALTIME_STREAM_MAX_LIFETIME_MS;
  const now = deps.now ?? (() => Date.now());

  return async function GET(request: NextRequest | Request): Promise<Response> {
    const auth = await resolveRealtimeStreamAuth(request, deps);
    if (!auth.ok) {
      return new Response(auth.message, {
        status: auth.status,
        headers: {
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const encoder = new TextEncoder();
    let cleanup: (() => void) | null = null;

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false;
        let heartbeatId: ReturnType<typeof setInterval> | null = null;
        let lifetimeTimerId: ReturnType<typeof setTimeout> | null = null;
        let unsubscribe: (() => void) | null = null;

        const onAbort = () => {
          cleanup?.();
        };

        cleanup = () => {
          if (closed) return;
          closed = true;

          if (heartbeatId !== null) {
            clearInterval(heartbeatId);
            heartbeatId = null;
          }
          if (lifetimeTimerId !== null) {
            clearTimeout(lifetimeTimerId);
            lifetimeTimerId = null;
          }

          request.signal.removeEventListener("abort", onAbort);

          if (unsubscribe) {
            const unsub = unsubscribe;
            unsubscribe = null;
            try {
              unsub();
            } catch {
              // Ignore unsubscribe error
            }
          }

          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        };

        if (request.signal.aborted) {
          cleanup();
          return;
        }

        const safeEnqueue = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            cleanup?.();
          }
        };

        // Set fast 2s browser reconnect delay and initial connected event
        safeEnqueue("retry: 2000\n");
        safeEnqueue(
          `event: connected\ndata: ${JSON.stringify({ ts: now() })}\n\n`,
        );

        if (closed) return;

        unsubscribe = subscribe((event: RealtimeEvent) => {
          if (
            event.type === "notifications:new" &&
            event.payload.userId !== auth.userId
          ) {
            return;
          }
          if (event.type === "admin:updated" && auth.role !== "ADMIN") {
            return;
          }

          safeEnqueue(`event: message\ndata: ${JSON.stringify(event)}\n\n`);
        });

        heartbeatId = setInterval(() => {
          safeEnqueue(": ping\n\n");
        }, heartbeatMs);

        lifetimeTimerId = setTimeout(() => {
          safeEnqueue(
            `event: reconnect\ndata: ${JSON.stringify({ reason: "max_lifetime", ts: now() })}\n\n`,
          );
          cleanup?.();
        }, maxLifetimeMs);

        request.signal.addEventListener("abort", onAbort, { once: true });
      },
      cancel() {
        cleanup?.();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
        "X-Content-Type-Options": "nosniff",
      },
    });
  };
}
