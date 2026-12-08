import { NextRequest, NextResponse } from "next/server";
import { assertAuthConfigured, AUTH_COOKIE, createAuthToken } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getDashboardPathForRole } from "@/lib/geo";
import {
  ANDROID_APP_CALLBACK_URL,
  buildAndroidAppHandoffResponse,
  getGoogleCallbackUrl,
  getGoogleOAuthConfig,
  getRequestOrigin,
  GOOGLE_OAUTH_MODE_COOKIE,
  GOOGLE_OAUTH_NEXT_COOKIE,
  GOOGLE_OAUTH_PLATFORM_COOKIE,
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_OAUTH_VERIFIER_COOKIE,
  normalizeGoogleAvatarUrl,
  resolveAdminUserFromGoogleProfile,
  resolveUserFromGoogleProfile,
  sanitizeNextPath,
  verifyGoogleOAuthStateToken,
  type GoogleOAuthMode,
} from "@/lib/google-oauth";
import { getOneTimeTokenService } from "@/lib/one-time-token";
import { authenticateRequest } from "@/lib/server-auth";

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

interface GoogleUserInfo {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

function clearOAuthCookies(response: NextResponse) {
  response.cookies.delete(GOOGLE_OAUTH_STATE_COOKIE);
  response.cookies.delete(GOOGLE_OAUTH_PLATFORM_COOKIE);
  response.cookies.delete(GOOGLE_OAUTH_MODE_COOKIE);
  response.cookies.delete(GOOGLE_OAUTH_NEXT_COOKIE);
  response.cookies.delete(GOOGLE_OAUTH_VERIFIER_COOKIE);
}

function redirectWithError(
  origin: string,
  platform: string | undefined,
  mode: "user" | "admin" | "avatar",
  code: string,
  safeNext?: string | null,
) {
  const loginPath =
    mode === "admin"
      ? `/login?admin=1&error=${encodeURIComponent(code)}`
      : mode === "avatar"
        ? `${safeNext ?? "/dashboard"}?tab=profile&error=${encodeURIComponent(code)}`
        : `/login?error=${encodeURIComponent(code)}`;

  const response =
    platform === "android"
      ? buildAndroidAppHandoffResponse(
          `${ANDROID_APP_CALLBACK_URL}?error=${encodeURIComponent(code)}`,
          { isError: true },
        )
      : NextResponse.redirect(new URL(loginPath, origin));
  clearOAuthCookies(response);
  return response;
}

export async function GET(request: NextRequest) {
  const origin = getRequestOrigin(request);
  const { searchParams } = request.nextUrl;
  const state = searchParams.get("state");
  const verifiedState = state ? await verifyGoogleOAuthStateToken(state) : null;

  const cookiePlatform = request.cookies.get(GOOGLE_OAUTH_PLATFORM_COOKIE)?.value;
  const platform =
    verifiedState?.platform ??
    (cookiePlatform === "android" ? "android" : undefined);

  const rawCookieMode = request.cookies.get(GOOGLE_OAUTH_MODE_COOKIE)?.value;
  const cookieMode: GoogleOAuthMode =
    rawCookieMode === "admin"
      ? "admin"
      : rawCookieMode === "avatar"
        ? "avatar"
        : "user";
  const mode: GoogleOAuthMode = verifiedState?.mode ?? cookieMode;

  const safeNext =
    verifiedState?.next ??
    sanitizeNextPath(request.cookies.get(GOOGLE_OAUTH_NEXT_COOKIE)?.value);

  const oauthError = searchParams.get("error");
  if (oauthError) {
    return redirectWithError(origin, platform, mode, "google_access_denied", safeNext);
  }

  const code = searchParams.get("code");
  const expectedState = request.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
  const codeVerifier = request.cookies.get(GOOGLE_OAUTH_VERIFIER_COOKIE)?.value;

  const cookieMismatch = Boolean(expectedState && expectedState !== state);
  const missingWebCookie =
    platform !== "android" && (!expectedState || !codeVerifier);

  if (!code || !state || !verifiedState || cookieMismatch || missingWebCookie) {
    return redirectWithError(origin, platform, mode, "google_invalid_state", safeNext);
  }

  try {
    assertAuthConfigured();
    const { clientId, clientSecret } = getGoogleOAuthConfig();
    const redirectUri = getGoogleCallbackUrl(request);

    const tokenBody = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });
    if (codeVerifier) {
      tokenBody.set("code_verifier", codeVerifier);
    }

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: tokenBody,
    });

    if (!tokenRes.ok) {
      const errorBody = await tokenRes.text().catch(() => "");
      console.error("Google token exchange failed:", tokenRes.status, errorBody);
      return redirectWithError(
        origin,
        platform,
        mode,
        "google_token_exchange_failed",
        safeNext,
      );
    }

    const tokenData = (await tokenRes.json()) as GoogleTokenResponse;
    if (!tokenData.access_token) {
      return redirectWithError(
        origin,
        platform,
        mode,
        "google_token_exchange_failed",
        safeNext,
      );
    }

    const userInfoRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
        },
      },
    );

    if (!userInfoRes.ok) {
      return redirectWithError(
        origin,
        platform,
        mode,
        "google_profile_failed",
        safeNext,
      );
    }

    const profile = (await userInfoRes.json()) as GoogleUserInfo;

    if (mode === "avatar") {
      const avatarUrl = normalizeGoogleAvatarUrl(profile.picture);
      if (!avatarUrl) {
        return redirectWithError(
          origin,
          platform,
          mode,
          "google_no_picture",
          safeNext,
        );
      }

      if (platform === "android") {
        const response = buildAndroidAppHandoffResponse(
          `${ANDROID_APP_CALLBACK_URL}?avatarUrl=${encodeURIComponent(avatarUrl)}`,
        );
        clearOAuthCookies(response);
        return response;
      }

      const auth = await authenticateRequest(request);
      if (auth.error) {
        return redirectWithError(
          origin,
          platform,
          mode,
          "google_auth_required",
          safeNext,
        );
      }

      await prisma.user.update({
        where: { id: auth.user.id },
        data: { avatarUrl },
      });

      const destination = safeNext ?? getDashboardPathForRole(auth.user.role);
      const response = NextResponse.redirect(
        new URL(`${destination}?tab=profile&avatar_synced=1`, origin),
      );
      clearOAuthCookies(response);
      return response;
    }

    const resolved =
      mode === "admin"
        ? await resolveAdminUserFromGoogleProfile({
            email: profile.email,
            emailVerified: profile.email_verified,
            name: profile.name,
          })
        : await resolveUserFromGoogleProfile({
            email: profile.email,
            emailVerified: profile.email_verified,
            name: profile.name,
            picture: profile.picture,
          });

    if (!resolved.user) {
      return redirectWithError(origin, platform, mode, resolved.errorCode, safeNext);
    }

    const destination =
      safeNext ?? getDashboardPathForRole(resolved.user.role);

    if (platform === "android") {
      const { code: exchangeCode } = await getOneTimeTokenService().issue({
        userId: resolved.user.id,
        purpose: "android_oauth",
        redirectPath: destination,
      });
      const response = buildAndroidAppHandoffResponse(
        `${ANDROID_APP_CALLBACK_URL}?code=${encodeURIComponent(exchangeCode)}`,
      );
      clearOAuthCookies(response);
      return response;
    }

    const { token, duration } = await createAuthToken(resolved.user, true);

    const response = NextResponse.redirect(new URL(destination, origin));
    clearOAuthCookies(response);
    response.cookies.set(AUTH_COOKIE, token, {
      httpOnly: true,
      secure: origin.startsWith("https://"),
      sameSite: "lax",
      path: "/",
      maxAge: duration,
    });

    return response;
  } catch (error) {
    console.error("Google OAuth callback failed:", error);
    return redirectWithError(origin, platform, mode, "google_oauth_failed", safeNext);
  }
}
