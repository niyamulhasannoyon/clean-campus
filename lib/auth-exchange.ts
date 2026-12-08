import { z } from "zod";
import { createApiHandler, type ApiGuardDependencies } from "@/lib/api-guard";
import { errorResponse, successResponse } from "@/lib/api-response";
import {
  assertAuthConfigured,
  AUTH_COOKIE,
  createAuthToken,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getDashboardPathForRole } from "@/lib/geo";
import { sanitizeNextPath } from "@/lib/google-oauth";
import {
  getOneTimeTokenService,
  type OneTimeTokenService,
} from "@/lib/one-time-token";
import { toPublicUser, type UserWithStaff } from "@/lib/user";
import type { User } from "@/types/auth";

export const AUTH_EXCHANGE_MAX_BODY_BYTES = 4 * 1024;
export const AUTH_EXCHANGE_RATE_LIMIT = 20;
export const AUTH_EXCHANGE_RATE_WINDOW_MS = 15 * 60 * 1000;

export const authExchangeBodySchema = z.object({
  code: z.string().trim().min(20).max(128),
});

export interface AuthExchangeDependencies {
  tokenService?: OneTimeTokenService;
  findUserById?: (userId: string) => Promise<UserWithStaff | null>;
  mintAuthToken?: (
    user: User,
    rememberMe: boolean,
  ) => Promise<{ token: string; duration: number }>;
  assertConfigured?: () => void;
  isProduction?: boolean;
  guardDeps?: ApiGuardDependencies;
}

export function createAuthExchangeHandler(
  deps: AuthExchangeDependencies = {},
) {
  const findUserById =
    deps.findUserById ??
    ((userId: string) =>
      prisma.user.findUnique({
        where: { id: userId },
        include: { staffProfile: true },
      }));
  const mintAuthToken = deps.mintAuthToken ?? createAuthToken;
  const assertConfigured = deps.assertConfigured ?? assertAuthConfigured;
  const isProduction = deps.isProduction ?? process.env.NODE_ENV === "production";

  return createApiHandler({
    auth: false,
    rateLimit: {
      keyPrefix: "auth:exchange",
      limit: AUTH_EXCHANGE_RATE_LIMIT,
      windowMs: AUTH_EXCHANGE_RATE_WINDOW_MS,
      message: "Too many sign-in attempts. Please wait a few minutes and try again.",
    },
    maxBodyBytes: AUTH_EXCHANGE_MAX_BODY_BYTES,
    bodySchema: authExchangeBodySchema,
    deps: deps.guardDeps,
    handler: async ({ body }) => {
      assertConfigured();

      const tokenService = deps.tokenService ?? getOneTimeTokenService();
      const payload = await tokenService.consume(body.code, "android_oauth");
      if (!payload) {
        return errorResponse(
          "INVALID_EXCHANGE_CODE",
          "Sign-in code is invalid or has expired.",
          401,
        );
      }

      const dbUser = await findUserById(payload.userId);
      if (!dbUser) {
        return errorResponse(
          "INVALID_EXCHANGE_CODE",
          "Sign-in code is invalid or has expired.",
          401,
        );
      }

      if (dbUser.isSuspended) {
        return errorResponse(
          "ACCOUNT_SUSPENDED",
          "Your account is currently suspended.",
          403,
        );
      }

      const publicUser = toPublicUser(dbUser);
      const { token, duration } = await mintAuthToken(publicUser, true);
      const redirect =
        sanitizeNextPath(payload.redirectPath) ??
        getDashboardPathForRole(publicUser.role);

      const response = successResponse({
        user: publicUser,
        token,
        redirect,
      });

      response.cookies.set(AUTH_COOKIE, token, {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/",
        maxAge: duration,
      });

      return response;
    },
  });
}
