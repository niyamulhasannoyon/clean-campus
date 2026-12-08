import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createApiHandler, type AuthResult } from "@/lib/api-guard";
import { errorResponse, successResponse } from "@/lib/api-response";
import type { UserWithStaff } from "@/lib/user";
import type { User } from "@/types/auth";

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: "user_123",
    fullName: "Test Member",
    phone: "01700000000",
    email: "member@campus.edu",
    departmentOrHall: "CSE",
    role: "MEMBER",
    ratingAvg: 5,
    ratingCount: 1,
    isSuspended: false,
    ...overrides,
  };
}

function makeAuthSuccess(
  userOverrides: Partial<User> = {},
  rawSuspended?: boolean,
): AuthResult {
  const user = makeUser(userOverrides);
  const rawUser = {
    ...user,
    isSuspended: rawSuspended ?? Boolean(user.isSuspended),
  } as unknown as UserWithStaff;
  return { user, rawUser };
}

function makeJsonRequest(
  url: string,
  body: string | Uint8Array,
  init: {
    method?: string;
    contentType?: string | null;
    headers?: Record<string, string>;
  } = {},
): Request {
  const headers = new Headers(init.headers);
  if (init.contentType !== null) {
    headers.set("Content-Type", init.contentType ?? "application/json");
  }
  const bodyInit: BodyInit =
    typeof body === "string" ? body : new Uint8Array(body);
  return new Request(url, {
    method: init.method ?? "POST",
    headers,
    body: bodyInit,
  });
}

