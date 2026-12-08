import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_COOKIE, createAuthToken } from "@/lib/auth";
import {
  createOneTimeTokenService,
  InMemoryOneTimeTokenStore,
} from "@/lib/one-time-token";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  createRealtimeStreamHandler,
  createRealtimeTicketHandler,
  REALTIME_TICKET_RATE_LIMIT,
  type RealtimeStreamUserRecord,
} from "@/lib/realtime-auth";
import type { RealtimeEvent } from "@/lib/realtime-bus";
import type { UserWithStaff } from "@/lib/user";
import type { User } from "@/types/auth";

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: "usr_member_1",
    fullName: "Test Member",
    phone: "01700000001",
    email: "member@cleancampus.bd",
    avatarUrl: null,
    departmentOrHall: "Main Campus",
    studentOrStaffId: null,
    role: "MEMBER",
    ratingAvg: 0,
    ratingCount: 0,
    isSuspended: false,
    commentBannedUntil: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    staffProfile: null,
    ...overrides,
  };
}

function makeRawUser(overrides: Partial<UserWithStaff> = {}): UserWithStaff {
  const now = new Date("2026-01-01T00:00:00.000Z");
  return {
    id: "usr_member_1",
    fullName: "Test Member",
    phone: "01700000001",
    email: "member@cleancampus.bd",
    avatarUrl: null,
    departmentOrHall: "Main Campus",
    studentOrStaffId: null,
    passwordHash: "hashed",
    role: "MEMBER",
    ratingAvg: 0,
    ratingCount: 0,
    isSuspended: false,
    commentBannedUntil: null,
    createdAt: now,
    updatedAt: now,
    staffProfile: null,
    ...overrides,
  };
}

function makeTicketRequest(headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("https://cleancampus.app/api/realtime/ticket", {
    method: "POST",
    headers,
  });
}

function makeStreamRequest(
  query = "",
  options: { headers?: Record<string, string>; signal?: AbortSignal } = {},
): NextRequest {
  const suffix = query ? (query.startsWith("?") ? query : `?${query}`) : "";
  return new NextRequest(`https://cleancampus.app/api/realtime/stream${suffix}`, {
    method: "GET",
    headers: options.headers,
    signal: options.signal,
  });
}

async function readStreamChunks(
  response: Response,
  maxChunks = 3,
): Promise<string[]> {
  const reader = response.body?.getReader();
  if (!reader) return [];
  const decoder = new TextDecoder();
  const chunks: string[] = [];

  for (let i = 0; i < maxChunks; i += 1) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(decoder.decode(value, { stream: true }));
  }

  await reader.cancel();
  return chunks;
}

