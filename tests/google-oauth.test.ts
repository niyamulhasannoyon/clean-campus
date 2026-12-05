import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  createGoogleOAuthStateToken,
  getGoogleCallbackUrl,
  getGoogleOAuthConfig,
  getRequestOrigin,
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_OAUTH_VERIFIER_COOKIE,
  isGoogleOAuthConfigured,
  sanitizeNextPath,
  startGoogleOAuthRedirect,
  verifyGoogleOAuthStateToken,
} from "@/lib/google-oauth";

describe("google OAuth state helpers", () => {
  beforeEach(() => {
    process.env.JWT_SECRET = "test-secret-that-is-at-least-32-characters-long";
    process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
    delete process.env.GOOGLE_REDIRECT_URI;
  });

  it("round-trips signed state tokens with platform, mode, and safe next path", async () => {
    const token = await createGoogleOAuthStateToken({
      platform: "android",
      mode: "user",
      next: "/dashboard/member",
    });

    const verified = await verifyGoogleOAuthStateToken(token);
    expect(verified).toEqual({
      platform: "android",
      mode: "user",
      next: "/dashboard/member",
    });
  });

  it("strips unsafe protocol-relative next paths", () => {
    expect(sanitizeNextPath("//evil.example")).toBeNull();
    expect(sanitizeNextPath("https://evil.example")).toBeNull();
    expect(sanitizeNextPath("/dashboard/staff")).toBe("/dashboard/staff");
  });

  it("rejects tampered or malformed state tokens", async () => {
    const token = await createGoogleOAuthStateToken({
      platform: "web",
      mode: "user",
      next: null,
    });
    expect(await verifyGoogleOAuthStateToken(`${token}tampered`)).toBeNull();
    expect(await verifyGoogleOAuthStateToken("not-a-jwt")).toBeNull();
  });

  it("does not mark OAuth cookies as secure over HTTP origins", async () => {
    const req = new NextRequest(
      "http://10.0.2.2:3000/api/auth/google?platform=android",
    );
    const res = await startGoogleOAuthRedirect(req, "user");
    const stateCookie = res.cookies.get("cleancampus_google_oauth_state");

    expect(res.status).toBe(307);
    expect(stateCookie?.value).toBeTruthy();
    expect(stateCookie?.secure).toBe(false);
    expect(getRequestOrigin(req)).toBe("http://10.0.2.2:3000");

    const location = res.headers.get("location");
    expect(location).toBeTruthy();
    const stateParam = new URL(location!).searchParams.get("state");
    expect(stateParam).toBe(stateCookie?.value);
    const verified = await verifyGoogleOAuthStateToken(stateParam!);
    expect(verified).toEqual({
      platform: "android",
      mode: "user",
      next: null,
    });
  });

  it("marks OAuth cookies as secure over HTTPS origins", async () => {
    const req = new NextRequest("https://cleancampus.example/api/auth/google");
    const res = await startGoogleOAuthRedirect(req, "admin");
    const stateCookie = res.cookies.get("cleancampus_google_oauth_state");

    expect(stateCookie?.secure).toBe(true);
    const location = res.headers.get("location");
    const stateParam = new URL(location!).searchParams.get("state");
    expect(await verifyGoogleOAuthStateToken(stateParam!)).toEqual({
      platform: "web",
      mode: "admin",
      next: null,
    });
  });

  it("allows android callback when external browser drops state cookie as long as signed state is valid", async () => {
    const state = await createGoogleOAuthStateToken({
      platform: "android",
      mode: "user",
      next: null,
    });

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "invalid_grant" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }),
      );

    try {
      const { GET } = await import("@/app/api/auth/google/callback/route");
      const req = new NextRequest(
        `https://cleancampus.example/api/auth/google/callback?code=auth-code&state=${encodeURIComponent(state)}`,
      );
      const res = await GET(req);
      const html = await res.text();

      // Should proceed to token exchange (and fail on mock invalid_grant), NOT fail on google_invalid_state
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(html).toContain("google_token_exchange_failed");
      expect(html).not.toContain("google_invalid_state");
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("normalizes quoted Google OAuth env credentials and detects configuration", () => {
    process.env.GOOGLE_CLIENT_ID = ' "quoted-client-id" ';
    process.env.GOOGLE_CLIENT_SECRET = " 'quoted-client-secret' ";
    expect(isGoogleOAuthConfigured()).toBe(true);
    expect(getGoogleOAuthConfig()).toEqual({
      clientId: "quoted-client-id",
      clientSecret: "quoted-client-secret",
    });

    process.env.GOOGLE_CLIENT_SECRET = "";
    expect(isGoogleOAuthConfigured()).toBe(false);
  });

  it("uses GOOGLE_REDIRECT_URI override when configured, otherwise request origin", () => {
    const req = new NextRequest("https://cleancampus360.vercel.app/api/auth/google");
    expect(getGoogleCallbackUrl(req)).toBe(
      "https://cleancampus360.vercel.app/api/auth/google/callback",
    );

    process.env.GOOGLE_REDIRECT_URI = "https://custom.example.com/api/auth/google/callback";
    expect(getGoogleCallbackUrl(req)).toBe(
      "https://custom.example.com/api/auth/google/callback",
    );
  });

  it("sets PKCE S256 challenge and verifier cookie on web login and sends code_verifier on callback", async () => {
    const startReq = new NextRequest("https://cleancampus360.vercel.app/api/auth/google");
    const startRes = await startGoogleOAuthRedirect(startReq, "user");

    const location = new URL(startRes.headers.get("location")!);
    const state = location.searchParams.get("state")!;
    expect(location.searchParams.get("code_challenge")).toBeTruthy();
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");

    const verifierCookie = startRes.cookies.get(GOOGLE_OAUTH_VERIFIER_COOKIE)?.value;
    const stateCookie = startRes.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
    expect(verifierCookie).toBeTruthy();
    expect(stateCookie).toBe(state);

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "invalid_grant" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }),
      );

    try {
      const { GET } = await import("@/app/api/auth/google/callback/route");
      const cbReq = new NextRequest(
        `https://cleancampus360.vercel.app/api/auth/google/callback?code=auth-code&state=${encodeURIComponent(state)}`,
        {
          headers: {
            cookie: `${GOOGLE_OAUTH_STATE_COOKIE}=${stateCookie}; ${GOOGLE_OAUTH_VERIFIER_COOKIE}=${verifierCookie}`,
          },
        },
      );
      const cbRes = await GET(cbReq);
      expect(cbRes.status).toBe(307);
      expect(cbRes.headers.get("location")).toContain("google_token_exchange_failed");

      const [, init] = fetchSpy.mock.calls[0]!;
      const body = init?.body as URLSearchParams;
      expect(body.get("code_verifier")).toBe(verifierCookie);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("rejects web callback when PKCE verifier cookie is missing", async () => {
    const state = await createGoogleOAuthStateToken({
      platform: "web",
      mode: "user",
      next: null,
    });
    const { GET } = await import("@/app/api/auth/google/callback/route");
    const req = new NextRequest(
      `https://cleancampus360.vercel.app/api/auth/google/callback?code=auth-code&state=${encodeURIComponent(state)}`,
      {
        headers: {
          cookie: `${GOOGLE_OAUTH_STATE_COOKIE}=${state}`,
        },
      },
    );
    const res = await GET(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("google_invalid_state");
  });
});
