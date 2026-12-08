import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { IssueCategory, ReportStatus, UrgencyLevel } from "@prisma/client";
import type { FullCleaningReport } from "@/lib/post-serializer";
import {
  InvalidCursorError,
  clampMemberReportsLimit,
  decodeMemberReportCursor,
  encodeMemberReportCursor,
  getMemberReportsPage,
  type MemberReportsRepository,
} from "@/lib/member-reports";

function makeReport(overrides: {
  id: string;
  reporterId?: string;
  zoneId?: string;
  category?: IssueCategory;
  urgency?: UrgencyLevel;
  status?: ReportStatus;
  isHidden?: boolean;
  createdAt: Date;
  completedAt?: Date | null;
}): FullCleaningReport {
  const reporterId = overrides.reporterId ?? "member-1";
  const zoneId = overrides.zoneId ?? "zone-a";
  return {
    id: overrides.id,
    reporterId,
    zoneId,
    floor: "2nd Floor",
    spotDetail: "Near stairs",
    category: overrides.category ?? "GENERAL_WASTE",
    urgency: overrides.urgency ?? "NORMAL",
    title: `Report ${overrides.id}`,
    description: "Needs cleaning",
    beforePhotos: [],
    status: overrides.status ?? "OPEN",
    isHidden: overrides.isHidden ?? false,
    assignedStaffId: null,
    acceptedAt: null,
    afterPhotos: [],
    completionNote: null,
    completedAt: overrides.completedAt ?? null,
    reopenReason: null,
    likeCount: 0,
    commentCount: 0,
    createdAt: overrides.createdAt,
    updatedAt: overrides.createdAt,
    zone: {
      id: zoneId,
      code: "Z-A",
      nameEn: "Academic Building A",
      nameBn: "ভবন ক",
      type: "ACADEMIC",
      isActive: true,
      sortOrder: 1,
      createdAt: overrides.createdAt,
      updatedAt: overrides.createdAt,
    },
    reporter: {
      id: reporterId,
      fullName: "Test Member",
      phone: "01700000000",
      departmentOrHall: "CSE",
      ratingAvg: 4.5,
      ratingCount: 2,
    },
    assignedStaff: null,
    ratings: [],
  };
}

