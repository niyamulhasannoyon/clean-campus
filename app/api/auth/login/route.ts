import { compare } from "bcryptjs";
import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { assertAuthConfigured, AUTH_COOKIE, createAuthToken } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  rateLimitErrorResponse,
} from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validations/auth";
import { toPublicUser } from "@/lib/user";

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request);
  const ipLimit = await checkRateLimit({
    key: `auth:login:ip:${clientIp}`,
    limit: 15,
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

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  try {
    assertAuthConfigured();
  } catch {
    return errorResponse(
      "AUTH_NOT_CONFIGURED",
      "Authentication is not configured.",
      503,
    );
  }

  try {
    const { identifier, password, rememberMe } = parsed.data;
    const normalizedIdentifier = identifier.toLowerCase();
    const idLimit = await checkRateLimit({
      key: `auth:login:id:${normalizedIdentifier}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!idLimit.allowed) {
      return rateLimitErrorResponse(
        idLimit,
        "Too many sign-in attempts for this account. Please try again later.",
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedIdentifier }, { phone: identifier }],
      },
      include: { staffProfile: true },
    });

    if (!user || !(await compare(password, user.passwordHash))) {
      return errorResponse(
        "INVALID_CREDENTIALS",
        "Email/phone or password is incorrect.",
        401,
      );
    }

    const publicUser = toPublicUser(user);
    const { token, duration } = await createAuthToken(publicUser, rememberMe);
    const response = successResponse({ user: publicUser, token });
    response.cookies.set(AUTH_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      ...(rememberMe ? { maxAge: duration } : {}),
    });
    return response;
  } catch (error) {
    console.error("Login failed:", getErrorMessage(error));
    if (error instanceof Error && error.message.startsWith("JWT_SECRET")) {
      return errorResponse(
        "AUTH_NOT_CONFIGURED",
        "Authentication is not configured.",
        503,
      );
    }
    return errorResponse("LOGIN_FAILED", "Unable to sign in right now.", 500);
  }
}
