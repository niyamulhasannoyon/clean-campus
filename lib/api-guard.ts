import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { UserRole } from "@prisma/client";
import { errorResponse, validationErrorResponse } from "@/lib/api-response";
import {
  checkRateLimit,
  getClientIp,
  rateLimitErrorResponse,
  type RateLimitResult,
} from "@/lib/rate-limit";
import { authenticateRequest } from "@/lib/server-auth";
import type { UserWithStaff } from "@/lib/user";
import type { User } from "@/types/auth";

export const DEFAULT_MAX_BODY_BYTES = 64 * 1024;

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

export interface AuthenticatedContext {
  user: User;
  rawUser?: UserWithStaff;
  error?: never;
}

export type AuthResult =
  | AuthenticatedContext
  | { user?: never; rawUser?: never; error: Response };

export interface ApiRateLimitConfig {
  keyPrefix: string;
  limit: number;
  windowMs: number;
  /**
   * "ip" runs before authenticateRequest (default).
   * "user" runs after authenticateRequest and before body parsing, keyed by auth.user.id.
   */
  scope?: "ip" | "user";
  message?: string;
}

export interface ApiGuardDependencies {
  authenticate?: (
    request: NextRequest | Request,
    allowedRoles?: UserRole[],
  ) => Promise<AuthResult>;
  rateLimit?: (params: {
    key: string;
    limit: number;
    windowMs: number;
  }) => Promise<RateLimitResult>;
  getIp?: (request: Request) => string;
  logError?: (message: string, meta?: Record<string, string>) => void;
}

export interface RouteContext<
  TParams extends Record<string, string> = Record<string, string>,
> {
  params?: Promise<TParams> | TParams;
}

export interface ApiHandlerContext<
  TBody,
  TAuth extends boolean,
  TParams extends Record<string, string>,
> {
  request: NextRequest | Request;
  auth: TAuth extends false ? null : AuthenticatedContext;
  body: TBody;
  params: TParams;
}

export interface ApiHandlerOptions<
  TSchema extends z.ZodType | undefined = undefined,
  TAuth extends boolean = true,
  TParams extends Record<string, string> = Record<string, string>,
> {
  auth?: TAuth;
  roles?: UserRole[];
  blockSuspended?: boolean;
  rateLimit?: ApiRateLimitConfig;
  bodySchema?: TSchema;
  maxBodyBytes?: number;
  cacheControl?: string;
  deps?: ApiGuardDependencies;
  handler: (
    ctx: ApiHandlerContext<
      TSchema extends z.ZodType ? z.infer<TSchema> : undefined,
      TAuth,
      TParams
    >,
  ) => Promise<Response> | Response;
}

function defaultLogError(message: string, meta?: Record<string, string>) {
  if (meta) {
    console.error(message, meta);
  } else {
    console.error(message);
  }
}

function getSafePathname(request: Request): string {
  try {
    return new URL(request.url).pathname;
  } catch {
    return "unknown";
  }
}

