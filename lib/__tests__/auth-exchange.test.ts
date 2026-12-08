import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_COOKIE } from "@/lib/auth";
import {
  AUTH_EXCHANGE_MAX_BODY_BYTES,
  createAuthExchangeHandler,
} from "@/lib/auth-exchange";
import {
  ANDROID_APP_CALLBACK_URL,
  createGoogleOAuthStateToken,
  GOOGLE_OAUTH_STATE_COOKIE,
} from "@/lib/google-oauth";
import {
  createOneTimeTokenService,
  InMemoryOneTimeTokenStore,
  UpstashOneTimeTokenStore,
} from "@/lib/one-time-token";
import { checkRateLimit } from "@/lib/rate-limit";
import type { UserWithStaff } from "@/lib/user";

function makeDbUser(overrides: Partial<UserWithStaff> = {}): UserWithStaff {
  const now = new Date("2026-01-01T00:00:00.000Z");
  return {
    id: "usr_1",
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

function makeExchangeRequest(
  body: string,
  options: { ip?: string; contentType?: string } = {},
): NextRequest {
  return new NextRequest("https://cleancampus.app/api/auth/exchange", {
    method: "POST",
    headers: {
      "Content-Type": options.contentType ?? "application/json",
      "x-forwarded-for": options.ip ?? "203.0.113.10",
    },
    body,
  });
}

describe("POST /api/auth/exchange", () => {
  const originalJwtSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = "test-jwt-secret-with-at-least-32-characters";
  });

  afterEach(() => {
    process.env.JWT_SECRET = originalJwtSecret;
    vi.restoreAllMocks();
  });

  it("exchanges a valid android_oauth code once, sets AUTH_COOKIE, and returns security headers", async () => {
    let currentNow = 1_700_000_000_000;
    const store = new InMemoryOneTimeTokenStore(() => currentNow);
    const tokenService = createOneTimeTokenService({ store, now: () => currentNow });
    const dbUser = makeDbUser({ id: "usr_1", role: "MEMBER" });

    const issued = await tokenService.issue({
      userId: "usr_1",
      purpose: "android_oauth",
      redirectPath: "/dashboard/member",
    });

    const handler = createAuthExchangeHandler({
      tokenService,
      findUserById: vi.fn(async (id) => (id === "usr_1" ? dbUser : null)),
      isProduction: true,
      guardDeps: {
        rateLimit: vi.fn(async () => ({
          allowed: true,
          limit: 20,
          remaining: 19,
          resetAtMs: currentNow + 900_000,
          retryAfterSeconds: 900,
        })),
      },
    });

    const res = await handler(
      makeExchangeRequest(JSON.stringify({ code: issued.code })),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");

    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${AUTH_COOKIE}=`);
    expect(setCookie.toLowerCase()).toContain("httponly");
    expect(setCookie.toLowerCase()).toContain("samesite=lax");

    const json = (await res.json()) as {
      success: boolean;
      data: { user: { id: string }; token: string; redirect: string };
    };
    expect(json.success).toBe(true);
    expect(json.data.user.id).toBe("usr_1");
    expect(json.data.redirect).toBe("/dashboard/member");
    expect(json.data.token.split(".")).toHaveLength(3);

    console.info(
      `[auth-exchange] sanitized handoff=${ANDROID_APP_CALLBACK_URL}?code=<redacted:${issued.code.length}chars> ` +
        `status=${res.status} cache-control=${res.headers.get("cache-control")} ` +
        `x-content-type-options=${res.headers.get("x-content-type-options")}`,
    );

    // Replay 2 seconds later -> 401 INVALID_EXCHANGE_CODE, no cookie set
    currentNow += 2_000;
    const replayRes = await handler(
      makeExchangeRequest(JSON.stringify({ code: issued.code })),
    );
    expect(replayRes.status).toBe(401);
    expect(replayRes.headers.get("set-cookie")).toBeNull();
    const replayJson = (await replayRes.json()) as {
      success: boolean;
      error: { code: string };
    };
    expect(replayJson.success).toBe(false);
    expect(replayJson.error.code).toBe("INVALID_EXCHANGE_CODE");
  });

  it("rejects cross-purpose sse_stream code with 401 INVALID_EXCHANGE_CODE", async () => {
    const store = new InMemoryOneTimeTokenStore();
    const tokenService = createOneTimeTokenService({ store });
    const issued = await tokenService.issue({
      userId: "usr_1",
      purpose: "sse_stream",
    });

    const findUserById = vi.fn();
    const handler = createAuthExchangeHandler({
      tokenService,
      findUserById,
      guardDeps: {
        rateLimit: vi.fn(async () => ({
          allowed: true,
          limit: 20,
          remaining: 19,
          resetAtMs: Date.now() + 900_000,
          retryAfterSeconds: 900,
        })),
      },
    });

    const res = await handler(
      makeExchangeRequest(JSON.stringify({ code: issued.code })),
    );
    expect(res.status).toBe(401);
    expect(findUserById).not.toHaveBeenCalled();
    const json = (await res.json()) as { error: { code: string } };
    expect(json.error.code).toBe("INVALID_EXCHANGE_CODE");
  });

  it("consumes code and returns 403 ACCOUNT_SUSPENDED if user is suspended before exchange", async () => {
    const store = new InMemoryOneTimeTokenStore();
    const tokenService = createOneTimeTokenService({ store });
    const issued = await tokenService.issue({
      userId: "usr_suspended",
      purpose: "android_oauth",
      redirectPath: "/dashboard/member",
    });

    const mintAuthToken = vi.fn();
    const handler = createAuthExchangeHandler({
      tokenService,
      findUserById: vi.fn(async () =>
        makeDbUser({ id: "usr_suspended", isSuspended: true }),
      ),
      mintAuthToken,
      guardDeps: {
        rateLimit: vi.fn(async () => ({
          allowed: true,
          limit: 20,
          remaining: 19,
          resetAtMs: Date.now() + 900_000,
          retryAfterSeconds: 900,
        })),
      },
    });

    const res = await handler(
      makeExchangeRequest(JSON.stringify({ code: issued.code })),
    );
    expect(res.status).toBe(403);
    expect(mintAuthToken).not.toHaveBeenCalled();
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(store.size).toBe(0);

    const json = (await res.json()) as { error: { code: string } };
    expect(json.error.code).toBe("ACCOUNT_SUSPENDED");
  });

  it("enforces IP rate limiting (20 requests / 15 min) and returns 429", async () => {
    const tokenService = createOneTimeTokenService();
    const ip = "198.51.100.77";
    const handler = createAuthExchangeHandler({
      tokenService,
      findUserById: vi.fn(async () => null),
      guardDeps: {
        rateLimit: checkRateLimit,
      },
    });

    for (let i = 0; i < 20; i += 1) {
      const res = await handler(
        makeExchangeRequest(
          JSON.stringify({ code: "a".repeat(43) }),
          { ip },
        ),
      );
      expect(res.status).toBe(401);
    }

    const limitedRes = await handler(
      makeExchangeRequest(JSON.stringify({ code: "a".repeat(43) }), { ip }),
    );
    expect(limitedRes.status).toBe(429);
    const json = (await limitedRes.json()) as { error: { code: string } };
    expect(json.error.code).toBe("RATE_LIMITED");
  });

  it("rejects empty code (400), malformed JSON (400), and >4KB payload (413) before hitting store or DB", async () => {
    const consumeSpy = vi.fn();
    const findUserById = vi.fn();
    const handler = createAuthExchangeHandler({
      tokenService: {
        issue: vi.fn(),
        consume: consumeSpy,
      },
      findUserById,
      guardDeps: {
        rateLimit: vi.fn(async () => ({
          allowed: true,
          limit: 20,
          remaining: 19,
          resetAtMs: Date.now() + 900_000,
          retryAfterSeconds: 900,
        })),
      },
    });

    const emptyCodeRes = await handler(
      makeExchangeRequest(JSON.stringify({ code: "" })),
    );
    expect(emptyCodeRes.status).toBe(400);

    const malformedRes = await handler(makeExchangeRequest("{not-valid-json"));
    expect(malformedRes.status).toBe(400);

    const oversizedPayload = JSON.stringify({
      code: "x".repeat(AUTH_EXCHANGE_MAX_BODY_BYTES + 100),
    });
    const oversizedRes = await handler(makeExchangeRequest(oversizedPayload));
    expect(oversizedRes.status).toBe(413);

    expect(consumeSpy).not.toHaveBeenCalled();
    expect(findUserById).not.toHaveBeenCalled();
  });

  it("uses Upstash Redis SET ... EX and GETDEL commands when configured", async () => {
    const redisMap = new Map<string, string>();
    const recordedCommands: Array<Array<string | number>> = [];

    const mockFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const commands = JSON.parse(String(init?.body ?? "[]")) as Array<
        Array<string | number>
      >;
      recordedCommands.push(...commands);
      const [cmd, key, val] = commands[0] ?? [];
      if (cmd === "SET") {
        redisMap.set(String(key), String(val));
        return new Response(JSON.stringify([{ result: "OK" }]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (cmd === "GETDEL") {
        const existing = redisMap.get(String(key)) ?? null;
        redisMap.delete(String(key));
        return new Response(JSON.stringify([{ result: existing }]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("[]", { status: 400 });
    });

    const store = new UpstashOneTimeTokenStore({
      restUrl: "https://example.upstash.io",
      restToken: "upstash-token",
      fetchFn: mockFetch as unknown as typeof fetch,
      now: () => 1_700_000_000_000,
    });
    const service = createOneTimeTokenService({
      store,
      now: () => 1_700_000_000_000,
    });

    const issued = await service.issue({
      userId: "usr_redis",
      purpose: "android_oauth",
      redirectPath: "/dashboard/member",
    });
    const consumed = await service.consume(issued.code, "android_oauth");
    const replayed = await service.consume(issued.code, "android_oauth");

    expect(consumed?.userId).toBe("usr_redis");
    expect(replayed).toBeNull();
    expect(recordedCommands[0]?.[0]).toBe("SET");
    expect(recordedCommands[0]?.[3]).toBe("EX");
    expect(recordedCommands[0]?.[4]).toBe(60);
    expect(recordedCommands[1]?.[0]).toBe("GETDEL");
  });
});

describe("GET /api/auth/google/callback (Android handoff)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.JWT_SECRET = "test-jwt-secret-with-at-least-32-characters";
    process.env.GOOGLE_CLIENT_ID = "google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "google-client-secret";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("issues an opaque ?code= in Android callback URL and never ?token=", async () => {
    const state = await createGoogleOAuthStateToken({
      platform: "android",
      mode: "user",
      next: "/dashboard/member",
    });

    const mockUser = makeDbUser({ id: "usr_1", role: "MEMBER" });
    const fetchMock = vi.fn(async (url: string | URL) => {
      const target = String(url);
      if (target.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "goog-access" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (target.includes("openidconnect.googleapis.com/v1/userinfo")) {
        return new Response(
          JSON.stringify({
            sub: "google-sub-1",
            email: "member@cleancampus.bd",
            email_verified: true,
            name: "Test Member",
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        );
      }
      throw new Error(`Unexpected fetch URL: ${target}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    vi.doMock("@/lib/db", () => ({
      prisma: {
        user: {
          findUnique: vi.fn(async () => mockUser),
          update: vi.fn(async () => mockUser),
        },
      },
    }));

    const { GET } = await import("@/app/api/auth/google/callback/route");

    const req = new NextRequest(
      `https://cleancampus.app/api/auth/google/callback?code=google-auth-code&state=${encodeURIComponent(state)}`,
      {
        headers: {
          cookie: `${GOOGLE_OAUTH_STATE_COOKIE}=${state}`,
        },
      },
    );

    const res = await GET(req);
    expect(res.status).toBe(200);
    const html = await res.text();

    expect(html).toContain(`${ANDROID_APP_CALLBACK_URL}?code=`);
    expect(html).not.toContain("?token=");
    expect(html).not.toContain("&token=");
  });
});
