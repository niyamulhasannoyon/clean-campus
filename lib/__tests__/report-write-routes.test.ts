import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-response";
import {
  REPORT_WRITE_BODY_LIMITS,
  REPORT_WRITE_RATE_LIMITS,
} from "@/lib/report-write-policies";
import type { UserWithStaff } from "@/lib/user";
import type { User } from "@/types/auth";

const {
  mockAuthenticateRequest,
  mockPrisma,
  mockSerializeCleaningReport,
  mockPublishRealtimeEvent,
  mockNotifyZoneStaffForNewReport,
  mockAcceptCleaningReport,
  mockCompleteCleaningReport,
  mockReopenCleaningReport,
  mockToCleaningErrorResponse,
} = vi.hoisted(() => ({
  mockAuthenticateRequest: vi.fn(),
  mockPrisma: {
    campusZone: { findUnique: vi.fn() },
    cleaningReport: {
      create: vi.fn(),
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(),
  },
  mockSerializeCleaningReport: vi.fn((report: unknown) => report),
  mockPublishRealtimeEvent: vi.fn(),
  mockNotifyZoneStaffForNewReport: vi.fn(async () => undefined),
  mockAcceptCleaningReport: vi.fn(),
  mockCompleteCleaningReport: vi.fn(),
  mockReopenCleaningReport: vi.fn(),
  mockToCleaningErrorResponse: vi.fn(),
}));

vi.mock("@/lib/server-auth", () => ({
  authenticateRequest: mockAuthenticateRequest,
}));

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/post-serializer", () => ({
  fullReportInclude: {},
  serializeCleaningReport: mockSerializeCleaningReport,
}));

vi.mock("@/lib/realtime-bus", () => ({
  publishRealtimeEvent: mockPublishRealtimeEvent,
}));

vi.mock("@/lib/cleaning-service", () => ({
  notifyZoneStaffForNewReport: mockNotifyZoneStaffForNewReport,
  acceptCleaningReport: mockAcceptCleaningReport,
  completeCleaningReport: mockCompleteCleaningReport,
  reopenCleaningReport: mockReopenCleaningReport,
  toCleaningErrorResponse: mockToCleaningErrorResponse,
}));

import { POST as postReports } from "@/app/api/reports/route";
import { PATCH as patchReportById } from "@/app/api/reports/[id]/route";
import { POST as postAcceptReport } from "@/app/api/reports/[id]/accept/route";
import { POST as postCompleteReport } from "@/app/api/reports/[id]/complete/route";
import { POST as postReopenReport } from "@/app/api/reports/[id]/reopen/route";

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: "user_member_1",
    fullName: "Test User",
    phone: "01700000000",
    email: "user@campus.edu",
    departmentOrHall: "CSE",
    role: "MEMBER",
    ratingAvg: 5,
    ratingCount: 1,
    isSuspended: false,
    ...overrides,
  };
}

function makeAuth(
  overrides: Partial<User> = {},
  allowedRoles?: Array<User["role"]>,
) {
  const user = makeUser(overrides);
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      error: errorResponse(
        "FORBIDDEN",
        "You do not have permission to perform this action.",
        403,
      ),
    };
  }
  const rawUser = {
    ...user,
    isSuspended: Boolean(user.isSuspended),
  } as unknown as UserWithStaff;
  return { user, rawUser };
}