describe("createApiHandler", () => {
  it("executes handler with typed auth/body/params and attaches security headers (example: POST /api/reports)", async () => {
    const createReportSchema = z.object({
      title: z.string().min(3),
    });

    const authenticate = vi.fn(async () => makeAuthSuccess({ role: "MEMBER" }));
    const rateLimit = vi.fn(async () => ({
      allowed: true,
      limit: 20,
      remaining: 19,
      resetAtMs: Date.now() + 60_000,
      retryAfterSeconds: 60,
    }));

    // Clean POST /api/reports handler signature using createApiHandler:
    const POST = createApiHandler({
      roles: ["MEMBER", "STAFF", "ADMIN"],
      bodySchema: createReportSchema,
      rateLimit: { keyPrefix: "reports:create", limit: 20, windowMs: 60_000 },
      deps: { authenticate, rateLimit, getIp: () => "203.0.113.10" },
      handler: async ({ auth, body, params }) => {
        return successResponse(
          {
            id: "rep_1",
            title: body.title,
            reporterId: auth.user.id,
            params,
          },
          201,
        );
      },
    });

    const request = makeJsonRequest(
      "https://cleancampus.test/api/reports",
      JSON.stringify({ title: "Spill near lab" }),
      { contentType: "application/json; charset=utf-8" },
    );

    const response = await POST(request);
    const json = await response.json();

    expect(response.status).toBe(201);
    expect(json).toEqual({
      success: true,
      data: {
        id: "rep_1",
        title: "Spill near lab",
        reporterId: "user_123",
        params: {},
      },
    });
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(rateLimit).toHaveBeenCalledWith({
      key: "reports:create:ip:203.0.113.10",
      limit: 20,
      windowMs: 60_000,
    });
  });

  it("blocks suspended users on mutating routes with 403 ACCOUNT_SUSPENDED before body parsing", async () => {
    const parseSpy = vi.spyOn(JSON, "parse");
    const handler = vi.fn();
    const authenticate = vi.fn(async () =>
      makeAuthSuccess({ isSuspended: false }, true),
    );

    const POST = createApiHandler({
      bodySchema: z.object({ title: z.string() }),
      deps: { authenticate },
      handler,
    });

    const response = await POST(
      makeJsonRequest(
        "https://cleancampus.test/api/reports",
        JSON.stringify({ title: "Should not parse" }),
      ),
    );
    expect(parseSpy).not.toHaveBeenCalled();
    parseSpy.mockRestore();

    const json = await response.json();

    expect(response.status).toBe(403);
    expect(json.error?.code).toBe("ACCOUNT_SUSPENDED");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(handler).not.toHaveBeenCalled();
  });

  it("rejects oversized JSON body (100 KB > 64 KB) with 413 PAYLOAD_TOO_LARGE without calling JSON.parse", async () => {
    const parseSpy = vi.spyOn(JSON, "parse");
    const handler = vi.fn();
    const authenticate = vi.fn(async () => makeAuthSuccess());

    const POST = createApiHandler({
      bodySchema: z.object({ title: z.string() }),
      deps: { authenticate },
      handler,
    });

    const largePayload = JSON.stringify({ title: "a".repeat(100 * 1024) });
    const response = await POST(
      makeJsonRequest("https://cleancampus.test/api/reports", largePayload),
    );
    expect(parseSpy).not.toHaveBeenCalled();
    parseSpy.mockRestore();

    const json = await response.json();

    expect(response.status).toBe(413);
    expect(json.error?.code).toBe("PAYLOAD_TOO_LARGE");
    expect(handler).not.toHaveBeenCalled();
  });

  it("aborts streamed body exceeding maxBodyBytes even when Content-Length is spoofed or missing", async () => {
    const parseSpy = vi.spyOn(JSON, "parse");
    const handler = vi.fn();
    const authenticate = vi.fn(async () => makeAuthSuccess());

    const POST = createApiHandler({
      maxBodyBytes: 32,
      bodySchema: z.object({ note: z.string() }),
      deps: { authenticate },
      handler,
    });

    // Stream 64 bytes with a spoofed Content-Length of 10
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();
        controller.enqueue(encoder.encode('{"note":"'));
        controller.enqueue(encoder.encode("x".repeat(50)));
        controller.enqueue(encoder.encode('"}'));
        controller.close();
      },
    });

    const request = new Request("https://cleancampus.test/api/reports", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": "10",
      },
      body: stream,
      duplex: "half",
    } as RequestInit);

    const response = await POST(request);
    expect(parseSpy).not.toHaveBeenCalled();
    parseSpy.mockRestore();

    const json = await response.json();

    expect(response.status).toBe(413);
    expect(json.error?.code).toBe("PAYLOAD_TOO_LARGE");
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns 400 INVALID_JSON for malformed JSON or mismatched Content-Type", async () => {
    const authenticate = vi.fn(async () => makeAuthSuccess());
    const handler = vi.fn();

    const POST = createApiHandler({
      bodySchema: z.object({ title: z.string() }),
      deps: { authenticate },
      handler,
    });

    const wrongTypeRes = await POST(
      makeJsonRequest(
        "https://cleancampus.test/api/reports",
        JSON.stringify({ title: "Hi" }),
        { contentType: "text/plain" },
      ),
    );
    expect(wrongTypeRes.status).toBe(400);
    expect((await wrongTypeRes.json()).error?.code).toBe("INVALID_JSON");

    const malformedRes = await POST(
      makeJsonRequest("https://cleancampus.test/api/reports", '{"title": '),
    );
    expect(malformedRes.status).toBe(400);
    expect((await malformedRes.json()).error?.code).toBe("INVALID_JSON");
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns 400 VALIDATION_ERROR when Zod validation fails", async () => {
    const authenticate = vi.fn(async () => makeAuthSuccess());
    const handler = vi.fn();

    const POST = createApiHandler({
      bodySchema: z.object({ title: z.string().min(5) }),
      deps: { authenticate },
      handler,
    });

    const response = await POST(
      makeJsonRequest(
        "https://cleancampus.test/api/reports",
        JSON.stringify({ title: "Hi" }),
      ),
    );
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(json.error?.code).toBe("VALIDATION_ERROR");
    expect(json.error?.fieldErrors?.title).toBeDefined();
    expect(handler).not.toHaveBeenCalled();
  });

  it("propagates role denial from authenticateRequest with security headers", async () => {
    const handler = vi.fn();
    const authenticate = vi.fn(async () => ({
      error: errorResponse(
        "FORBIDDEN",
        "You do not have permission to perform this action.",
        403,
      ),
    }));

    const POST = createApiHandler({
      roles: ["ADMIN"],
      deps: { authenticate },
      handler,
    });

    const response = await POST(
      new Request("https://cleancampus.test/api/admin/action", {
        method: "POST",
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(403);
    expect(json.error?.code).toBe("FORBIDDEN");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(authenticate).toHaveBeenCalledWith(expect.any(Request), ["ADMIN"]);
    expect(handler).not.toHaveBeenCalled();
  });

  it("enforces IP rate limit before authenticateRequest and body parsing", async () => {
    const authenticate = vi.fn(async () => makeAuthSuccess());
    const handler = vi.fn();
    const rateLimit = vi.fn(async () => ({
      allowed: false,
      limit: 5,
      remaining: 0,
      resetAtMs: Date.now() + 30_000,
      retryAfterSeconds: 30,
    }));

    const POST = createApiHandler({
      auth: false,
      rateLimit: {
        keyPrefix: "public:contact",
        scope: "ip",
        limit: 5,
        windowMs: 60_000,
      },
      bodySchema: z.object({ message: z.string() }),
      deps: { authenticate, rateLimit, getIp: () => "198.51.100.7" },
      handler,
    });

    const response = await POST(
      makeJsonRequest("https://cleancampus.test/api/contact", "not-even-json"),
    );

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("30");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(authenticate).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
  });

  it("enforces user-scoped rate limit after authenticateRequest and before body parsing", async () => {
    const authenticate = vi.fn(async () => makeAuthSuccess({ id: "u_rate_9" }));
    const handler = vi.fn();
    const rateLimit = vi.fn(async () => ({
      allowed: false,
      limit: 10,
      remaining: 0,
      resetAtMs: Date.now() + 15_000,
      retryAfterSeconds: 15,
    }));

    const POST = createApiHandler({
      rateLimit: {
        keyPrefix: "ai:analyze",
        scope: "user",
        limit: 10,
        windowMs: 60_000,
      },
      bodySchema: z.object({ prompt: z.string() }),
      deps: { authenticate, rateLimit },
      handler,
    });

    const response = await POST(
      makeJsonRequest("https://cleancampus.test/api/ai", "invalid-json"),
    );

    expect(response.status).toBe(429);
    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(rateLimit).toHaveBeenCalledWith({
      key: "ai:analyze:user:u_rate_9",
      limit: 10,
      windowMs: 60_000,
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("skips JSON parsing on GET routes, awaits Next.js 15 async params, and honors public cacheControl only on 2xx", async () => {
    const parseSpy = vi.spyOn(JSON, "parse");
    const GET = createApiHandler<undefined, false, { id: string }>({
      auth: false,
      cacheControl: "public, max-age=60",
      handler: async ({ auth, body, params }) => {
        expect(auth).toBeNull();
        expect(body).toBeUndefined();
        if (params.id === "missing") {
          return errorResponse("NOT_FOUND", "Zone not found", 404);
        }
        return successResponse({ zoneId: params.id });
      },
    });

    const okRes = await GET(new Request("https://cleancampus.test/api/zones/z1"), {
      params: Promise.resolve({ id: "z1" }),
    });
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("Cache-Control")).toBe("public, max-age=60");
    expect(okRes.headers.get("X-Content-Type-Options")).toBe("nosniff");

    const errRes = await GET(
      new Request("https://cleancampus.test/api/zones/missing"),
      { params: Promise.resolve({ id: "missing" }) },
    );
    expect(errRes.status).toBe(404);
    expect(errRes.headers.get("Cache-Control")).toBe("no-store");
    expect(parseSpy).not.toHaveBeenCalled();

    parseSpy.mockRestore();
  });

  it("catches unhandled handler exceptions, logs sanitized error, and returns 500 without leaking stack or secrets", async () => {
    const authenticate = vi.fn(async () => makeAuthSuccess());
    const logError = vi.fn();

    const GET = createApiHandler({
      deps: { authenticate, logError },
      handler: async () => {
        throw new Error("DB connection failed: postgres://secret_pw@db:5432");
      },
    });

    const response = await GET(
      new Request("https://cleancampus.test/api/reports", { method: "GET" }),
    );
    const json = await response.json();

    expect(response.status).toBe(500);
    expect(json).toEqual({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong. Please try again.",
      },
    });
    expect(JSON.stringify(json)).not.toContain("secret_pw");
    expect(JSON.stringify(json)).not.toContain("at ");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(logError).toHaveBeenCalledTimes(1);
  });
});
