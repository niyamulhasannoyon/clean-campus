import { errorResponse } from "@/lib/api-response";
import { createNotificationRecord } from "@/lib/community-service";
import { prisma } from "@/lib/db";
import {
  fullReportInclude,
  serializeCleaningReport,
} from "@/lib/post-serializer";
import { sendPushToUser, sendPushToUsers } from "@/lib/push-notifications";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import type { CleaningReportItem } from "@/types/campus";

class CleaningServiceError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
  }
}

export function toCleaningErrorResponse(error: unknown) {
  if (error instanceof CleaningServiceError) {
    return errorResponse(error.code, error.message, error.status, error.fieldErrors);
  }
  return null;
}

export async function acceptCleaningReport(params: {
  reportId: string;
  staffId: string;
}): Promise<CleaningReportItem> {
  const { reportId, staffId } = params;

  const updated = await prisma.$transaction(async (tx) => {
    const staffUser = await tx.user.findUnique({
      where: { id: staffId },
      include: { staffProfile: true },
    });

    if (
      !staffUser ||
      staffUser.role !== "STAFF" ||
      staffUser.isSuspended ||
      staffUser.staffProfile?.verificationStatus !== "APPROVED"
    ) {
      throw new CleaningServiceError(
        "STAFF_NOT_APPROVED",
        "Your cleaning staff account must be approved by Campus Admin before accepting tasks.",
        403,
      );
    }

    const report = await tx.cleaningReport.findUnique({
      where: { id: reportId },
      select: { id: true, reporterId: true, status: true, isHidden: true },
    });

    if (!report || report.isHidden) {
      throw new CleaningServiceError("NOT_FOUND", "Cleaning report not found.", 404);
    }

    if (report.status !== "OPEN" && report.status !== "REOPENED") {
      throw new CleaningServiceError(
        "INVALID_STATUS",
        "This report was already accepted by another staff member or closed.",
        409,
      );
    }

    const claimed = await tx.cleaningReport.updateMany({
      where: {
        id: reportId,
        status: { in: ["OPEN", "REOPENED"] },
      },
      data: {
        status: "IN_PROGRESS",
        assignedStaffId: staffId,
        acceptedAt: new Date(),
      },
    });

    if (claimed.count !== 1) {
      throw new CleaningServiceError(
        "INVALID_STATUS",
        "This report was already accepted by another staff member.",
        409,
      );
    }

    await createNotificationRecord(tx, {
      userId: report.reporterId,
      type: "REPORT_ACCEPTED",
      postId: reportId,
      actorId: staffId,
    });

    return tx.cleaningReport.findUniqueOrThrow({
      where: { id: reportId },
      include: fullReportInclude,
    });
  });

  publishRealtimeEvent({
    type: "cleaning:report_accepted",
    payload: {
      postId: reportId,
      reporterId: updated.reporterId,
      staffId,
    },
  });
  publishRealtimeEvent({
    type: "community:post_updated",
    payload: { postId: reportId, status: updated.status },
  });
  publishRealtimeEvent({
    type: "notifications:new",
    payload: { userId: updated.reporterId },
  });
  publishRealtimeEvent({
    type: "admin:updated",
    payload: { scope: "overview" },
  });

  void sendPushToUser({
    userId: updated.reporterId,
    title: "Cleaner On the Way",
    body: `${updated.assignedStaff?.fullName ?? "Cleaning staff"} accepted your report at ${updated.zone.code} (${updated.floor}).`,
    url: `/dashboard/member/reports/${reportId}`,
    data: { type: "REPORT_ACCEPTED", postId: reportId },
  });

  return serializeCleaningReport(updated, {
    userId: staffId,
    role: "STAFF",
  });
}

