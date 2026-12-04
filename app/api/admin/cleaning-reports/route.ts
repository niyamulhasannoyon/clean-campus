import { IssueCategory, Prisma, ReportStatus, UrgencyLevel } from "@prisma/client";
import { NextRequest } from "next/server";
import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { authenticateRequest } from "@/lib/server-auth";

const VALID_STATUSES: ReportStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "COMPLETED",
  "REOPENED",
  "CANCELLED",
];

const VALID_CATEGORIES: IssueCategory[] = [
  "GENERAL_WASTE",
  "PLASTIC_BOTTLES",
  "FOOD_WASTE",
  "OVERFLOWING_BIN",
  "WASHROOM_HYGIENE",
  "LIQUID_SPILL",
  "OTHER",
];

const VALID_URGENCIES: UrgencyLevel[] = ["LOW", "NORMAL", "URGENT"];

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status")?.trim().toUpperCase();
    const categoryParam = searchParams.get("category")?.trim().toUpperCase();
    const urgencyParam = searchParams.get("urgency")?.trim().toUpperCase();
    const zoneIdParam = searchParams.get("zoneId")?.trim() ?? "";
    const visibilityParam = searchParams.get("visibility")?.trim().toUpperCase();
    const query = searchParams.get("q")?.trim() ?? "";
    const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") ?? "20") || 20));

    const where: Prisma.CleaningReportWhereInput = {};

    if (statusParam && VALID_STATUSES.includes(statusParam as ReportStatus)) {
      where.status = statusParam as ReportStatus;
    }

    if (categoryParam && VALID_CATEGORIES.includes(categoryParam as IssueCategory)) {
      where.category = categoryParam as IssueCategory;
    }

    if (urgencyParam && VALID_URGENCIES.includes(urgencyParam as UrgencyLevel)) {
      where.urgency = urgencyParam as UrgencyLevel;
    }

    if (zoneIdParam) {
      where.zoneId = zoneIdParam;
    }

    if (visibilityParam === "HIDDEN") {
      where.isHidden = true;
    } else if (visibilityParam === "VISIBLE") {
      where.isHidden = false;
    }

    if (query) {
      where.OR = [
        { title: { contains: query, mode: "insensitive" } },
        { spotDetail: { contains: query, mode: "insensitive" } },
        { floor: { contains: query, mode: "insensitive" } },
        { zone: { code: { contains: query, mode: "insensitive" } } },
        { reporter: { fullName: { contains: query, mode: "insensitive" } } },
        { reporter: { phone: { contains: query, mode: "insensitive" } } },
      ];
    }

    const [total, reports] = await Promise.all([
      prisma.cleaningReport.count({ where }),
      prisma.cleaningReport.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ createdAt: "desc" }],
        include: {
          zone: {
            select: { id: true, code: true, nameEn: true, nameBn: true, type: true },
          },
          reporter: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              departmentOrHall: true,
            },
          },
          assignedStaff: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              staffProfile: { select: { employeeCode: true, shift: true } },
            },
          },
          _count: {
            select: { saves: true, ratings: true },
          },
        },
      }),
    ]);

    return successResponse({
      reports: reports.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        category: r.category,
        urgency: r.urgency,
        floor: r.floor,
        spotDetail: r.spotDetail,
        status: r.status,
        isHidden: r.isHidden,
        likeCount: r.likeCount,
        commentCount: r.commentCount,
        saveCount: r._count.saves,
        ratingCount: r._count.ratings,
        beforePhotos: r.beforePhotos,
        afterPhotos: r.afterPhotos,
        completionNote: r.completionNote,
        reopenReason: r.reopenReason,
        acceptedAt: r.acceptedAt?.toISOString() ?? null,
        completedAt: r.completedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
        zone: r.zone,
        reporter: r.reporter,
        assignedStaff: r.assignedStaff,
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Failed to fetch admin cleaning reports:", getErrorMessage(error));
    return errorResponse(
      "REPORTS_FETCH_FAILED",
      "Unable to load cleaning reports.",
      500,
    );
  }
}
