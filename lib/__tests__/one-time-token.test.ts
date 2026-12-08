import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  createOneTimeTokenService,
  InMemoryOneTimeTokenStore,
  OneTimeTokenValidationError,
  type OneTimeTokenRecord,
  type OneTimeTokenStore,
} from "@/lib/one-time-token";

describe("createOneTimeTokenService", () => {
  it("issues and consumes an android_oauth token with 60s TTL and opaque 43-char code", async () => {
    const currentNow = 1_700_000_000_000;
    const store = new InMemoryOneTimeTokenStore(() => currentNow);
    const service = createOneTimeTokenService({ store, now: () => currentNow });

    const issued = await service.issue({
      userId: "usr_1",
      purpose: "android_oauth",
      redirectPath: "/dashboard/member",
    });

    expect(issued.code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(issued.expiresAt).toBe(currentNow + 60_000);

    const payload = await service.consume(issued.code, "android_oauth");
    expect(payload).toEqual({
      userId: "usr_1",
      purpose: "android_oauth",
      redirectPath: "/dashboard/member",
    });
    expect(store.size).toBe(0);
  });

  it("issues and consumes an sse_stream token with 30s TTL and null redirectPath", async () => {
    const currentNow = 1_700_000_000_000;
    const service = createOneTimeTokenService({ now: () => currentNow });

    const issued = await service.issue({
      userId: "usr_2",
      purpose: "sse_stream",
    });

    expect(issued.code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(issued.expiresAt).toBe(currentNow + 30_000);

    const payload = await service.consume(issued.code, "sse_stream");
    expect(payload).toEqual({
      userId: "usr_2",
      purpose: "sse_stream",
      redirectPath: null,
    });
  });

  it("stores and looks up only the SHA-256 hash, never the raw code", async () => {
    const storedKeys: string[] = [];
    const lookupKeys: string[] = [];
    const inner = new InMemoryOneTimeTokenStore();

    const spyStore: OneTimeTokenStore = {
      async set(tokenHash: string, record: OneTimeTokenRecord) {
        storedKeys.push(tokenHash);
        await inner.set(tokenHash, record);
      },
      async takeAndDelete(tokenHash: string) {
        lookupKeys.push(tokenHash);
        return inner.takeAndDelete(tokenHash);
      },
    };

    const service = createOneTimeTokenService({ store: spyStore });
    const { code } = await service.issue({
      userId: "usr_1",
      purpose: "android_oauth",
    });

    const expectedHash = createHash("sha256").update(code, "utf8").digest("hex");
    expect(storedKeys).toEqual([expectedHash]);
    expect(storedKeys[0]).not.toContain(code);

    await service.consume(code, "android_oauth");
    expect(lookupKeys).toEqual([expectedHash]);
  });

  it("rejects replay attempts after first consumption", async () => {
    const service = createOneTimeTokenService();
    const { code } = await service.issue({
      userId: "usr_1",
      purpose: "android_oauth",
      redirectPath: "/dashboard/member",
    });

    const first = await service.consume(code, "android_oauth");
    const second = await service.consume(code, "android_oauth");

    expect(first).not.toBeNull();
    expect(second).toBeNull();
  });

  it("allows exactly one winner under concurrent double-consume", async () => {
    const service = createOneTimeTokenService();
    const { code } = await service.issue({
      userId: "usr_1",
      purpose: "android_oauth",
    });

    const results = await Promise.all([
      service.consume(code, "android_oauth"),
      service.consume(code, "android_oauth"),
    ]);

    const successes = results.filter((r) => r !== null);
    const failures = results.filter((r) => r === null);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(successes[0]).toEqual({
      userId: "usr_1",
      purpose: "android_oauth",
      redirectPath: null,
    });
  });

  it("enforces expiry boundaries and cleans up expired records", async () => {
    let currentNow = 1_700_000_000_000;
    const store = new InMemoryOneTimeTokenStore(() => currentNow);
    const service = createOneTimeTokenService({ store, now: () => currentNow });

    // Valid exactly at expiresAt
    const exactBoundary = await service.issue({
      userId: "usr_boundary",
      purpose: "sse_stream",
    });
    currentNow = exactBoundary.expiresAt;
    expect(await service.consume(exactBoundary.code, "sse_stream")).toEqual({
      userId: "usr_boundary",
      purpose: "sse_stream",
      redirectPath: null,
    });

    // Expired 1 ms past expiresAt
    const expired = await service.issue({
      userId: "usr_expired",
      purpose: "android_oauth",
    });
    expect(store.size).toBe(1);

    currentNow = expired.expiresAt + 1;
    expect(await service.consume(expired.code, "android_oauth")).toBeNull();
    expect(store.size).toBe(0);
  });

  it("denies cross-purpose consumption and invalidates the token", async () => {
    const store = new InMemoryOneTimeTokenStore();
    const service = createOneTimeTokenService({ store });

    const { code } = await service.issue({
      userId: "usr_1",
      purpose: "sse_stream",
    });

    expect(await service.consume(code, "android_oauth")).toBeNull();
    // Token was deleted on first lookup, so even the original purpose cannot reuse it
    expect(await service.consume(code, "sse_stream")).toBeNull();
    expect(store.size).toBe(0);
  });

  it("rejects malformed, empty, whitespace-only, or oversized codes without hitting the store", async () => {
    const inner = new InMemoryOneTimeTokenStore();
    const takeAndDeleteSpy = vi.spyOn(inner, "takeAndDelete");
    const service = createOneTimeTokenService({ store: inner });

    const invalidInputs = [
      "",
      "   ",
      "\t\n",
      "abc def",
      "not$valid!base64url",
      "a".repeat(129),
    ];

    for (const badCode of invalidInputs) {
      expect(await service.consume(badCode, "android_oauth")).toBeNull();
    }

    expect(takeAndDeleteSpy).not.toHaveBeenCalled();
  });

  it("prevents open redirects on issuance while allowing safe relative paths", async () => {
    const service = createOneTimeTokenService();

    const unsafePaths = [
      "//evil.com",
      "/\\evil.com",
      "\\/evil.com",
      "http://evil.com/dashboard",
      "https://evil.com",
      "javascript:alert(1)",
      " /dashboard",
      "/dashboard\n",
      "",
    ];

    for (const badPath of unsafePaths) {
      await expect(
        service.issue({
          userId: "usr_1",
          purpose: "android_oauth",
          redirectPath: badPath,
        })
      ).rejects.toBeInstanceOf(OneTimeTokenValidationError);
    }

    const safe = await service.issue({
      userId: "usr_1",
      purpose: "android_oauth",
      redirectPath: "/dashboard/member?tab=overview#top",
    });
    expect(await service.consume(safe.code, "android_oauth")).toEqual({
      userId: "usr_1",
      purpose: "android_oauth",
      redirectPath: "/dashboard/member?tab=overview#top",
    });
  });

  it("demonstrates GET /api/auth/google/callback -> POST /api/auth/exchange handoff", async () => {
    const tokenService = createOneTimeTokenService();

    // 1. GET /api/auth/google/callback issues an opaque handoff code instead of putting a JWT in the URL
    async function handleGoogleCallback(userId: string, nextPath: string) {
      const { code } = await tokenService.issue({
        userId,
        purpose: "android_oauth",
        redirectPath: nextPath,
      });
      return {
        status: 302,
        location: `cleancampus://auth/callback?code=${encodeURIComponent(code)}`,
      };
    }

    // 2. POST /api/auth/exchange atomically consumes the code and mints an HttpOnly cookie / Bearer token
    async function handleAuthExchange(code: string) {
      const payload = await tokenService.consume(code, "android_oauth");
      if (!payload) {
        return { status: 401, body: { error: "Invalid or expired code" } };
      }
      const sessionJwt = `signed-jwt-for:${payload.userId}`;
      return {
        status: 200,
        headers: { "Set-Cookie": `session=${sessionJwt}; HttpOnly; Secure; SameSite=Lax; Path=/` },
        body: { accessToken: sessionJwt, redirectPath: payload.redirectPath },
      };
    }

    const callbackRes = await handleGoogleCallback("usr_42", "/dashboard/member");
    const callbackCode = new URL(callbackRes.location).searchParams.get("code")!;

    const exchangeRes = await handleAuthExchange(callbackCode);
    expect(exchangeRes.status).toBe(200);
    expect(exchangeRes.body).toEqual({
      accessToken: "signed-jwt-for:usr_42",
      redirectPath: "/dashboard/member",
    });

    // Replaying the callback code at /api/auth/exchange fails
    const replayRes = await handleAuthExchange(callbackCode);
    expect(replayRes.status).toBe(401);
  });
});