export async function completeCleaningReport(params: {
  reportId: string;
  staffId: string;
  afterPhotos: string[];
  completionNote?: string;
}): Promise<CleaningReportItem> {
  const { reportId, staffId, afterPhotos, completionNote } = params;

  const updated = await prisma.$transaction(async (tx) => {
    const staffUser = await tx.user.findUnique({
      where: { id: staffId },
      select: {
        role: true,
        isSuspended: true,
        staffProfile: { select: { verificationStatus: true } },
      },
    });

    if (
      !staffUser ||
      staffUser.isSuspended ||
      staffUser.role !== "STAFF" ||
      staffUser.staffProfile?.verificationStatus !== "APPROVED"
    ) {
      throw new CleaningServiceError(
        "STAFF_NOT_APPROVED",
        "Your cleaning staff account must be active and approved to complete tasks.",
        403,
      );
    }

    const report = await tx.cleaningReport.findUnique({
      where: { id: reportId },
      select: {
        id: true,
        reporterId: true,
        assignedStaffId: true,
        status: true,
      },
    });

    if (!report) {
      throw new CleaningServiceError("NOT_FOUND", "Cleaning report not found.", 404);
    }

    if (report.assignedStaffId !== staffId) {
      throw new CleaningServiceError(
        "FORBIDDEN",
        "You are not assigned to this cleaning task.",
        403,
      );
    }

    if (report.status !== "IN_PROGRESS") {
      throw new CleaningServiceError(
        "INVALID_STATUS",
        "Only in-progress tasks can be marked as cleaned.",
        409,
      );
    }

    const claimed = await tx.cleaningReport.updateMany({
      where: {
        id: reportId,
        assignedStaffId: staffId,
        status: "IN_PROGRESS",
      },
      data: {
        status: "COMPLETED",
        afterPhotos,
        completionNote: completionNote || null,
        completedAt: new Date(),
      },
    });

    if (claimed.count !== 1) {
      throw new CleaningServiceError(
        "INVALID_STATUS",
        "Task status changed before completion.",
        409,
      );
    }

    await createNotificationRecord(tx, {
      userId: report.reporterId,
      type: "REPORT_COMPLETED",
      postId: reportId,
      actorId: staffId,
    });

    return tx.cleaningReport.findUniqueOrThrow({
      where: { id: reportId },
      include: fullReportInclude,
    });
  });

  publishRealtimeEvent({
    type: "cleaning:report_completed",
    payload: {
      postId: reportId,
      reporterId: updated.reporterId,
      staffId,
    },
  });
  publishRealtimeEvent({
    type: "community:post_updated",
    payload: { postId: reportId, status: "COMPLETED" },
  });
  publishRealtimeEvent({
    type: "notifications:new",
    payload: { userId: updated.reporterId },
  });
  publishRealtimeEvent({
    type: "admin:updated",
    payload: { scope: "overview" },
  });

  void sendPushToUser({
    userId: updated.reporterId,
    title: "Spot Cleaned!",
    body: `"${updated.title}" at ${updated.zone.code} (${updated.floor}) has been cleaned. Tap to view after-cleanup photo & rate.`,
    url: `/dashboard/member/reports/${reportId}`,
    data: { type: "REPORT_COMPLETED", postId: reportId },
  });

  return serializeCleaningReport(updated, {
    userId: staffId,
    role: "STAFF",
  });
}

