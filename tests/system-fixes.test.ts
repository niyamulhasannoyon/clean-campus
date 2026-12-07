import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authenticateRequest: vi.fn(),
  campusZoneFindMany: vi.fn(),
  campusZoneCount: vi.fn(),
  campusZoneCreateMany: vi.fn(),
  cleaningReportFindUnique: vi.fn(),
  cleaningReportFindUniqueOrThrow: vi.fn(),
  cleaningReportUpdateMany: vi.fn(),
  userFindUnique: vi.fn(),
  checkRateLimit: vi.fn(),
  publishRealtimeEvent: vi.fn(),
}));

vi.mock("@/lib/server-auth", () => ({
  authenticateRequest: mocks.authenticateRequest,
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mocks.checkRateLimit,
  rateLimitErrorResponse: vi.fn(),
}));

vi.mock("@/lib/realtime-bus", () => ({
  publishRealtimeEvent: mocks.publishRealtimeEvent,
}));

vi.mock("@/lib/push-notifications", () => ({
  sendPushToUser: vi.fn(async () => {}),
  sendPushToUsers: vi.fn(async () => {}),
}));

vi.mock("@/lib/db", () => {
  const tx = {
    user: { findUnique: mocks.userFindUnique },
    cleaningReport: {
      findUnique: mocks.cleaningReportFindUnique,
      findUniqueOrThrow: mocks.cleaningReportFindUniqueOrThrow,
      updateMany: mocks.cleaningReportUpdateMany,
    },
    notification: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };
  return {
    prisma: {
      $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
      campusZone: {
        findMany: mocks.campusZoneFindMany,
        count: mocks.campusZoneCount,
        createMany: mocks.campusZoneCreateMany,
      },
      cleaningReport: {
        findUnique: mocks.cleaningReportFindUnique,
      },
    },
  };
});

