import { NextRequest } from "next/server";
import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { authenticateRequest } from "@/lib/server-auth";

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      staffProfiles,
      zones,
      passwordResets,
      reportCountsByStatus,
      userCountsByRole,
      completedTodayCount,
      completedReportsForAvg,
      recentCleanups,
      reportsByZoneAndStatus,
      openContentReportsCount,
      hiddenReportsCount,
      suspendedUsersCount,
      mutedUsersCount,
      totalCommentsCount,
      hiddenCommentsCount,
      totalPostLikesCount,
      totalCommentLikesCount,
    ] = await Promise.all([
      prisma.staffProfile.findMany({
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              email: true,
              departmentOrHall: true,
              studentOrStaffId: true,
              ratingAvg: true,
              ratingCount: true,
              isSuspended: true,
              createdAt: true,
            },
          },
        },
        orderBy: [{ verificationStatus: "asc" }, { createdAt: "desc" }],
      }),
      prisma.campusZone.findMany({
        orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
        include: {
          _count: {
            select: { reports: true },
          },
        },
      }),
      prisma.passwordResetRequest.findMany({
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 50,
      }),
      prisma.cleaningReport.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.user.groupBy({
        by: ["role"],
        _count: { _all: true },
      }),
      prisma.cleaningReport.count({
        where: {
          status: "COMPLETED",
          completedAt: { gte: startOfToday },
        },
      }),
      prisma.cleaningReport.findMany({
        where: {
          status: "COMPLETED",
          completedAt: { not: null },
        },
        select: {
          zoneId: true,
          createdAt: true,
          completedAt: true,
        },
        orderBy: { completedAt: "desc" },
        take: 250,
      }),
      prisma.cleaningReport.findMany({
        where: { status: "COMPLETED" },
        take: 10,
        orderBy: { completedAt: "desc" },
        include: {
          zone: {
            select: { id: true, code: true, nameEn: true, nameBn: true },
          },
          reporter: {
            select: { id: true, fullName: true, departmentOrHall: true },
          },
          assignedStaff: {
            select: {
              id: true,
              fullName: true,
              staffProfile: { select: { employeeCode: true } },
            },
          },
        },
      }),
      prisma.cleaningReport.groupBy({
        by: ["zoneId", "status"],
        _count: { _all: true },
      }),
      prisma.contentReport.count({
        where: { status: "OPEN" },
      }),
      prisma.cleaningReport.count({
        where: { isHidden: true },
      }),
      prisma.user.count({
        where: { isSuspended: true },
      }),
      prisma.user.count({
        where: { commentBannedUntil: { gt: new Date() } },
      }),
      prisma.postComment.count(),
      prisma.postComment.count({
        where: { status: { not: "VISIBLE" } },
      }),
      prisma.postLike.count(),
      prisma.commentLike.count(),
    ]);

    const statusCounts = Object.fromEntries(
      reportCountsByStatus.map((item) => [item.status, item._count._all]),
    );
    const roleCounts = Object.fromEntries(
      userCountsByRole.map((item) => [item.role, item._count._all]),
    );

    const totalReports = reportCountsByStatus.reduce(
      (acc, item) => acc + item._count._all,
      0,
    );
    const totalUsers = userCountsByRole.reduce(
      (acc, item) => acc + item._count._all,
      0,
    );

    let totalDurationMinutes = 0;
    let durationSampleCount = 0;
    const zoneDurationMap = new Map<string, { sum: number; count: number }>();
    for (const row of completedReportsForAvg) {
      if (!row.completedAt) continue;
      const mins = Math.max(
        1,
        Math.round((row.completedAt.getTime() - row.createdAt.getTime()) / 60_000),
      );
      totalDurationMinutes += mins;
      durationSampleCount += 1;
      const existing = zoneDurationMap.get(row.zoneId) ?? { sum: 0, count: 0 };
      existing.sum += mins;
      existing.count += 1;
      zoneDurationMap.set(row.zoneId, existing);
    }

    const avgCleanupMinutes =
      durationSampleCount > 0
        ? Math.round(totalDurationMinutes / durationSampleCount)
        : 0;

    const zoneStatsMap = new Map<
      string,
      {
        zoneId: string;
        code: string;
        nameEn: string;
        nameBn: string;
        type: string;
        openCount: number;
        inProgressCount: number;
        completedCount: number;
        avgCleanupMinutes: number;
      }
    >();

    for (const z of zones) {
      const dur = zoneDurationMap.get(z.id);
      zoneStatsMap.set(z.id, {
        zoneId: z.id,
        code: z.code,
        nameEn: z.nameEn,
        nameBn: z.nameBn,
        type: z.type,
        openCount: 0,
        inProgressCount: 0,
        completedCount: 0,
        avgCleanupMinutes: dur && dur.count > 0 ? Math.round(dur.sum / dur.count) : 0,
      });
    }

    for (const row of reportsByZoneAndStatus) {
      const entry = zoneStatsMap.get(row.zoneId);
      if (!entry) continue;
      if (row.status === "OPEN" || row.status === "REOPENED") {
        entry.openCount += row._count._all;
      } else if (row.status === "IN_PROGRESS") {
        entry.inProgressCount += row._count._all;
      } else if (row.status === "COMPLETED") {
        entry.completedCount += row._count._all;
      }
    }

    return successResponse({
      staff: staffProfiles.map((s) => ({
        id: s.id,
        userId: s.userId,
        employeeCode: s.employeeCode,
        shift: s.shift,
        assignedZoneIds: s.assignedZoneIds,
        verificationStatus: s.verificationStatus,
        approvedAt: s.approvedAt?.toISOString() ?? null,
        createdAt: s.createdAt.toISOString(),
        user: {
          ...s.user,
          createdAt: s.user.createdAt.toISOString(),
        },
      })),
      zones: zones.map((z) => ({
        id: z.id,
        code: z.code,
        nameEn: z.nameEn,
        nameBn: z.nameBn,
        type: z.type,
        isActive: z.isActive,
        sortOrder: z.sortOrder,
        reportCount: z._count.reports,
        createdAt: z.createdAt.toISOString(),
        updatedAt: z.updatedAt.toISOString(),
      })),
      passwordResets: passwordResets.map((req) => ({
        id: req.id,
        identifier: req.identifier,
        status: req.status,
        createdAt: req.createdAt.toISOString(),
      })),
      stats: {
        totalReports,
        openReports: (statusCounts.OPEN ?? 0) + (statusCounts.REOPENED ?? 0),
        inProgressReports: statusCounts.IN_PROGRESS ?? 0,
        reopenedReports: statusCounts.REOPENED ?? 0,
        completedReports: statusCounts.COMPLETED ?? 0,
        completedToday: completedTodayCount,
        cancelledReports: statusCounts.CANCELLED ?? 0,
        hiddenReports: hiddenReportsCount,
        avgCleanupMinutes,
        totalZones: zones.length,
        activeZones: zones.filter((z) => z.isActive).length,
        totalUsers,
        memberCount: roleCounts.MEMBER ?? 0,
        staffCount: roleCounts.STAFF ?? 0,
        activeStaff: staffProfiles.filter(
          (s) => s.verificationStatus === "APPROVED" && !s.user.isSuspended,
        ).length,
        pendingStaff: staffProfiles.filter(
          (s) => s.verificationStatus === "PENDING",
        ).length,
        suspendedUsers: suspendedUsersCount,
        mutedUsers: mutedUsersCount,
        pendingResets: passwordResets.filter((r) => r.status === "PENDING")
          .length,
        openContentReports: openContentReportsCount,
        totalComments: totalCommentsCount,
        hiddenComments: hiddenCommentsCount,
        totalPostLikes: totalPostLikesCount,
        totalCommentLikes: totalCommentLikesCount,
      },
      zoneBreakdown: Array.from(zoneStatsMap.values()),
      recentCleanups: recentCleanups.map((r) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        urgency: r.urgency,
        zoneCode: r.zone.code,
        zoneNameEn: r.zone.nameEn,
        zoneNameBn: r.zone.nameBn,
        floor: r.floor,
        reporterName: r.reporter.fullName,
        staffName: r.assignedStaff?.fullName ?? "Unassigned",
        beforePhotos: r.beforePhotos,
        afterPhotos: r.afterPhotos,
        completedAt: (r.completedAt ?? r.updatedAt).toISOString(),
        cleanupMinutes: r.completedAt
          ? Math.max(
              1,
              Math.round((r.completedAt.getTime() - r.createdAt.getTime()) / 60_000),
            )
          : null,
      })),
    });
  } catch (error) {
    console.error("Failed to fetch admin overview:", getErrorMessage(error));
    return errorResponse("ADMIN_FETCH_FAILED", "Unable to load admin data.", 500);
  }
}
