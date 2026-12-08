import type { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import {
  type AdminOverviewRepository,
  createPrismaAdminOverviewRepository,
  getAdminOverviewData,
  getStartOfToday,
  type PrismaOverviewClient,
  toSafeInt,
} from "@/lib/admin-overview";

describe("admin-overview service", () => {
  it("normalizes BigInt, null, undefined, string, and NaN values via toSafeInt", () => {
    expect(toSafeInt(BigInt(42))).toBe(42);
    expect(toSafeInt(BigInt(0))).toBe(0);
    expect(toSafeInt(null)).toBe(0);
    expect(toSafeInt(undefined)).toBe(0);
    expect(toSafeInt("17")).toBe(17);
    expect(toSafeInt("29.6")).toBe(30);
    expect(toSafeInt(Number.NaN)).toBe(0);
    expect(toSafeInt(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("aggregates OPEN + REOPENED rollup, avgCleanupMinutes, zero-report zones, BigInt/null safety, and <= 6 queries", async () => {
    const fixedNow = new Date(2026, 11, 8, 15, 30, 45, 500);
    const expectedStartOfToday = getStartOfToday(fixedNow);

    let queryCount = 0;
    const capturedStartOfToday: Date[] = [];
    const capturedNow: Date[] = [];

    const mockRepo: AdminOverviewRepository = {
      async findStaffProfiles() {
        queryCount += 1;
        return [
          {
            id: "sp-1",
            userId: "u-staff-1",
            employeeCode: "EMP-01",
            shift: "MORNING",
            assignedZoneIds: ["z-ac1"],
            verificationStatus: "APPROVED",
            approvedAt: new Date("2026-12-01T08:00:00.000Z"),
            createdAt: new Date("2026-12-01T07:00:00.000Z"),
            user: {
              id: "u-staff-1",
              fullName: "Karim Rahman",
              phone: "01700000001",
              email: "karim@example.com",
              departmentOrHall: "Facilities",
              studentOrStaffId: "S-101",
              ratingAvg: 4.8,
              ratingCount: 12,
              isSuspended: false,
              createdAt: new Date("2026-12-01T07:00:00.000Z"),
            },
          },
          {
            id: "sp-2",
            userId: "u-staff-2",
            employeeCode: null,
            shift: "FULL_DAY",
            assignedZoneIds: [],
            verificationStatus: "PENDING",
            approvedAt: null,
            createdAt: new Date("2026-12-02T07:00:00.000Z"),
            user: {
              id: "u-staff-2",
              fullName: "Nadia Islam",
              phone: "01700000002",
              email: "nadia@example.com",
              departmentOrHall: "Facilities",
              studentOrStaffId: null,
              ratingAvg: 0,
              ratingCount: 0,
              isSuspended: false,
              createdAt: new Date("2026-12-02T07:00:00.000Z"),
            },
          },
        ];
      },

      async findZonesWithStats() {
        queryCount += 1;
        return [
          {
            id: "z-ac1",
            code: "AC-1",
            nameEn: "Academic Building 1",
            nameBn: "একাডেমিক ভবন ১",
            type: "ACADEMIC",
            isActive: true,
            sortOrder: 1,
            createdAt: new Date("2026-11-01T00:00:00.000Z"),
            updatedAt: new Date("2026-11-01T00:00:00.000Z"),
            reportCount: BigInt(6),
            openCount: BigInt(3), // 2 OPEN + 1 REOPENED
            inProgressCount: BigInt(1),
            completedCount: BigInt(2),
            avgCleanupMinutes: BigInt(30), // (15 + 45) / 2
          },
          {
            id: "z-lib",
            code: "LIB-1",
            nameEn: "Central Library",
            nameBn: "কেন্দ্রীয় গ্রন্থাগার",
            type: "COMMON",
            isActive: true,
            sortOrder: 2,
            createdAt: new Date("2026-11-01T00:00:00.000Z"),
            updatedAt: new Date("2026-11-01T00:00:00.000Z"),
            reportCount: BigInt(0),
            openCount: BigInt(0),
            inProgressCount: BigInt(0),
            completedCount: BigInt(0),
            avgCleanupMinutes: null, // AVG() on 0 completed rows
          },
        ];
      },

      async findPasswordResets() {
        queryCount += 1;
        return [
          {
            id: "pr-1",
            identifier: "01700000009",
            status: "PENDING",
            createdAt: new Date("2026-12-08T05:00:00.000Z"),
          },
        ];
      },

      async findRecentCleanups() {
        queryCount += 1;
        return [
          {
            id: "rep-skew",
            title: "Instant / clock-skewed cleanup",
            category: "FOOD_WASTE",
            urgency: "NORMAL",
            floor: "2nd Floor",
            beforePhotos: [],
            afterPhotos: [],
            createdAt: new Date("2026-12-08T09:10:00.000Z"),
            updatedAt: new Date("2026-12-08T09:05:00.000Z"),
            completedAt: new Date("2026-12-08T09:05:00.000Z"), // earlier than createdAt
            zone: {
              id: "z-ac1",
              code: "AC-1",
              nameEn: "Academic Building 1",
              nameBn: "একাডেমিক ভবন ১",
            },
            reporter: {
              id: "u-mem-1",
              fullName: "Arafat Hossain",
              departmentOrHall: "CSE",
            },
            assignedStaff: {
              id: "u-staff-1",
              fullName: "Karim Rahman",
              staffProfile: { employeeCode: "EMP-01" },
            },
          },
        ];
      },

      async aggregateReportStats(startOfToday) {
        queryCount += 1;
        capturedStartOfToday.push(startOfToday);
        return {
          totalReports: BigInt(6),
          openReports: BigInt(3),
          inProgressReports: BigInt(1),
          reopenedReports: BigInt(1),
          completedReports: BigInt(2),
          completedToday: BigInt(2),
          cancelledReports: BigInt(0),
          hiddenReports: BigInt(1),
          avgCleanupMinutes: BigInt(30),
        };
      },

      async aggregateCommunityAndUserStats(nowDate) {
        queryCount += 1;
        capturedNow.push(nowDate);
        return {
          totalUsers: BigInt(25),
          memberCount: BigInt(22),
          staffCount: BigInt(2),
          suspendedUsers: BigInt(1),
          mutedUsers: BigInt(2),
          totalComments: BigInt(40),
          hiddenComments: BigInt(3),
          totalPostLikes: BigInt(85),
          totalCommentLikes: BigInt(19),
          openContentReports: BigInt(4),
        };
      },
    };

    const result = await getAdminOverviewData({
      repo: mockRepo,
      now: () => fixedNow,
    });

    expect(queryCount).toBeLessThanOrEqual(6);
    expect(capturedStartOfToday[0]?.getTime()).toBe(expectedStartOfToday.getTime());
    expect(expectedStartOfToday.getHours()).toBe(0);
    expect(expectedStartOfToday.getMinutes()).toBe(0);
    expect(expectedStartOfToday.getSeconds()).toBe(0);
    expect(expectedStartOfToday.getMilliseconds()).toBe(0);
    expect(capturedNow[0]?.getTime()).toBe(fixedNow.getTime());

    // Zone AC-1 + zero-report zone LIB-1
    expect(result.zones).toHaveLength(2);
    expect(result.zones[0]?.reportCount).toBe(6);
    expect(result.zones[1]?.reportCount).toBe(0);

    expect(result.zoneBreakdown).toEqual([
      {
        zoneId: "z-ac1",
        code: "AC-1",
        nameEn: "Academic Building 1",
        nameBn: "একাডেমিক ভবন ১",
        type: "ACADEMIC",
        openCount: 3,
        inProgressCount: 1,
        completedCount: 2,
        avgCleanupMinutes: 30,
      },
      {
        zoneId: "z-lib",
        code: "LIB-1",
        nameEn: "Central Library",
        nameBn: "কেন্দ্রীয় গ্রন্থাগার",
        type: "COMMON",
        openCount: 0,
        inProgressCount: 0,
        completedCount: 0,
        avgCleanupMinutes: 0,
      },
    ]);

    // Clock-skew clamping on recentCleanups
    expect(result.recentCleanups[0]?.cleanupMinutes).toBe(1);

    // Stats & BigInt safety
    expect(result.stats).toEqual({
      totalReports: 6,
      openReports: 3,
      inProgressReports: 1,
      reopenedReports: 1,
      completedReports: 2,
      completedToday: 2,
      cancelledReports: 0,
      hiddenReports: 1,
      avgCleanupMinutes: 30,
      totalZones: 2,
      activeZones: 2,
      totalUsers: 25,
      memberCount: 22,
      staffCount: 2,
      activeStaff: 1,
      pendingStaff: 1,
      suspendedUsers: 1,
      mutedUsers: 2,
      pendingResets: 1,
      openContentReports: 4,
      totalComments: 40,
      hiddenComments: 3,
      totalPostLikes: 85,
      totalCommentLikes: 19,
    });

    const serialized = JSON.stringify(result);
    expect(typeof serialized).toBe("string");
    expect(serialized.length).toBeGreaterThan(0);

    console.log(
      `[Admin Overview Summary] queries=${queryCount}/6, jsonBytes=${serialized.length}, openReports=${result.stats.openReports}, avgCleanupMinutes=${result.stats.avgCleanupMinutes}`,
    );
  });

  it("handles an empty database with all numeric stats as 0 and empty arrays", async () => {
    let queryCount = 0;

    const emptyRepo: AdminOverviewRepository = {
      async findStaffProfiles() {
        queryCount += 1;
        return [];
      },
      async findZonesWithStats() {
        queryCount += 1;
        return [];
      },
      async findPasswordResets() {
        queryCount += 1;
        return [];
      },
      async findRecentCleanups() {
        queryCount += 1;
        return [];
      },
      async aggregateReportStats() {
        queryCount += 1;
        return null;
      },
      async aggregateCommunityAndUserStats() {
        queryCount += 1;
        return null;
      },
    };

    const result = await getAdminOverviewData({
      repo: emptyRepo,
      now: () => new Date("2026-12-08T10:00:00.000Z"),
    });

    expect(queryCount).toBeLessThanOrEqual(6);
    expect(result.staff).toEqual([]);
    expect(result.zones).toEqual([]);
    expect(result.passwordResets).toEqual([]);
    expect(result.zoneBreakdown).toEqual([]);
    expect(result.recentCleanups).toEqual([]);

    for (const [key, value] of Object.entries(result.stats)) {
      expect(typeof value, `stats.${key} must be a number`).toBe("number");
      expect(Number.isFinite(value), `stats.${key} must be finite`).toBe(true);
      expect(value, `stats.${key} must be 0`).toBe(0);
    }

    expect(() => JSON.stringify(result)).not.toThrow();
  });

  it("builds parameterized Prisma.sql FILTER queries and executes <= 6 DB calls in the Prisma repository", async () => {
    const rawQueries: Prisma.Sql[] = [];
    const fixedNow = new Date(2026, 11, 8, 14, 0, 0, 0);

    const fakePrisma: PrismaOverviewClient = {
      staffProfile: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      passwordResetRequest: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      cleaningReport: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      $queryRaw: vi.fn(async (query: Prisma.Sql) => {
        rawQueries.push(query);
        return [];
      }) as PrismaOverviewClient["$queryRaw"],
    };

    const repo = createPrismaAdminOverviewRepository(fakePrisma);
    await getAdminOverviewData({ repo, now: () => fixedNow });

    const totalCalls =
      (fakePrisma.staffProfile.findMany as ReturnType<typeof vi.fn>).mock.calls.length +
      (fakePrisma.passwordResetRequest.findMany as ReturnType<typeof vi.fn>).mock.calls.length +
      (fakePrisma.cleaningReport.findMany as ReturnType<typeof vi.fn>).mock.calls.length +
      (fakePrisma.$queryRaw as ReturnType<typeof vi.fn>).mock.calls.length;

    expect(totalCalls).toBe(6);
    expect(rawQueries).toHaveLength(3);

    for (const q of rawQueries) {
      expect(typeof q.sql).toBe("string");
      expect(Array.isArray(q.strings)).toBe(true);
      expect(Array.isArray(q.values)).toBe(true);
    }

    const zoneSql = rawQueries[0]!.sql;
    expect(zoneSql).toContain("FILTER (WHERE r.status IN ('OPEN', 'REOPENED'))::int");
    expect(zoneSql).toContain("GREATEST(");
    expect(zoneSql).toContain('ORDER BY z."sortOrder" ASC, z.code ASC');

    const reportSql = rawQueries[1]!.sql;
    expect(reportSql).toContain("COUNT(*) FILTER (WHERE status IN ('OPEN', 'REOPENED'))::int");
    expect(reportSql).toContain("GREATEST(");
    expect(rawQueries[1]!.values[0]).toEqual(getStartOfToday(fixedNow));

    const communitySql = rawQueries[2]!.sql;
    expect(communitySql).toContain('"PostComment"');
    expect(communitySql).toContain('"PostLike"');
    expect(communitySql).toContain('"CommentLike"');
    expect(communitySql).toContain('"ContentReport"');
    expect(rawQueries[2]!.values[0]).toEqual(fixedNow);
  });
});
