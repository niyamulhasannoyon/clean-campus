import { createRemoteJWKSet, jwtVerify } from "jose";
import { NextRequest } from "next/server";
import { z } from "zod";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { assertAuthConfigured, AUTH_COOKIE, createAuthToken } from "@/lib/auth";
import {
  getAcceptedGoogleAudiences,
  resolveAdminUserFromGoogleProfile,
} from "@/lib/google-oauth";
import {
  checkRateLimit,
  getClientIp,
  rateLimitErrorResponse,
} from "@/lib/rate-limit";

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);

const tokenRequestSchema = z.object({
  idToken: z.string().min(20, "Google ID token is required."),
});

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request);
  const ipLimit = await checkRateLimit({
    key: `auth:google:token:${clientIp}`,
    limit: 20,
    windowMs: 15 * 60 * 1000,
  });
  if (!ipLimit.allowed) {
    return rateLimitErrorResponse(
      ipLimit,
      "Too many sign-in attempts. Please wait a few minutes and try again.",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = tokenRequestSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    assertAuthConfigured();
    const audiences = getAcceptedGoogleAudiences();

    const { payload } = await jwtVerify(parsed.data.idToken, GOOGLE_JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: audiences,
    });

    const resolved = await resolveAdminUserFromGoogleProfile({
      email: typeof payload.email === "string" ? payload.email : undefined,
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === "string" ? payload.name : undefined,
    });

    if (!resolved.user) {
      const message =
        resolved.errorCode === "admin_unauthorized"
          ? "This Google account is not authorized for Clean Campus Admin access."
          : resolved.errorCode === "account_suspended"
            ? "This Clean Campus account has been suspended."
            : "Your Google account email must be verified.";
      return errorResponse(resolved.errorCode.toUpperCase(), message, 403);
    }

    const { token, duration } = await createAuthToken(resolved.user, true);
    const response = successResponse({ user: resolved.user, token });
    response.cookies.set(AUTH_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: duration,
    });

    return response;
  } catch (error) {
    console.error("Google ID token verification failed:", getErrorMessage(error));
    return errorResponse(
      "GOOGLE_TOKEN_INVALID",
      "Unable to verify Google ID token.",
      401,
    );
  }
}
