import type { IssueCategory, Prisma, UrgencyLevel } from "@prisma/client";
import { NextRequest } from "next/server";
import { createApiHandler } from "@/lib/api-guard";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
} from "@/lib/api-response";
import { notifyZoneStaffForNewReport } from "@/lib/cleaning-service";
import { prisma } from "@/lib/db";
import { getMemberReportsPage, InvalidCursorError } from "@/lib/member-reports";
import { fullReportInclude, serializeCleaningReport } from "@/lib/post-serializer";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import {
  REPORT_WRITE_BODY_LIMITS,
  REPORT_WRITE_RATE_LIMITS,
} from "@/lib/report-write-policies";
import { authenticateRequest } from "@/lib/server-auth";
import {
  createCleaningReportSchema,
  issueCategorySchema,
  urgencyLevelSchema,
} from "@/lib/validations/campus";

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  try {
    const { user, rawUser } = auth;
    const url = new URL(request.url);
    const categoryParam = url.searchParams.get("category");
    const zoneIdParam = url.searchParams.get("zoneId")?.trim() || undefined;
    const urgencyParam = url.searchParams.get("urgency")?.trim().toUpperCase();
    const myZonesOnly = url.searchParams.get("myZonesOnly") !== "false";
    const searchParam = url.searchParams.get("q")?.trim() ?? "";
    const cursorParam = url.searchParams.get("cursor")?.trim() || null;
    const rawLimit = Number(url.searchParams.get("limit") ?? "20");
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(50, Math.floor(rawLimit)))
      : 20;

    const parsedCategory = categoryParam
      ? issueCategorySchema.safeParse(categoryParam)
      : null;
    const categoryFilter: IssueCategory | undefined = parsedCategory?.success
      ? parsedCategory.data
      : undefined;

    const parsedUrgency = urgencyParam
      ? urgencyLevelSchema.safeParse(urgencyParam)
      : null;
    const urgencyFilter: UrgencyLevel | undefined = parsedUrgency?.success
      ? parsedUrgency.data
      : undefined;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    if (user.role === "MEMBER") {
      const includeStats = url.searchParams.get("includeStats") !== "false";
      const memberPage = await getMemberReportsPage({
        userId: user.id,
        role: user.role,
        limit: url.searchParams.get("limit"),
        cursor: cursorParam,
        category: categoryFilter,
        zoneId: zoneIdParam,
        includeStats,
      });

      return successResponse(memberPage);
    }

    if (user.role === "STAFF") {
      const assignedZoneIds = rawUser.staffProfile?.assignedZoneIds ?? [];
      const applyAssignedFilter =
        myZonesOnly && assignedZoneIds.length > 0 && !zoneIdParam;

      const searchFilter: Prisma.CleaningReportWhereInput = searchParam
        ? {
            OR: [
              { title: { contains: searchParam, mode: "insensitive" } },
              { description: { contains: searchParam, mode: "insensitive" } },
              { spotDetail: { contains: searchParam, mode: "insensitive" } },
              { floor: { contains: searchParam, mode: "insensitive" } },
              { zone: { code: { contains: searchParam, mode: "insensitive" } } },
              { zone: { nameEn: { contains: searchParam, mode: "insensitive" } } },
            ],
          }
        : {};

      const startOfWeek = new Date();
      startOfWeek.setDate(startOfWeek.getDate() - 7);

      const [queueRows, myTasks, completedTasks, cleanedToday, cleanedThisWeek, totalCleaned] =
        await Promise.all([
          prisma.cleaningReport.findMany({
            where: {
              AND: [
                { status: { in: ["OPEN", "REOPENED"] }, isHidden: false },
                ...(categoryFilter ? [{ category: categoryFilter }] : []),
                ...(urgencyFilter ? [{ urgency: urgencyFilter }] : []),
                ...(zoneIdParam ? [{ zoneId: zoneIdParam }] : []),
                ...(applyAssignedFilter
                  ? [{ zoneId: { in: assignedZoneIds } }]
                  : []),
                searchFilter,
              ],
            },
            include: fullReportInclude,
            orderBy: [
              { urgency: "desc" },
              { likeCount: "desc" },
              { createdAt: "desc" },
              { id: "desc" },
            ],
            take: limit + 1,
            ...(cursorParam ? { cursor: { id: cursorParam }, skip: 1 } : {}),
          }),
          cursorParam
            ? Promise.resolve([])
            : prisma.cleaningReport.findMany({
                where: {
                  assignedStaffId: user.id,
                  status: "IN_PROGRESS",
                },
                include: fullReportInclude,
                orderBy: [{ urgency: "desc" }, { updatedAt: "desc" }],
              }),
          cursorParam
            ? Promise.resolve([])
            : prisma.cleaningReport.findMany({
                where: {
                  assignedStaffId: user.id,
                  status: "COMPLETED",
                },
                include: fullReportInclude,
                orderBy: { completedAt: "desc" },
                take: 30,
              }),
          prisma.cleaningReport.count({
            where: {
              assignedStaffId: user.id,
              status: "COMPLETED",
              completedAt: { gte: startOfToday },
            },
          }),
          prisma.cleaningReport.count({
            where: {
              assignedStaffId: user.id,
              status: "COMPLETED",
              completedAt: { gte: startOfWeek },
            },
          }),
          prisma.cleaningReport.count({
            where: {
              assignedStaffId: user.id,
              status: "COMPLETED",
            },
          }),
        ]);

      const hasMore = queueRows.length > limit;
      const pageRows = hasMore ? queueRows.slice(0, limit) : queueRows;
      const nextCursor = hasMore
        ? (pageRows[pageRows.length - 1]?.id ?? null)
        : null;

      return successResponse({
        queueReports: pageRows.map((r) =>
          serializeCleaningReport(r, { userId: user.id, role: user.role }),
        ),
        myTasks: myTasks.map((r) =>
          serializeCleaningReport(r, { userId: user.id, role: user.role }),
        ),
        completedTasks: completedTasks.map((r) =>
          serializeCleaningReport(r, { userId: user.id, role: user.role }),
        ),
        nextCursor,
        stats: {
          cleanedToday,
          cleanedThisWeek,
          totalCleaned,
          ratingAvg: user.ratingAvg,
          ratingCount: user.ratingCount,
        },
      });
    }

    // ADMIN
    const allReports = await prisma.cleaningReport.findMany({
      include: fullReportInclude,
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return successResponse({
      reports: allReports.map((r) =>
        serializeCleaningReport(r, { userId: user.id, role: user.role }),
      ),
    });
  } catch (error) {
    if (error instanceof InvalidCursorError) {
      return errorResponse(error.code, error.message, error.status);
    }
    console.error("Failed to fetch cleaning reports:", getErrorMessage(error));
    return errorResponse(
      "REPORTS_FETCH_FAILED",
      "Unable to load cleaning reports.",
      500,
    );
  }
}