function createInMemoryRepository(
  seedReports: FullCleaningReport[],
  fixedNow: Date,
): {
  reports: FullCleaningReport[];
  repository: MemberReportsRepository;
  spies: {
    findMemberReports: ReturnType<typeof vi.fn>;
    countCampusOpen: ReturnType<typeof vi.fn>;
    countCampusCleanedToday: ReturnType<typeof vi.fn>;
    groupMemberStatusCounts: ReturnType<typeof vi.fn>;
  };
} {
  const reports = [...seedReports];

  const findMemberReports = vi.fn<MemberReportsRepository["findMemberReports"]>(
    async ({ reporterId, category, zoneId, cursor, take }) => {
      const filtered = reports
        .filter((r) => r.reporterId === reporterId)
        .filter((r) => (category ? r.category === category : true))
        .filter((r) => (zoneId ? r.zoneId === zoneId : true))
        .filter((r) => {
          if (!cursor) return true;
          const rTime = r.createdAt.getTime();
          const cTime = cursor.createdAt.getTime();
          return rTime < cTime || (rTime === cTime && r.id < cursor.id);
        })
        .sort((a, b) => {
          const timeDiff = b.createdAt.getTime() - a.createdAt.getTime();
          if (timeDiff !== 0) return timeDiff;
          return b.id < a.id ? -1 : b.id > a.id ? 1 : 0;
        });

      return filtered.slice(0, take);
    },
  );

  const countCampusOpen = vi.fn<MemberReportsRepository["countCampusOpen"]>(
    async () =>
      reports.filter(
        (r) =>
          !r.isHidden &&
          (r.status === "OPEN" ||
            r.status === "IN_PROGRESS" ||
            r.status === "REOPENED"),
      ).length,
  );

  const countCampusCleanedToday = vi.fn<
    MemberReportsRepository["countCampusCleanedToday"]
  >(async (startOfToday) => {
    const startMs = startOfToday.getTime();
    return reports.filter(
      (r) =>
        !r.isHidden &&
        r.status === "COMPLETED" &&
        r.completedAt !== null &&
        r.completedAt.getTime() >= startMs &&
        r.completedAt.getTime() <= fixedNow.getTime(),
    ).length;
  });

  const groupMemberStatusCounts = vi.fn<
    MemberReportsRepository["groupMemberStatusCounts"]
  >(async (reporterId) => {
    const counts = new Map<ReportStatus, number>();
    for (const r of reports) {
      if (r.reporterId !== reporterId) continue;
      counts.set(r.status, (counts.get(r.status) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([status, count]) => ({
      status,
      count,
    }));
  });

  return {
    reports,
    repository: {
      findMemberReports,
      countCampusOpen,
      countCampusCleanedToday,
      groupMemberStatusCounts,
    },
    spies: {
      findMemberReports,
      countCampusOpen,
      countCampusCleanedToday,
      groupMemberStatusCounts,
    },
  };
}

describe("member-reports service", () => {
  const fixedNow = new Date("2026-12-08T12:00:00.000Z");

  it("paginates 25 member reports across pages with exact total stats independent of page size", async () => {
    const baseMs = new Date("2026-12-08T10:00:00.000Z").getTime();
    const memberReports: FullCleaningReport[] = Array.from(
      { length: 25 },
      (_, idx) => {
        const status: ReportStatus =
          idx < 10
            ? "OPEN"
            : idx < 15
              ? "IN_PROGRESS"
              : idx < 18
                ? "REOPENED"
                : "COMPLETED";
        return makeReport({
          id: `rep-${String(25 - idx).padStart(2, "0")}`,
          reporterId: "member-1",
          status,
          createdAt: new Date(baseMs - idx * 60_000),
          completedAt: status === "COMPLETED" ? fixedNow : null,
        });
      },
    );

    // Another user's reports must never leak into member-1's feed or my* counts.
    const otherUserReport = makeReport({
      id: "other-99",
      reporterId: "member-2",
      status: "OPEN",
      createdAt: new Date(baseMs + 60_000),
    });

    const { repository, spies } = createInMemoryRepository(
      [...memberReports, otherUserReport],
      fixedNow,
    );

    const page1 = await getMemberReportsPage(
      { userId: "member-1", limit: 10 },
      { repository, now: () => new Date(fixedNow) },
    );

    expect(spies.findMemberReports).toHaveBeenCalledWith(
      expect.objectContaining({ reporterId: "member-1", take: 11 }),
    );
    expect(page1.reports).toHaveLength(10);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextCursor).not.toBeNull();
    expect(page1.stats).toEqual({
      campusOpenCount: 19, // 18 from member-1 + 1 from member-2
      campusCleanedTodayCount: 7,
      myOpenCount: 18, // 10 OPEN + 5 IN_PROGRESS + 3 REOPENED
      myCleanedCount: 7, // 7 COMPLETED
    });

    const page2 = await getMemberReportsPage(
      { userId: "member-1", limit: 10, cursor: page1.nextCursor },
      { repository, now: () => new Date(fixedNow) },
    );
    expect(page2.reports).toHaveLength(10);
    expect(page2.hasMore).toBe(true);
    expect(page2.nextCursor).not.toBeNull();

    const page3 = await getMemberReportsPage(
      { userId: "member-1", limit: 10, cursor: page2.nextCursor },
      { repository, now: () => new Date(fixedNow) },
    );
    expect(page3.reports).toHaveLength(5);
    expect(page3.hasMore).toBe(false);
    expect(page3.nextCursor).toBeNull();

    const seenIds = [...page1.reports, ...page2.reports, ...page3.reports].map(
      (r) => r.id,
    );
    expect(new Set(seenIds).size).toBe(25);
    expect(seenIds).not.toContain("other-99");

    console.info(
      `[Member Reports Walk] page1=${page1.reports.length} page2=${page2.reports.length} page3=${page3.reports.length} total=${seenIds.length} myOpen=${page1.stats?.myOpenCount} myCleaned=${page1.stats?.myCleanedCount}`,
    );
  });

  it("handles same-timestamp tie-breaking by id desc without duplicates or skips", async () => {
    const sharedTimestamp = new Date("2026-12-08T09:00:00.000Z");
    const { repository } = createInMemoryRepository(
      [
        makeReport({ id: "rep-a", createdAt: sharedTimestamp }),
        makeReport({ id: "rep-b", createdAt: sharedTimestamp }),
        makeReport({ id: "rep-c", createdAt: sharedTimestamp }),
        makeReport({ id: "rep-d", createdAt: sharedTimestamp }),
      ],
      fixedNow,
    );

    const p1 = await getMemberReportsPage(
      { userId: "member-1", limit: 2 },
      { repository, now: () => new Date(fixedNow) },
    );
    expect(p1.reports.map((r) => r.id)).toEqual(["rep-d", "rep-c"]);
    expect(p1.hasMore).toBe(true);

    const p2 = await getMemberReportsPage(
      { userId: "member-1", limit: 2, cursor: p1.nextCursor },
      { repository, now: () => new Date(fixedNow) },
    );
    expect(p2.reports.map((r) => r.id)).toEqual(["rep-b", "rep-a"]);
    expect(p2.hasMore).toBe(false);
    expect(p2.nextCursor).toBeNull();
  });

  it("continues cleanly when the anchor report from page 1 is deleted mid-scroll", async () => {
    const baseMs = new Date("2026-12-08T09:00:00.000Z").getTime();
    const { reports, repository } = createInMemoryRepository(
      [
        makeReport({ id: "rep-4", createdAt: new Date(baseMs) }),
        makeReport({ id: "rep-3", createdAt: new Date(baseMs - 10_000) }),
        makeReport({ id: "rep-2", createdAt: new Date(baseMs - 20_000) }),
        makeReport({ id: "rep-1", createdAt: new Date(baseMs - 30_000) }),
      ],
      fixedNow,
    );

    const page1 = await getMemberReportsPage(
      { userId: "member-1", limit: 2 },
      { repository, now: () => new Date(fixedNow) },
    );
    expect(page1.reports.map((r) => r.id)).toEqual(["rep-4", "rep-3"]);

    // Delete the page-1 anchor ("rep-3") before fetching page 2.
    const anchorIndex = reports.findIndex((r) => r.id === "rep-3");
    reports.splice(anchorIndex, 1);

    const page2 = await getMemberReportsPage(
      { userId: "member-1", limit: 2, cursor: page1.nextCursor },
      { repository, now: () => new Date(fixedNow) },
    );
    expect(page2.reports.map((r) => r.id)).toEqual(["rep-2", "rep-1"]);
    expect(page2.hasMore).toBe(false);
  });

  it("clamps limit safely for 0, negative, oversized, and non-numeric values", () => {
    expect(clampMemberReportsLimit(0)).toBe(1);
    expect(clampMemberReportsLimit(-5)).toBe(1);
    expect(clampMemberReportsLimit(9999)).toBe(50);
    expect(clampMemberReportsLimit("abc")).toBe(20);
    expect(clampMemberReportsLimit("")).toBe(20);
    expect(clampMemberReportsLimit(null)).toBe(20);
    expect(clampMemberReportsLimit("12.9")).toBe(12);
  });

  it("keeps member stats exact even when category/zone filters narrow the feed", async () => {
    const baseMs = new Date("2026-12-08T08:00:00.000Z").getTime();
    const { repository } = createInMemoryRepository(
      [
        makeReport({
          id: "rep-1",
          category: "PLASTIC_BOTTLES",
          status: "OPEN",
          createdAt: new Date(baseMs),
        }),
        makeReport({
          id: "rep-2",
          category: "FOOD_WASTE",
          status: "COMPLETED",
          createdAt: new Date(baseMs - 10_000),
          completedAt: fixedNow,
        }),
        makeReport({
          id: "rep-3",
          category: "FOOD_WASTE",
          status: "CANCELLED",
          createdAt: new Date(baseMs - 20_000),
        }),
      ],
      fixedNow,
    );

    const filtered = await getMemberReportsPage(
      { userId: "member-1", limit: 1, category: "PLASTIC_BOTTLES" },
      { repository, now: () => new Date(fixedNow) },
    );

    expect(filtered.reports.map((r) => r.id)).toEqual(["rep-1"]);
    expect(filtered.stats).toEqual({
      campusOpenCount: 1,
      campusCleanedTodayCount: 1,
      myOpenCount: 1,
      myCleanedCount: 1,
    });
  });

  it("skips stats queries when includeStats=false", async () => {
    const { repository, spies } = createInMemoryRepository(
      [
        makeReport({
          id: "rep-1",
          createdAt: new Date("2026-12-08T08:00:00.000Z"),
        }),
      ],
      fixedNow,
    );

    const result = await getMemberReportsPage(
      { userId: "member-1", includeStats: false },
      { repository, now: () => new Date(fixedNow) },
    );

    expect(result.reports).toHaveLength(1);
    expect(result.stats).toBeNull();
    expect(spies.countCampusOpen).not.toHaveBeenCalled();
    expect(spies.countCampusCleanedToday).not.toHaveBeenCalled();
    expect(spies.groupMemberStatusCounts).not.toHaveBeenCalled();
  });

  it("rejects malformed, non-base64url, invalid-date, and oversized cursors with InvalidCursorError", () => {
    const valid = encodeMemberReportCursor({
      createdAt: new Date("2026-12-08T10:00:00.000Z"),
      id: "rep-1",
    });
    expect(decodeMemberReportCursor(valid)).toEqual({
      createdAt: new Date("2026-12-08T10:00:00.000Z"),
      id: "rep-1",
    });

    const badJsonCursor = Buffer.from("{}", "utf8").toString("base64url");
    const badDateCursor = Buffer.from(
      JSON.stringify({ createdAt: "not-a-date", id: "rep-1" }),
      "utf8",
    ).toString("base64url");
    const oversizedCursor = "a".repeat(257);

    for (const bad of [
      "not-valid-base64!",
      badJsonCursor,
      badDateCursor,
      oversizedCursor,
      "",
    ]) {
      expect(() => decodeMemberReportCursor(bad)).toThrowError(
        InvalidCursorError,
      );
    }
  });

  it("maps InvalidCursorError to HTTP 400 INVALID_CURSOR in GET /api/reports", async () => {
    vi.doMock("@/lib/server-auth", () => ({
      authenticateRequest: vi.fn(async () => ({
        user: {
          id: "member-1",
          role: "MEMBER",
          ratingAvg: 0,
          ratingCount: 0,
        },
        rawUser: { isSuspended: false, staffProfile: null },
      })),
    }));

    const { GET } = await import("@/app/api/reports/route");
    const req = new NextRequest(
      "http://localhost/api/reports?cursor=not-valid-base64!",
    );
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toEqual({
      success: false,
      error: {
        code: "INVALID_CURSOR",
        message: "Invalid pagination cursor.",
      },
    });
  });
});
