import { IssueCategory, Prisma, ReportStatus, UrgencyLevel } from "@prisma/client";
import { NextRequest } from "next/server";
import { z } from "zod";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { createNotificationRecord } from "@/lib/community-service";
import { prisma } from "@/lib/db";
import { sendPushToUser } from "@/lib/push-notifications";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { authenticateRequest } from "@/lib/server-auth";
import { normalizeWhitespace } from "@/lib/validations/auth";

const patchAdminReportSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "REOPENED", "CANCELLED"]).optional(),
  isHidden: z.boolean().optional(),
  assignedStaffId: z.string().trim().min(1).nullable().optional(),
  urgency: z.enum(["LOW", "NORMAL", "URGENT"]).optional(),
  category: z
    .enum([
      "GENERAL_WASTE",
      "PLASTIC_BOTTLES",
      "FOOD_WASTE",
      "OVERFLOWING_BIN",
      "WASHROOM_HYGIENE",
      "LIQUID_SPILL",
      "OTHER",
    ])
    .optional(),
  title: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().min(3).max(120))
    .optional(),
  description: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().min(3).max(1500))
    .optional(),
});

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const report = await prisma.cleaningReport.findUnique({
      where: { id },
      include: {
        zone: true,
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
        comments: {
          orderBy: { createdAt: "desc" },
          include: {
            author: {
              select: {
                id: true,
                fullName: true,
                phone: true,
                role: true,
                isSuspended: true,
              },
            },
          },
        },
        likes: {
          orderBy: { createdAt: "desc" },
          include: {
            user: {
              select: { id: true, fullName: true, phone: true, role: true },
            },
          },
        },
        saves: {
          orderBy: { createdAt: "desc" },
          include: {
            user: {
              select: { id: true, fullName: true, phone: true, role: true },
            },
          },
        },
      },
    });

    if (!report) {
      return errorResponse("NOT_FOUND", "Cleaning report not found.", 404);
    }

    return successResponse({
      report: {
        id: report.id,
        title: report.title,
        description: report.description,
        category: report.category,
        urgency: report.urgency,
        floor: report.floor,
        spotDetail: report.spotDetail,
        status: report.status,
        isHidden: report.isHidden,
        likeCount: report.likeCount,
        commentCount: report.commentCount,
        beforePhotos: report.beforePhotos,
        afterPhotos: report.afterPhotos,
        completionNote: report.completionNote,
        reopenReason: report.reopenReason,
        acceptedAt: report.acceptedAt?.toISOString() ?? null,
        completedAt: report.completedAt?.toISOString() ?? null,
        createdAt: report.createdAt.toISOString(),
        zone: report.zone,
        reporter: report.reporter,
        assignedStaff: report.assignedStaff,
        comments: report.comments.map((c) => ({
          id: c.id,
          parentId: c.parentId,
          body: c.body,
          status: c.status,
          likeCount: c.likeCount,
          editedAt: c.editedAt?.toISOString() ?? null,
          createdAt: c.createdAt.toISOString(),
          author: c.author,
        })),
        likes: report.likes.map((l) => ({
          id: l.id,
          createdAt: l.createdAt.toISOString(),
          user: l.user,
        })),
        saves: report.saves.map((s) => ({
          id: s.id,
          createdAt: s.createdAt.toISOString(),
          user: s.user,
        })),
      },
    });
  } catch (error) {
    console.error("Failed to fetch cleaning report detail:", getErrorMessage(error));
    return errorResponse("REPORT_FETCH_FAILED", "Unable to load report details.", 500);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = patchAdminReportSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { id } = await context.params;
  try {
    const existing = await prisma.cleaningReport.findUnique({
      where: { id },
      include: {
        zone: { select: { code: true } },
      },
    });
    if (!existing) {
      return errorResponse("NOT_FOUND", "Cleaning report not found.", 404);
    }

    const nextAssignedStaffId = parsed.data.assignedStaffId;
    if (nextAssignedStaffId) {
      const staff = await prisma.user.findUnique({
        where: { id: nextAssignedStaffId },
        include: { staffProfile: true },
      });
      if (
        !staff ||
        staff.role !== "STAFF" ||
        staff.isSuspended ||
        staff.staffProfile?.verificationStatus !== "APPROVED"
      ) {
        return errorResponse(
          "INVALID_STAFF",
          "Selected user is not an active approved cleaning staff member.",
          400,
        );
      }
    }

    const effectiveStatus: ReportStatus | undefined =
      parsed.data.status !== undefined
        ? (parsed.data.status as ReportStatus)
        : nextAssignedStaffId &&
            (existing.status === "OPEN" || existing.status === "REOPENED")
          ? "IN_PROGRESS"
          : nextAssignedStaffId === null && existing.status === "IN_PROGRESS"
            ? "OPEN"
            : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.cleaningReport.update({
        where: { id },
        data: {
          ...(effectiveStatus !== undefined ? { status: effectiveStatus } : {}),
          ...(parsed.data.isHidden !== undefined
            ? { isHidden: parsed.data.isHidden }
            : {}),
          ...(nextAssignedStaffId !== undefined
            ? {
                assignedStaffId: nextAssignedStaffId,
                acceptedAt: nextAssignedStaffId ? new Date() : null,
              }
            : {}),
          ...(parsed.data.urgency !== undefined
            ? { urgency: parsed.data.urgency as UrgencyLevel }
            : {}),
          ...(parsed.data.category !== undefined
            ? { category: parsed.data.category as IssueCategory }
            : {}),
          ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
          ...(parsed.data.description !== undefined
            ? { description: parsed.data.description }
            : {}),
        },
        include: {
          zone: {
            select: { id: true, code: true, nameEn: true, nameBn: true, type: true },
          },
          assignedStaff: {
            select: { id: true, fullName: true, phone: true },
          },
        },
      });

      if (nextAssignedStaffId && nextAssignedStaffId !== existing.assignedStaffId) {
        await createNotificationRecord(tx, {
          userId: nextAssignedStaffId,
          type: "URGENT_ZONE_REPORT",
          postId: id,
          actorId: auth.user.id,
        });
      }

      const action =
        parsed.data.isHidden === true
          ? "ADMIN_HIDE_REPORT"
          : parsed.data.isHidden === false
            ? "ADMIN_UNHIDE_REPORT"
            : nextAssignedStaffId !== undefined
              ? "ADMIN_ASSIGN_STAFF"
              : "ADMIN_UPDATE_REPORT";

      await tx.adminAuditLog.create({
        data: {
          adminId: auth.user.id,
          action,
          targetType: "CLEANING_REPORT",
          targetId: id,
          meta: {
            changes: parsed.data,
            previousStatus: existing.status,
            previousAssignedStaffId: existing.assignedStaffId,
          },
        },
      });
      return next;
    });

    if (nextAssignedStaffId && nextAssignedStaffId !== existing.assignedStaffId) {
      publishRealtimeEvent({
        type: "notifications:new",
        payload: { userId: nextAssignedStaffId },
      });
      void sendPushToUser({
        userId: nextAssignedStaffId,
        title: "Assigned Cleanup Task",
        body: `Admin assigned you to ${updated.zone.code} (${existing.floor}): ${updated.title}`,
        url: "/dashboard/staff",
        data: { type: "URGENT_ZONE_REPORT", postId: id },
      });
    }

    publishRealtimeEvent({
      type: "community:post_updated",
      payload: { postId: id, status: updated.status },
    });
    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "reports" },
    });

    return successResponse({ report: updated });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return errorResponse("NOT_FOUND", "Cleaning report not found.", 404);
    }
    console.error("Failed to update report:", getErrorMessage(error));
    return errorResponse("REPORT_UPDATE_FAILED", "Unable to update report.", 500);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const existing = await prisma.cleaningReport.findUnique({
      where: { id },
      select: { id: true, title: true, reporterId: true, status: true },
    });
    if (!existing) {
      return errorResponse("NOT_FOUND", "Cleaning report not found.", 404);
    }

    await prisma.$transaction(async (tx) => {
      await tx.cleaningReport.delete({ where: { id } });
      await tx.adminAuditLog.create({
        data: {
          adminId: auth.user.id,
          action: "ADMIN_DELETE_REPORT",
          targetType: "CLEANING_REPORT",
          targetId: id,
          meta: {
            title: existing.title,
            reporterId: existing.reporterId,
            status: existing.status,
          },
        },
      });
    });

    publishRealtimeEvent({
      type: "community:post_deleted",
      payload: { postId: id },
    });
    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "reports" },
    });

    return successResponse({ deleted: true, id });
  } catch (error) {
    console.error("Failed to delete report:", getErrorMessage(error));
    return errorResponse("REPORT_DELETE_FAILED", "Unable to delete report.", 500);
  }
}