const guardedPost = createApiHandler({
  roles: ["MEMBER", "ADMIN"],
  blockSuspended: true,
  rateLimit: REPORT_WRITE_RATE_LIMITS.create,
  bodySchema: createCleaningReportSchema,
  maxBodyBytes: REPORT_WRITE_BODY_LIMITS.create,
  handler: async ({ auth, body }) => {
    try {
      const zone = await prisma.campusZone.findUnique({
        where: { id: body.zoneId },
        select: { id: true, code: true, isActive: true },
      });

      if (!zone || !zone.isActive) {
        return errorResponse(
          "INVALID_ZONE",
          "Select an active campus zone or building.",
          400,
          { zoneId: ["Selected campus zone is unavailable"] },
        );
      }

      const created = await prisma.cleaningReport.create({
        data: {
          reporterId: auth.user.id,
          zoneId: body.zoneId,
          floor: body.floor,
          spotDetail: body.spotDetail,
          category: body.category,
          urgency: body.urgency,
          title: body.title,
          description: body.description,
          beforePhotos: body.beforePhotos,
          status: "OPEN",
        },
        include: fullReportInclude,
      });

      publishRealtimeEvent({
        type: "community:post_created",
        payload: {
          postId: created.id,
          zoneId: created.zoneId,
          category: created.category,
          urgency: created.urgency,
        },
      });
      publishRealtimeEvent({
        type: "admin:updated",
        payload: { scope: "reports" },
      });

      void notifyZoneStaffForNewReport({
        reportId: created.id,
        zoneId: created.zoneId,
        zoneCode: zone.code,
        floor: created.floor,
        title: created.title,
        urgency: created.urgency,
        reporterId: auth.user.id,
      });

      return successResponse(
        {
          report: serializeCleaningReport(created, {
            userId: auth.user.id,
            role: auth.user.role,
          }),
        },
        201,
      );
    } catch (error) {
      console.error("Failed to create cleaning report:", getErrorMessage(error));
      return errorResponse(
        "REPORT_CREATE_FAILED",
        "Unable to submit cleaning report.",
        500,
      );
    }
  },
});

export async function POST(request: NextRequest) {
  return guardedPost(request);
}
