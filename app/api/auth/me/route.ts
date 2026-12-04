import { NextRequest } from "next/server";
import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import { AUTH_COOKIE, extractBearerToken } from "@/lib/auth";
import { authenticateRequest } from "@/lib/server-auth";

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (auth.error) return auth.error;

    const response = successResponse({ user: auth.user });
    // Keep same-origin session cookie synchronized when authenticating via Bearer token
    const bearer = extractBearerToken(request.headers.get("authorization"));
    const existingCookie = request.cookies.get(AUTH_COOKIE)?.value;
    if (bearer && !existingCookie) {
      response.cookies.set(AUTH_COOKIE, bearer, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return response;
  } catch (error) {
    console.error("Session lookup failed:", getErrorMessage(error));
    return errorResponse(
      "SESSION_LOOKUP_FAILED",
      "Unable to load your account right now.",
      500,
    );
  }
}