describe("realtime ticket & SSE stream authentication", () => {
  const originalJwtSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = "test-jwt-secret-with-at-least-32-characters";
  });

  afterEach(() => {
    process.env.JWT_SECRET = originalJwtSecret;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  afterAll(() => {
    console.info(
      "[realtime-auth] Verified ?token= rejection (401) and single-use ?ticket= SSE stream auth.",
    );
  });

  it("issues a 30s single-use sse_stream ticket and opens SSE stream once", async () => {
    let currentNow = 1_700_000_000_000;
    const store = new InMemoryOneTimeTokenStore(() => currentNow);
    const tokenService = createOneTimeTokenService({
      store,
      now: () => currentNow,
    });
    const member = makeUser({ id: "usr_member_1", role: "MEMBER" });

    const ticketHandler = createRealtimeTicketHandler({
      tokenService,
      guardDeps: {
        authenticate: async () => ({
          user: member,
          rawUser: makeRawUser({ id: member.id, role: "MEMBER" }),
        }),
        rateLimit: checkRateLimit,
      },
    });

    const ticketRes = await ticketHandler(makeTicketRequest());
    expect(ticketRes.status).toBe(200);
    expect(ticketRes.headers.get("Cache-Control")).toBe("no-store");
    expect(ticketRes.headers.get("X-Content-Type-Options")).toBe("nosniff");

    const ticketJson = (await ticketRes.json()) as {
      success: boolean;
      data: { ticket: string; expiresAt: number };
    };
    expect(ticketJson.success).toBe(true);
    expect(ticketJson.data.ticket).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(ticketJson.data.expiresAt).toBe(currentNow + 30_000);

    const streamHandler = createRealtimeStreamHandler({
      tokenService,
      findUserById: async (userId): Promise<RealtimeStreamUserRecord | null> =>
        userId === "usr_member_1"
          ? { id: "usr_member_1", role: "MEMBER", isSuspended: false }
          : null,
      subscribe: () => () => {},
      now: () => currentNow,
    });

    const abortController = new AbortController();
    const streamRes = await streamHandler(
      makeStreamRequest(`ticket=${encodeURIComponent(ticketJson.data.ticket)}`, {
        signal: abortController.signal,
      }),
    );

    expect(streamRes.status).toBe(200);
    expect(streamRes.headers.get("Content-Type")).toContain("text/event-stream");
    expect(streamRes.headers.get("Cache-Control")).toContain("no-cache");

    const chunks = await readStreamChunks(streamRes, 2);
    abortController.abort();
    expect(chunks.join("")).toContain("event: connected");

    // Replaying the same ticket must fail with 401
    const replayRes = await streamHandler(
      makeStreamRequest(`ticket=${encodeURIComponent(ticketJson.data.ticket)}`),
    );
    expect(replayRes.status).toBe(401);
    expect(replayRes.headers.get("Cache-Control")).toBe("no-store");
  });

  it("rejects raw JWT ?token= query parameter with 401", async () => {
    const tokenService = createOneTimeTokenService();
    const { token: rawJwt } = await createAuthToken(
      makeUser({ id: "usr_member_1", role: "MEMBER" }),
      false,
    );

    const streamHandler = createRealtimeStreamHandler({
      tokenService,
      findUserById: async () => ({
        id: "usr_member_1",
        role: "MEMBER",
        isSuspended: false,
      }),
      subscribe: () => () => {},
    });

    const res = await streamHandler(
      makeStreamRequest(`token=${encodeURIComponent(rawJwt)}`),
    );
    expect(res.status).toBe(401);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("rejects cross-purpose android_oauth ticket on GET /api/realtime/stream with 401", async () => {
    const store = new InMemoryOneTimeTokenStore();
    const tokenService = createOneTimeTokenService({ store });
    const issued = await tokenService.issue({
      userId: "usr_member_1",
      purpose: "android_oauth",
      redirectPath: "/dashboard/member",
    });

    const streamHandler = createRealtimeStreamHandler({
      tokenService,
      findUserById: async () => ({
        id: "usr_member_1",
        role: "MEMBER",
        isSuspended: false,
      }),
      subscribe: () => () => {},
    });

    const res = await streamHandler(
      makeStreamRequest(`ticket=${encodeURIComponent(issued.code)}`),
    );
    expect(res.status).toBe(401);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("rejects expired sse_stream ticket with 401", async () => {
    let currentNow = 1_700_000_000_000;
    const store = new InMemoryOneTimeTokenStore(() => currentNow);
    const tokenService = createOneTimeTokenService({
      store,
      now: () => currentNow,
    });
    const issued = await tokenService.issue({
      userId: "usr_member_1",
      purpose: "sse_stream",
    });

    currentNow += 30_001;

    const streamHandler = createRealtimeStreamHandler({
      tokenService,
      findUserById: async () => ({
        id: "usr_member_1",
        role: "MEMBER",
        isSuspended: false,
      }),
      subscribe: () => () => {},
    });

    const res = await streamHandler(
      makeStreamRequest(`ticket=${encodeURIComponent(issued.code)}`),
    );
    expect(res.status).toBe(401);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("denies suspended users on POST /api/realtime/ticket before minting", async () => {
    const tokenService = createOneTimeTokenService();
    const issueSpy = vi.spyOn(tokenService, "issue");
    const suspendedUser = makeUser({ id: "usr_suspended", isSuspended: true });

    const ticketHandler = createRealtimeTicketHandler({
      tokenService,
      guardDeps: {
        authenticate: async () => ({
          user: suspendedUser,
          rawUser: makeRawUser({ id: "usr_suspended", isSuspended: true }),
        }),
        rateLimit: checkRateLimit,
      },
    });

    const res = await ticketHandler(makeTicketRequest());
    expect(res.status).toBe(403);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string };
    };
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("ACCOUNT_SUSPENDED");
    expect(issueSpy).not.toHaveBeenCalled();
  });

  it("consumes ticket and denies stream if user was suspended after ticket issuance", async () => {
    const store = new InMemoryOneTimeTokenStore();
    const tokenService = createOneTimeTokenService({ store });
    const issued = await tokenService.issue({
      userId: "usr_suspended_after",
      purpose: "sse_stream",
    });

    const subscribeSpy = vi.fn(() => () => {});
    const streamHandler = createRealtimeStreamHandler({
      tokenService,
      findUserById: async () => ({
        id: "usr_suspended_after",
        role: "MEMBER",
        isSuspended: true,
      }),
      subscribe: subscribeSpy,
    });

    const res = await streamHandler(
      makeStreamRequest(`ticket=${encodeURIComponent(issued.code)}`),
    );
    expect(res.status).toBe(403);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(subscribeSpy).not.toHaveBeenCalled();

    // Ticket was also consumed and cannot be replayed even if unsuspended
    const replayRes = await streamHandler(
      makeStreamRequest(`ticket=${encodeURIComponent(issued.code)}`),
    );
    expect(replayRes.status).toBe(401);
  });

  it("enforces 30 req/min per-user rate limit on POST /api/realtime/ticket", async () => {
    const tokenService = createOneTimeTokenService();
    const issueSpy = vi.spyOn(tokenService, "issue");
    const rateLimitedUser = makeUser({ id: "usr_rl_test" });
    const uniqueKeyUser = makeUser({ id: `usr_rl_${Date.now()}` });

    const ticketHandler = createRealtimeTicketHandler({
      tokenService,
      guardDeps: {
        authenticate: async () => ({
          user: uniqueKeyUser,
          rawUser: makeRawUser({ id: uniqueKeyUser.id }),
        }),
        rateLimit: checkRateLimit,
      },
    });

    for (let i = 0; i < REALTIME_TICKET_RATE_LIMIT; i += 1) {
      const res = await ticketHandler(makeTicketRequest());
      expect(res.status).toBe(200);
    }

    issueSpy.mockClear();
    const blockedRes = await ticketHandler(makeTicketRequest());
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers.get("Cache-Control")).toBe("no-store");
    expect(issueSpy).not.toHaveBeenCalled();
    expect(rateLimitedUser.id).toBe("usr_rl_test");
  });

  it("authenticates via same-origin AUTH_COOKIE without ?ticket= or ?token=", async () => {
    const member = makeUser({ id: "usr_cookie_1", role: "MEMBER" });
    const { token } = await createAuthToken(member, false);

    let capturedListener: ((event: RealtimeEvent) => void) | null = null;
    const unsubscribeSpy = vi.fn();

    const streamHandler = createRealtimeStreamHandler({
      findUserById: async (userId) =>
        userId === "usr_cookie_1"
          ? { id: "usr_cookie_1", role: "MEMBER", isSuspended: false }
          : null,
      subscribe: (listener) => {
        capturedListener = listener;
        return unsubscribeSpy;
      },
    });

    const abortController = new AbortController();
    const res = await streamHandler(
      makeStreamRequest("", {
        headers: {
          cookie: `${AUTH_COOKIE}=${encodeURIComponent(token)}`,
        },
        signal: abortController.signal,
      }),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");
    expect(capturedListener).not.toBeNull();

    abortController.abort();
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
  });

  it("clears heartbeat, lifetime timer, and subscriber on abort and on max lifetime", async () => {
    vi.useFakeTimers();

    const { token } = await createAuthToken(
      makeUser({ id: "usr_timer_1", role: "MEMBER" }),
      false,
    );

    const unsubscribeSpy = vi.fn();
    const streamHandler = createRealtimeStreamHandler({
      findUserById: async () => ({
        id: "usr_timer_1",
        role: "MEMBER",
        isSuspended: false,
      }),
      subscribe: () => unsubscribeSpy,
      heartbeatMs: 20_000,
      maxLifetimeMs: 55_000,
    });

    // Case 1: Abort mid-stream
    const abortController = new AbortController();
    const res1 = await streamHandler(
      makeStreamRequest("", {
        headers: { Authorization: `Bearer ${token}` },
        signal: abortController.signal,
      }),
    );
    expect(res1.status).toBe(200);
    expect(vi.getTimerCount()).toBe(2);

    abortController.abort();
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    // Case 2: Max lifetime ceiling (55_000ms)
    unsubscribeSpy.mockClear();
    const res2 = await streamHandler(
      makeStreamRequest("", {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    expect(res2.status).toBe(200);
    expect(vi.getTimerCount()).toBe(2);

    await vi.advanceTimersByTimeAsync(55_000);
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    const reader = res2.body?.getReader();
    const decoder = new TextDecoder();
    let output = "";
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        output += decoder.decode(value, { stream: true });
      }
    }
    expect(output).toContain("event: connected");
    expect(output).toContain(": ping");
    expect(output).toContain("event: reconnect");
  });
});