describe("regression tests for verified system fixes", () => {
  const originalRepoEnv = process.env.GITHUB_RELEASE_REPO;
  const originalDownloadUrl = process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL;
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkRateLimit.mockResolvedValue({ allowed: true });
  });

  afterEach(() => {
    if (originalRepoEnv === undefined) {
      delete process.env.GITHUB_RELEASE_REPO;
    } else {
      process.env.GITHUB_RELEASE_REPO = originalRepoEnv;
    }
    if (originalDownloadUrl === undefined) {
      delete process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL;
    } else {
      process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL = originalDownloadUrl;
    }
    global.fetch = originalFetch;
  });

  it("GET /api/zones returns standard 500 JSON error without double-wrapping NextResponse", async () => {
    mocks.campusZoneFindMany.mockRejectedValueOnce(new Error("DB down"));
    const { GET } = await import("@/app/api/zones/route");

    const res = await GET();
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toEqual({
      success: false,
      error: {
        code: "ZONES_FETCH_FAILED",
        message: "Unable to load campus zones.",
      },
    });
  });

  it("GET /api/zones auto-seeds default campus zones when the database has none", async () => {
    const seededZone = {
      id: "zone-1",
      code: "AC-1",
      nameEn: "Academic Building 1",
      nameBn: "একাডেমিক ভবন ১",
      type: "ACADEMIC",
      isActive: true,
      sortOrder: 1,
    };
    mocks.campusZoneFindMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([seededZone]);
    mocks.campusZoneCount.mockResolvedValueOnce(0);
    mocks.campusZoneCreateMany.mockResolvedValueOnce({ count: 10 });

    const { GET } = await import("@/app/api/zones/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      success: true,
      data: { zones: [seededZone] },
    });
    expect(mocks.campusZoneCreateMany).toHaveBeenCalledTimes(1);
  });

  it("GET /api/zones does not auto-seed when zones exist but are inactive", async () => {
    mocks.campusZoneFindMany.mockResolvedValueOnce([]);
    mocks.campusZoneCount.mockResolvedValueOnce(3);

    const { GET } = await import("@/app/api/zones/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      success: true,
      data: { zones: [] },
    });
    expect(mocks.campusZoneCreateMany).not.toHaveBeenCalled();
  });

  it("PATCH /api/profile blocks suspended users in read-only mode", async () => {
    mocks.authenticateRequest.mockResolvedValueOnce({
      error: null,
      user: { id: "user-1", role: "MEMBER" },
      rawUser: { id: "user-1", isSuspended: true },
    });
    const { PATCH } = await import("@/app/api/profile/route");

    const req = new NextRequest("http://localhost:3000/api/profile", {
      method: "PATCH",
      body: JSON.stringify({ fullName: "Updated Name" }),
    });
    const res = await PATCH(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("ACCOUNT_SUSPENDED");
  });

  it("POST /api/uploads/image blocks suspended users before upload", async () => {
    mocks.authenticateRequest.mockResolvedValueOnce({
      error: null,
      user: { id: "user-1", role: "MEMBER" },
      rawUser: { id: "user-1", isSuspended: true },
    });
    const { POST } = await import("@/app/api/uploads/image/route");

    const req = new NextRequest("http://localhost:3000/api/uploads/image", {
      method: "POST",
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("ACCOUNT_SUSPENDED");
  });

  it("PATCH /api/reports/[id] rejects concurrent cancellation race with 409", async () => {
    mocks.authenticateRequest.mockResolvedValueOnce({
      error: null,
      user: { id: "member-1", role: "MEMBER" },
      rawUser: { id: "member-1", isSuspended: false },
    });
    mocks.cleaningReportFindUnique.mockResolvedValueOnce({
      id: "report-1",
      reporterId: "member-1",
      status: "OPEN",
    });
    mocks.cleaningReportUpdateMany.mockResolvedValueOnce({ count: 0 });

    const { PATCH } = await import("@/app/api/reports/[id]/route");
    const req = new NextRequest("http://localhost:3000/api/reports/report-1", {
      method: "PATCH",
      body: JSON.stringify({ status: "CANCELLED" }),
    });
    const res = await PATCH(req, { params: Promise.resolve({ id: "report-1" }) });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("INVALID_STATUS");
  });

  it("completeCleaningReport rejects suspended/unapproved staff and reopenCleaningReport rejects hidden posts", async () => {
    const { completeCleaningReport, reopenCleaningReport, toCleaningErrorResponse } =
      await import("@/lib/cleaning-service");

    mocks.userFindUnique.mockResolvedValueOnce({
      role: "STAFF",
      isSuspended: true,
      staffProfile: { verificationStatus: "APPROVED" },
    });

    await expect(
      completeCleaningReport({
        reportId: "r-1",
        staffId: "staff-1",
        afterPhotos: ["/api/uploads/file/a.jpg"],
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const res = toCleaningErrorResponse(err);
      return res !== null && res.status === 403;
    });

    mocks.cleaningReportFindUnique.mockResolvedValueOnce({
      id: "r-2",
      reporterId: "member-1",
      assignedStaffId: "staff-1",
      status: "COMPLETED",
      isHidden: true,
    });

    await expect(
      reopenCleaningReport({
        reportId: "r-2",
        reporterId: "member-1",
        reason: "Still dirty",
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const res = toCleaningErrorResponse(err);
      return res !== null && res.status === 404;
    });
  });

  it("getLatestAppRelease defaults release repo to niyamulhasannoyon/clean-campus", async () => {
    delete process.env.GITHUB_RELEASE_REPO;
    delete process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL;
    global.fetch = vi.fn(async () => new Response("Not Found", { status: 404 })) as typeof fetch;

    const { getLatestAppRelease } = await import("@/lib/app-release");
    const release = await getLatestAppRelease();
    expect(release.allReleasesUrl).toBe(
      "https://github.com/niyamulhasannoyon/clean-campus/releases",
    );
  });
});
