import type { ApiRateLimitConfig } from "@/lib/api-guard";

export const REPORT_WRITE_RATE_LIMITS = {
  create: {
    keyPrefix: "reports:create",
    limit: 10,
    windowMs: 60 * 60 * 1000,
    scope: "user",
    message: "Too many cleaning reports submitted. Please try again later.",
  },
  cancel: {
    keyPrefix: "reports:cancel",
    limit: 20,
    windowMs: 10 * 60 * 1000,
    scope: "user",
    message: "Too many cancellation requests. Please try again shortly.",
  },
  accept: {
    keyPrefix: "reports:accept",
    limit: 30,
    windowMs: 10 * 60 * 1000,
    scope: "user",
    message: "Too many accept requests. Please try again shortly.",
  },
  complete: {
    keyPrefix: "reports:complete",
    limit: 30,
    windowMs: 10 * 60 * 1000,
    scope: "user",
    message: "Too many completion requests. Please try again shortly.",
  },
  reopen: {
    keyPrefix: "reports:reopen",
    limit: 10,
    windowMs: 60 * 60 * 1000,
    scope: "user",
    message: "Too many reopen requests. Please try again later.",
  },
} as const satisfies Record<string, ApiRateLimitConfig>;

export const REPORT_WRITE_BODY_LIMITS = {
  create: 16 * 1024,
  cancel: 4 * 1024,
  complete: 16 * 1024,
  reopen: 8 * 1024,
} as const;