function makeJsonRequest(
  url: string,
  method: "POST" | "PATCH",
  payload: unknown,
) {
  return new NextRequest(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

function expectSecurityHeaders(response: Response) {
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
}

function validCreatePayload() {
  return {
    zoneId: "zone_1",
    floor: "2nd Floor",
    spotDetail: "Room 204 corridor",
    category: "LIQUID_SPILL",
    urgency: "NORMAL",
    title: "Water spill near lab",
    description: "Large water spill in front of the lab door.",
    beforePhotos: ["/uploads/before-1.jpg"],
  };
}

class MockDomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

describe("report write route guards & policies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const globalStore = globalThis as unknown as {
      cleancampusRateLimitStore?: Map<string, number[]>;
    };
    globalStore.cleancampusRateLimitStore?.clear();

    mockToCleaningErrorResponse.mockImplementation((error: unknown) => {
      if (error instanceof MockDomainError) {
        return errorResponse(error.code, error.message, error.status);
      }
      return null;
    });
  });

  afterAll(() => {
    const rows = [
      {
        endpoint: "POST /api/reports",
        roles: "MEMBER, ADMIN",
        bodyLimitBytes: REPORT_WRITE_BODY_LIMITS.create,
        rateLimit: `${REPORT_WRITE_RATE_LIMITS.create.limit}/${REPORT_WRITE_RATE_LIMITS.create.windowMs}ms (${REPORT_WRITE_RATE_LIMITS.create.keyPrefix})`,
      },
      {
        endpoint: "PATCH /api/reports/[id]",
        roles: "ANY (reporter/ADMIN)",
        bodyLimitBytes: REPORT_WRITE_BODY_LIMITS.cancel,
        rateLimit: `${REPORT_WRITE_RATE_LIMITS.cancel.limit}/${REPORT_WRITE_RATE_LIMITS.cancel.windowMs}ms (${REPORT_WRITE_RATE_LIMITS.cancel.keyPrefix})`,
      },
      {
        endpoint: "POST /api/reports/[id]/accept",
        roles: "STAFF",
        bodyLimitBytes: 0,
        rateLimit: `${REPORT_WRITE_RATE_LIMITS.accept.limit}/${REPORT_WRITE_RATE_LIMITS.accept.windowMs}ms (${REPORT_WRITE_RATE_LIMITS.accept.keyPrefix})`,
      },
      {
        endpoint: "POST /api/reports/[id]/complete",
        roles: "STAFF",
        bodyLimitBytes: REPORT_WRITE_BODY_LIMITS.complete,
        rateLimit: `${REPORT_WRITE_RATE_LIMITS.complete.limit}/${REPORT_WRITE_RATE_LIMITS.complete.windowMs}ms (${REPORT_WRITE_RATE_LIMITS.complete.keyPrefix})`,
      },
      {
        endpoint: "POST /api/reports/[id]/reopen",
        roles: "MEMBER",
        bodyLimitBytes: REPORT_WRITE_BODY_LIMITS.reopen,
        rateLimit: `${REPORT_WRITE_RATE_LIMITS.reopen.limit}/${REPORT_WRITE_RATE_LIMITS.reopen.windowMs}ms (${REPORT_WRITE_RATE_LIMITS.reopen.keyPrefix})`,
      },
    ];
    console.info("Guarded report write endpoints summary:", rows);
  });

  it("exports exact rate-limit and body-size policy constants", () => {
    expect(REPORT_WRITE_RATE_LIMITS.create).toMatchObject({
      keyPrefix: "reports:create",
      limit: 10,
      windowMs: 60 * 60 * 1000,
      scope: "user",
    });
    expect(REPORT_WRITE_RATE_LIMITS.cancel).toMatchObject({
      keyPrefix: "reports:cancel",
      limit: 20,
      windowMs: 10 * 60 * 1000,
      scope: "user",
    });
    expect(REPORT_WRITE_RATE_LIMITS.accept).toMatchObject({
      keyPrefix: "reports:accept",
      limit: 30,
      windowMs: 10 * 60 * 1000,
      scope: "user",
    });
    expect(REPORT_WRITE_RATE_LIMITS.complete).toMatchObject({
      keyPrefix: "reports:complete",
      limit: 30,
      windowMs: 10 * 60 * 1000,
      scope: "user",
    });
    expect(REPORT_WRITE_RATE_LIMITS.reopen).toMatchObject({
      keyPrefix: "reports:reopen",
      limit: 10,
      windowMs: 60 * 60 * 1000,
      scope: "user",
    });
    expect(REPORT_WRITE_BODY_LIMITS).toEqual({
      create: 16 * 1024,
      cancel: 4 * 1024,
      complete: 16 * 1024,
      reopen: 8 * 1024,
    });
  });

  it("POST /api/reports creates report (201) with security headers and side effects", async () => {
    mockAuthenticateRequest.mockImplementation(async (_req, roles) =>
      makeAuth({ id: "member_1", role: "MEMBER" }, roles),
    );
    mockPrisma.campusZone.findUnique.mockResolvedValue({
      id: "zone_1",
      code: "AB1",
      isActive: true,
    });
    mockPrisma.cleaningReport.create.mockResolvedValue({
      id: "rep_1",
      zoneId: "zone_1",
      floor: "2nd Floor",
      title: "Water spill near lab",
      category: "LIQUID_SPILL",
      urgency: "NORMAL",
      status: "OPEN",
    });

    const response = await postReports(
      makeJsonRequest(
        "https://cleancampus.test/api/reports",
        "POST",
        validCreatePayload(),
      ),
    );
    const json = await response.json();

    expect(response.status).toBe(201);
    expect(json).toMatchObject({
      success: true,
      data: { report: { id: "rep_1" } },
    });
    expectSecurityHeaders(response);
    expect(mockPublishRealtimeEvent).toHaveBeenCalledTimes(2);
    expect(mockNotifyZoneStaffForNewReport).toHaveBeenCalledTimes(1);
  });

  it("POST /api/reports blocks 11th request within 1 hour with 429 and retry headers", async () => {
    mockAuthenticateRequest.mockImplementation(async (_req, roles) =>
      makeAuth({ id: "member_spam", role: "MEMBER" }, roles),
    );
    mockPrisma.campusZone.findUnique.mockResolvedValue({
      id: "zone_1",
      code: "AB1",
      isActive: true,
    });
    mockPrisma.cleaningReport.create.mockResolvedValue({
      id: "rep_ok",
      zoneId: "zone_1",
      floor: "2nd Floor",
      title: "Water spill near lab",
      category: "LIQUID_SPILL",
      urgency: "NORMAL",
      status: "OPEN",
    });

    for (let i = 0; i < 10; i++) {
      const res = await postReports(
        makeJsonRequest(
          "https://cleancampus.test/api/reports",
          "POST",
          validCreatePayload(),
        ),
      );
      expect(res.status).toBe(201);
    }

    mockPrisma.campusZone.findUnique.mockClear();
    mockPrisma.cleaningReport.create.mockClear();
    mockNotifyZoneStaffForNewReport.mockClear();

    const blocked = await postReports(
      makeJsonRequest(
        "https://cleancampus.test/api/reports",
        "POST",
        validCreatePayload(),
      ),
    );
    const blockedJson = await blocked.json();

    expect(blocked.status).toBe(429);
    expect(blockedJson.error?.code).toBe("RATE_LIMITED");
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
    expectSecurityHeaders(blocked);
    expect(mockPrisma.campusZone.findUnique).not.toHaveBeenCalled();
    expect(mockPrisma.cleaningReport.create).not.toHaveBeenCalled();
    expect(mockNotifyZoneStaffForNewReport).not.toHaveBeenCalled();
  });

  it("POST /api/reports rejects 50 KB payload with 413 PAYLOAD_TOO_LARGE before DB or notifications", async () => {
    mockAuthenticateRequest.mockImplementation(async (_req, roles) =>
      makeAuth({ id: "member_big", role: "MEMBER" }, roles),
    );

    const oversizedPayload = {
      ...validCreatePayload(),
      description: "x".repeat(50 * 1024),
    };

    const response = await postReports(
      makeJsonRequest(
        "https://cleancampus.test/api/reports",
        "POST",
        oversizedPayload,
      ),
    );
    const json = await response.json();

    expect(response.status).toBe(413);
    expect(json.error?.code).toBe("PAYLOAD_TOO_LARGE");
    expectSecurityHeaders(response);
    expect(mockPrisma.campusZone.findUnique).not.toHaveBeenCalled();
    expect(mockPrisma.cleaningReport.create).not.toHaveBeenCalled();
    expect(mockNotifyZoneStaffForNewReport).not.toHaveBeenCalled();
  });

  it("PATCH /api/reports/[id] cancels open report for reporter and blocks non-reporter with 403", async () => {
    mockAuthenticateRequest.mockImplementation(async () =>
      makeAuth({ id: "member_owner", role: "MEMBER" }),
    );
    mockPrisma.cleaningReport.findUnique.mockResolvedValue({
      id: "rep_1",
      reporterId: "member_owner",
      status: "OPEN",
    });
    mockPrisma.$transaction.mockImplementation(async (fn) =>
      fn({
        cleaningReport: {
          updateMany: vi.fn(async () => ({ count: 1 })),
          findUniqueOrThrow: vi.fn(async () => ({
            id: "rep_1",
            status: "CANCELLED",
          })),
        },
      }),
    );

    const okRes = await patchReportById(
      makeJsonRequest(
        "https://cleancampus.test/api/reports/rep_1",
        "PATCH",
        { status: "CANCELLED" },
      ),
      { params: Promise.resolve({ id: "rep_1" }) },
    );
    const okJson = await okRes.json();

    expect(okRes.status).toBe(200);
    expect(okJson).toMatchObject({
      success: true,
      data: { report: { id: "rep_1", status: "CANCELLED" } },
    });
    expectSecurityHeaders(okRes);

    mockAuthenticateRequest.mockImplementation(async () =>
      makeAuth({ id: "member_other", role: "MEMBER" }),
    );
    const forbiddenRes = await patchReportById(
      makeJsonRequest(
        "https://cleancampus.test/api/reports/rep_1",
        "PATCH",
        { status: "CANCELLED" },
      ),
      { params: Promise.resolve({ id: "rep_1" }) },
    );
    const forbiddenJson = await forbiddenRes.json();

    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenJson.error?.code).toBe("FORBIDDEN");
    expectSecurityHeaders(forbiddenRes);
  });

  it("POST /api/reports/[id]/accept succeeds with empty body and no Content-Type header", async () => {
    mockAuthenticateRequest.mockImplementation(async (_req, roles) =>
      makeAuth({ id: "staff_1", role: "STAFF" }, roles),
    );
    mockAcceptCleaningReport.mockResolvedValue({
      id: "rep_1",
      status: "IN_PROGRESS",
    });

    const emptyRequest = new NextRequest(
      "https://cleancampus.test/api/reports/rep_1/accept",
      { method: "POST" },
    );
    const response = await postAcceptReport(emptyRequest, {
      params: Promise.resolve({ id: "rep_1" }),
    });
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toMatchObject({
      success: true,
      data: { report: { id: "rep_1", status: "IN_PROGRESS" } },
    });
    expectSecurityHeaders(response);
    expect(mockAcceptCleaningReport).toHaveBeenCalledWith({
      reportId: "rep_1",
      staffId: "staff_1",
    });
  });

  it("POST /api/reports/[id]/accept blocks suspended STAFF with 403 ACCOUNT_SUSPENDED", async () => {
    mockAuthenticateRequest.mockImplementation(async (_req, roles) =>
      makeAuth({ id: "staff_susp", role: "STAFF", isSuspended: true }, roles),
    );

    const response = await postAcceptReport(
      new NextRequest("https://cleancampus.test/api/reports/rep_1/accept", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: "rep_1" }) },
    );
    const json = await response.json();

    expect(response.status).toBe(403);
    expect(json.error?.code).toBe("ACCOUNT_SUSPENDED");
    expectSecurityHeaders(response);
    expect(mockAcceptCleaningReport).not.toHaveBeenCalled();
  });

  it("rejects wrong roles on accept (MEMBER -> 403) and reopen (STAFF -> 403)", async () => {
    mockAuthenticateRequest.mockImplementation(async (_req, roles) =>
      makeAuth({ id: "member_1", role: "MEMBER" }, roles),
    );
    const acceptDenied = await postAcceptReport(
      new NextRequest("https://cleancampus.test/api/reports/rep_1/accept", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: "rep_1" }) },
    );
    expect(acceptDenied.status).toBe(403);
    expect((await acceptDenied.json()).error?.code).toBe("FORBIDDEN");
    expectSecurityHeaders(acceptDenied);
    expect(mockAcceptCleaningReport).not.toHaveBeenCalled();

    mockAuthenticateRequest.mockImplementation(async (_req, roles) =>
      makeAuth({ id: "staff_1", role: "STAFF" }, roles),
    );
    const reopenDenied = await postReopenReport(
      makeJsonRequest(
        "https://cleancampus.test/api/reports/rep_1/reopen",
        "POST",
        { reason: "Still dirty" },
      ),
      { params: Promise.resolve({ id: "rep_1" }) },
    );
    expect(reopenDenied.status).toBe(403);
    expect((await reopenDenied.json()).error?.code).toBe("FORBIDDEN");
    expectSecurityHeaders(reopenDenied);
    expect(mockReopenCleaningReport).not.toHaveBeenCalled();
  });

  it("preserves domain CleaningServiceError (409) and security headers on accept, complete, and reopen", async () => {
    mockAuthenticateRequest.mockImplementation(async (_req, roles) =>
      makeAuth({ id: "staff_1", role: "STAFF" }, roles),
    );
    mockAcceptCleaningReport.mockRejectedValue(
      new MockDomainError(
        "REPORT_ALREADY_ACCEPTED",
        "This report was already accepted.",
        409,
      ),
    );

    const acceptConflict = await postAcceptReport(
      new NextRequest("https://cleancampus.test/api/reports/rep_1/accept", {
        method: "POST",
      }),
      { params: Promise.resolve({ id: "rep_1" }) },
    );
    expect(acceptConflict.status).toBe(409);
    expect((await acceptConflict.json()).error?.code).toBe(
      "REPORT_ALREADY_ACCEPTED",
    );
    expectSecurityHeaders(acceptConflict);

    mockCompleteCleaningReport.mockRejectedValue(
      new MockDomainError(
        "INVALID_STATUS",
        "Report must be in progress before completion.",
        409,
      ),
    );
    const completeConflict = await postCompleteReport(
      makeJsonRequest(
        "https://cleancampus.test/api/reports/rep_1/complete",
        "POST",
        {
          afterPhotos: ["/uploads/after-1.jpg"],
          completionNote: "Cleaned thoroughly",
        },
      ),
      { params: Promise.resolve({ id: "rep_1" }) },
    );
    expect(completeConflict.status).toBe(409);
    expect((await completeConflict.json()).error?.code).toBe("INVALID_STATUS");
    expectSecurityHeaders(completeConflict);

    mockAuthenticateRequest.mockImplementation(async (_req, roles) =>
      makeAuth({ id: "member_1", role: "MEMBER" }, roles),
    );
    mockReopenCleaningReport.mockRejectedValue(
      new MockDomainError(
        "REOPEN_CONFLICT",
        "Report cannot be reopened right now.",
        409,
      ),
    );
    const reopenConflict = await postReopenReport(
      makeJsonRequest(
        "https://cleancampus.test/api/reports/rep_1/reopen",
        "POST",
        { reason: "Floor is still sticky" },
      ),
      { params: Promise.resolve({ id: "rep_1" }) },
    );
    expect(reopenConflict.status).toBe(409);
    expect((await reopenConflict.json()).error?.code).toBe("REOPEN_CONFLICT");
    expectSecurityHeaders(reopenConflict);
  });

  it("POST /api/reports/[id]/complete and /reopen succeed for valid payloads", async () => {
    mockAuthenticateRequest.mockImplementation(async (_req, roles) =>
      makeAuth({ id: "staff_1", role: "STAFF" }, roles),
    );
    mockCompleteCleaningReport.mockResolvedValue({
      id: "rep_1",
      status: "COMPLETED",
    });

    const completeRes = await postCompleteReport(
      makeJsonRequest(
        "https://cleancampus.test/api/reports/rep_1/complete",
        "POST",
        {
          afterPhotos: ["/uploads/after-1.jpg"],
          completionNote: "Mopped and dried.",
        },
      ),
      { params: Promise.resolve({ id: "rep_1" }) },
    );
    expect(completeRes.status).toBe(200);
    expect((await completeRes.json()).data?.report?.status).toBe("COMPLETED");
    expectSecurityHeaders(completeRes);

    mockAuthenticateRequest.mockImplementation(async (_req, roles) =>
      makeAuth({ id: "member_1", role: "MEMBER" }, roles),
    );
    mockReopenCleaningReport.mockResolvedValue({
      id: "rep_1",
      status: "REOPENED",
    });

    const reopenRes = await postReopenReport(
      makeJsonRequest(
        "https://cleancampus.test/api/reports/rep_1/reopen",
        "POST",
        { reason: "Residue still visible" },
      ),
      { params: Promise.resolve({ id: "rep_1" }) },
    );
    expect(reopenRes.status).toBe(200);
    expect((await reopenRes.json()).data?.report?.status).toBe("REOPENED");
    expectSecurityHeaders(reopenRes);
  });
});
