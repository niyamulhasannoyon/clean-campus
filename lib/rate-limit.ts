import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { ApiResponse } from "@/types/auth";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

const globalForRateLimit = globalThis as unknown as {
  cleancampusRateLimitStore?: Map<string, number[]>;
};

const memoryStore =
  globalForRateLimit.cleancampusRateLimitStore ?? new Map<string, number[]>();

if (process.env.NODE_ENV !== "production") {
  globalForRateLimit.cleancampusRateLimitStore = memoryStore;
}

function pruneMemoryStore(now: number, maxWindowMs: number) {
  if (memoryStore.size <= 500) return;
  const cutoff = now - maxWindowMs;
  for (const [k, timestamps] of memoryStore.entries()) {
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      memoryStore.delete(k);
    } else {
      memoryStore.set(k, active);
    }
  }
}

function checkInMemorySlidingWindow(
  key: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - windowMs;
  pruneMemoryStore(now, windowMs);

  const existing = (memoryStore.get(key) ?? []).filter((ts) => ts > windowStart);

  if (existing.length >= limit) {
    const oldestInWindow = existing[0] ?? now;
    const resetAtMs = oldestInWindow + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - now) / 1000));
    memoryStore.set(key, existing);
    return {
      allowed: false,
      limit,
      remaining: 0,
      resetAtMs,
      retryAfterSeconds,
    };
  }

  const next = [...existing, now];
  memoryStore.set(key, next);
  const resetAtMs = (next[0] ?? now) + windowMs;
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - next.length),
    resetAtMs,
    retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - now) / 1000)),
  };
}

async function checkUpstashSlidingWindow(
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult | null> {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!restUrl || !restToken) return null;

  const now = Date.now();
  const windowStart = now - windowMs;
  const redisKey = `cleancampus:rl:${key}`;
  const member = `${now}-${randomUUID()}`;

  try {
    const response = await fetch(`${restUrl.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["ZREMRANGEBYSCORE", redisKey, 0, windowStart],
        ["ZCARD", redisKey],
        ["ZADD", redisKey, now, member],
        ["PEXPIRE", redisKey, windowMs],
      ]),
      cache: "no-store",
    });

    if (!response.ok) return null;
    const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
    if (!contentType.includes("application/json")) return null;
    const payload = (await response.json()) as Array<{ result?: number }>;
    const currentCount = Number(payload?.[1]?.result ?? 0);

    if (currentCount >= limit) {
      // Remove the speculatively added member when already over limit
      void fetch(`${restUrl.replace(/\/$/, "")}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${restToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([["ZREM", redisKey, member]]),
        cache: "no-store",
      }).catch(() => {});

      const resetAtMs = now + windowMs;
      return {
        allowed: false,
        limit,
        remaining: 0,
        resetAtMs,
        retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
      };
    }

    const remaining = Math.max(0, limit - (currentCount + 1));
    return {
      allowed: true,
      limit,
      remaining,
      resetAtMs: now + windowMs,
      retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
    };
  } catch {
    return null;
  }
}

export async function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<RateLimitResult> {
  const upstashResult = await checkUpstashSlidingWindow(
    params.key,
    params.limit,
    params.windowMs,
  );
  if (upstashResult) return upstashResult;

  return checkInMemorySlidingWindow(params.key, params.limit, params.windowMs);
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  return "unknown";
}

export function rateLimitErrorResponse(
  result: RateLimitResult,
  message = "Too many requests. Please wait a moment and try again.",
) {
  return NextResponse.json<ApiResponse<never>>(
    {
      success: false,
      error: {
        code: "RATE_LIMITED",
        message,
      },
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSeconds),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": String(result.remaining),
        "X-RateLimit-Reset": String(Math.ceil(result.resetAtMs / 1000)),
      },
    },
  );
}