export async function reopenCleaningReport(params: {
  reportId: string;
  reporterId: string;
  reason: string;
}): Promise<CleaningReportItem> {
  const { reportId, reporterId, reason } = params;

  const updated = await prisma.$transaction(async (tx) => {
    const report = await tx.cleaningReport.findUnique({
      where: { id: reportId },
      select: {
        id: true,
        reporterId: true,
        assignedStaffId: true,
        status: true,
        isHidden: true,
      },
    });

    if (!report || report.isHidden) {
      throw new CleaningServiceError("NOT_FOUND", "Cleaning report not found.", 404);
    }

    if (report.reporterId !== reporterId) {
      throw new CleaningServiceError(
        "FORBIDDEN",
        "Only the reporter can reopen this cleanup.",
        403,
      );
    }

    if (report.status !== "COMPLETED") {
      throw new CleaningServiceError(
        "INVALID_STATUS",
        "Only completed cleanups can be reopened.",
        409,
      );
    }

    const claimed = await tx.cleaningReport.updateMany({
      where: {
        id: reportId,
        reporterId,
        status: "COMPLETED",
      },
      data: {
        status: "REOPENED",
        reopenReason: reason,
        completedAt: null,
      },
    });

    if (claimed.count !== 1) {
      throw new CleaningServiceError(
        "INVALID_STATUS",
        "Report status changed before reopening.",
        409,
      );
    }

    if (report.assignedStaffId) {
      await createNotificationRecord(tx, {
        userId: report.assignedStaffId,
        type: "REPORT_REOPENED",
        postId: reportId,
        actorId: reporterId,
      });
    }

    return tx.cleaningReport.findUniqueOrThrow({
      where: { id: reportId },
      include: fullReportInclude,
    });
  });

  publishRealtimeEvent({
    type: "cleaning:report_reopened",
    payload: {
      postId: reportId,
      reporterId,
      staffId: updated.assignedStaffId,
    },
  });
  publishRealtimeEvent({
    type: "community:post_updated",
    payload: { postId: reportId, status: "REOPENED" },
  });
  if (updated.assignedStaffId) {
    publishRealtimeEvent({
      type: "notifications:new",
      payload: { userId: updated.assignedStaffId },
    });
    void sendPushToUser({
      userId: updated.assignedStaffId,
      title: "Cleanup Reopened",
      body: `"${updated.title}" at ${updated.zone.code} was reopened: ${reason}`,
      url: "/dashboard/staff",
      data: { type: "REPORT_REOPENED", postId: reportId },
    });
  }
  publishRealtimeEvent({
    type: "admin:updated",
    payload: { scope: "reports" },
  });

  return serializeCleaningReport(updated, {
    userId: reporterId,
    role: "MEMBER",
  });
}

export async function notifyZoneStaffForNewReport(params: {
  reportId: string;
  zoneId: string;
  zoneCode: string;
  floor: string;
  title: string;
  urgency: string;
  reporterId: string;
}): Promise<void> {
  try {
    const approvedStaff = await prisma.user.findMany({
      where: {
        role: "STAFF",
        isSuspended: false,
        staffProfile: {
          verificationStatus: "APPROVED",
        },
      },
      select: {
        id: true,
        staffProfile: {
          select: {
            assignedZoneIds: true,
          },
        },
      },
    });

    const targetStaffIds = approvedStaff
      .filter((s) => {
        const zones = s.staffProfile?.assignedZoneIds ?? [];
        return zones.length === 0 || zones.includes(params.zoneId);
      })
      .map((s) => s.id)
      .filter((id) => id !== params.reporterId);

    if (targetStaffIds.length === 0) return;

    if (params.urgency === "URGENT") {
      await prisma.notification.createMany({
        data: targetStaffIds.map((userId) => ({
          userId,
          type: "URGENT_ZONE_REPORT",
          postId: params.reportId,
          actorId: params.reporterId,
        })),
      });
      for (const userId of targetStaffIds) {
        publishRealtimeEvent({
          type: "notifications:new",
          payload: { userId },
        });
      }
    }

    const prefix = params.urgency === "URGENT" ? "URGENT Cleanup: " : "New Cleanup Report: ";
    await sendPushToUsers(targetStaffIds, {
      title: `${prefix}${params.zoneCode} · ${params.floor}`,
      body: params.title,
      url: "/dashboard/staff",
      data: {
        type: params.urgency === "URGENT" ? "URGENT_ZONE_REPORT" : "NEW_REPORT",
        postId: params.reportId,
        zoneId: params.zoneId,
      },
    });
  } catch (err) {
    console.warn(
      "[cleaning] Failed to notify zone staff:",
      err instanceof Error ? err.message : "Unknown error",
    );
  }
}