function sanitizeErrorSummary(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`.slice(0, 300);
  }
  return "Unknown non-Error exception";
}

function applySecurityHeaders(
  response: Response,
  options: { cacheControl: string },
): Response {
  try {
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("Cache-Control", options.cacheControl);
    return response;
  } catch {
    const headers = new Headers(response.headers);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Cache-Control", options.cacheControl);
    return new NextResponse(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
}

function isJsonContentType(request: Request): boolean {
  const raw = request.headers.get("content-type");
  if (!raw) return false;
  const mediaType = raw.split(";")[0]?.trim().toLowerCase();
  return mediaType === "application/json";
}

async function readBoundedJsonBody(
  request: Request,
  maxBodyBytes: number,
): Promise<{ data: unknown } | { error: Response }> {
  if (!isJsonContentType(request)) {
    return {
      error: errorResponse(
        "INVALID_JSON",
        "Content-Type must be application/json.",
        400,
      ),
    };
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const declaredLength = Number(contentLengthHeader.trim());
    if (Number.isFinite(declaredLength) && declaredLength > maxBodyBytes) {
      return {
        error: errorResponse(
          "PAYLOAD_TOO_LARGE",
          `Request body exceeds the ${maxBodyBytes} byte limit.`,
          413,
        ),
      };
    }
  }

  if (!request.body) {
    return {
      error: errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400),
    };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBodyBytes) {
        await reader.cancel().catch(() => {});
        return {
          error: errorResponse(
            "PAYLOAD_TOO_LARGE",
            `Request body exceeds the ${maxBodyBytes} byte limit.`,
            413,
          ),
        };
      }
      chunks.push(value);
    }
  } catch {
    return {
      error: errorResponse("INVALID_JSON", "Unable to read JSON request body.", 400),
    };
  }

  if (totalBytes === 0) {
    return {
      error: errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400),
    };
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let rawText: string;
  try {
    rawText = new TextDecoder("utf-8", { fatal: true }).decode(combined);
  } catch {
    return {
      error: errorResponse("INVALID_JSON", "Request body must be valid UTF-8 JSON.", 400),
    };
  }

  try {
    return { data: JSON.parse(rawText) as unknown };
  } catch {
    return {
      error: errorResponse("INVALID_JSON", "Malformed JSON request body.", 400),
    };
  }
}

export function createApiHandler<
  TSchema extends z.ZodType | undefined = undefined,
  TAuth extends boolean = true,
  TParams extends Record<string, string> = Record<string, string>,
>(options: ApiHandlerOptions<TSchema, TAuth, TParams>) {
  const requireAuth = options.auth !== false;
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  const authenticate = options.deps?.authenticate ?? authenticateRequest;
  const rateLimit = options.deps?.rateLimit ?? checkRateLimit;
  const getIp = options.deps?.getIp ?? getClientIp;
  const logError = options.deps?.logError ?? defaultLogError;

  return async function apiRouteHandler(
    request: NextRequest | Request,
    context?: RouteContext<TParams>,
  ): Promise<Response> {
    const method = request.method.toUpperCase();

    try {
      const rateLimitConfig = options.rateLimit;
      const rateLimitScope = rateLimitConfig?.scope ?? "ip";

      // 1. Pre-auth IP rate limiting (runs before authenticateRequest & body parsing)
      if (rateLimitConfig && (rateLimitScope === "ip" || !requireAuth)) {
        const ip = getIp(request);
        const rl = await rateLimit({
          key: `${rateLimitConfig.keyPrefix}:ip:${ip}`,
          limit: rateLimitConfig.limit,
          windowMs: rateLimitConfig.windowMs,
        });
        if (!rl.allowed) {
          return applySecurityHeaders(
            rateLimitErrorResponse(rl, rateLimitConfig.message),
            { cacheControl: "no-store" },
          );
        }
      }

      // 2. Authentication & Role Check
      let authContext: AuthenticatedContext | null = null;
      if (requireAuth) {
        const authResult = await authenticate(request, options.roles);
        if ("error" in authResult && authResult.error) {
          return applySecurityHeaders(authResult.error, {
            cacheControl: "no-store",
          });
        }
        const resolvedAuth: AuthenticatedContext = {
          user: authResult.user,
          rawUser: authResult.rawUser,
        };
        authContext = resolvedAuth;

        // 3. Canonical Suspension Check (default true on mutating methods)
        const shouldBlockSuspended =
          options.blockSuspended ?? MUTATING_METHODS.has(method);
        const isSuspended = Boolean(
          resolvedAuth.rawUser?.isSuspended ?? resolvedAuth.user.isSuspended,
        );
        if (shouldBlockSuspended && isSuspended) {
          return applySecurityHeaders(
            errorResponse(
              "ACCOUNT_SUSPENDED",
              "Your account is currently suspended.",
              403,
            ),
            { cacheControl: "no-store" },
          );
        }

        // 4. Post-auth User rate limiting (runs before body parsing)
        if (rateLimitConfig && rateLimitScope === "user") {
          const rl = await rateLimit({
            key: `${rateLimitConfig.keyPrefix}:user:${resolvedAuth.user.id}`,
            limit: rateLimitConfig.limit,
            windowMs: rateLimitConfig.windowMs,
          });
          if (!rl.allowed) {
            return applySecurityHeaders(
              rateLimitErrorResponse(rl, rateLimitConfig.message),
              { cacheControl: "no-store" },
            );
          }
        }
      }

      // 5. Bounded JSON body parsing & Zod validation (only when bodySchema is set)
      let parsedBody: unknown = undefined;
      if (options.bodySchema) {
        const readResult = await readBoundedJsonBody(request, maxBodyBytes);
        if ("error" in readResult) {
          return applySecurityHeaders(readResult.error, {
            cacheControl: "no-store",
          });
        }

        const validation = options.bodySchema.safeParse(readResult.data);
        if (!validation.success) {
          return applySecurityHeaders(validationErrorResponse(validation.error), {
            cacheControl: "no-store",
          });
        }
        parsedBody = validation.data;
      }

      // 6. Resolve Next.js 15 async params and execute handler
      const resolvedParams = (await context?.params) ?? ({} as TParams);
      const response = await options.handler({
        request,
        auth: authContext as TAuth extends false ? null : AuthenticatedContext,
        body: parsedBody as TSchema extends z.ZodType
          ? z.infer<TSchema>
          : undefined,
        params: resolvedParams,
      });

      const isPublicGetSuccess =
        !requireAuth &&
        method === "GET" &&
        response.status < 400 &&
        Boolean(options.cacheControl);

      return applySecurityHeaders(response, {
        cacheControl: isPublicGetSuccess
          ? (options.cacheControl as string)
          : "no-store",
      });
    } catch (error) {
      logError("Unhandled API route error", {
        method,
        path: getSafePathname(request),
        detail: sanitizeErrorSummary(error),
      });

      return applySecurityHeaders(
        errorResponse(
          "INTERNAL_ERROR",
          "Something went wrong. Please try again.",
          500,
        ),
        { cacheControl: "no-store" },
      );
    }
  };
}
