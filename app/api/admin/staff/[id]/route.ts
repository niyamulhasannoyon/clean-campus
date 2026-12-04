import { NextRequest } from "next/server";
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
import { adminUpdateStaffSchema } from "@/lib/validations/campus";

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

  const parsed = adminUpdateStaffSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { id } = await context.params;
  try {
    const existing = await prisma.staffProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, fullName: true },
        },
      },
    });

    if (!existing) {
      return errorResponse("NOT_FOUND", "Cleaning staff profile not found.", 404);
    }

    let validZoneIds: string[] | undefined;
    if (parsed.data.assignedZoneIds !== undefined) {
      if (parsed.data.assignedZoneIds.length === 0) {
        validZoneIds = [];
      } else {
        const zones = await prisma.campusZone.findMany({
          where: { id: { in: parsed.data.assignedZoneIds } },
          select: { id: true },
        });
        validZoneIds = zones.map((z) => z.id);
      }
    }

    const becomingApproved =
      parsed.data.verificationStatus === "APPROVED" &&
      existing.verificationStatus !== "APPROVED";

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.staffProfile.update({
        where: { id },
        data: {
          ...(parsed.data.verificationStatus !== undefined
            ? {
                verificationStatus: parsed.data.verificationStatus,
                approvedAt:
                  parsed.data.verificationStatus === "APPROVED"
                    ? new Date()
                    : null,
              }
            : {}),
          ...(validZoneIds !== undefined
            ? { assignedZoneIds: validZoneIds }
            : {}),
          ...(parsed.data.shift !== undefined ? { shift: parsed.data.shift } : {}),
          ...(parsed.data.employeeCode !== undefined
            ? { employeeCode: parsed.data.employeeCode }
            : {}),
        },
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
      });

      if (becomingApproved) {
        await createNotificationRecord(tx, {
          userId: existing.userId,
          type: "STAFF_APPROVED",
          actorId: auth.user.id,
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminId: auth.user.id,
          action: becomingApproved
            ? "ADMIN_APPROVE_STAFF"
            : "ADMIN_UPDATE_STAFF",
          targetType: "STAFF_PROFILE",
          targetId: id,
          meta: {
            userId: existing.userId,
            changes: parsed.data,
          },
        },
      });

      return next;
    });

    if (becomingApproved) {
      publishRealtimeEvent({
        type: "notifications:new",
        payload: { userId: existing.userId },
      });
      void sendPushToUser({
        userId: existing.userId,
        title: "Staff Account Approved",
        body: "Your Clean Campus staff account is now approved. You can accept cleanup tasks in your assigned zones.",
        url: "/dashboard/staff",
        data: { type: "STAFF_APPROVED" },
      });
    }

    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "staff" },
    });

    return successResponse({
      staff: {
        id: updated.id,
        userId: updated.userId,
        employeeCode: updated.employeeCode,
        shift: updated.shift,
        assignedZoneIds: updated.assignedZoneIds,
        verificationStatus: updated.verificationStatus,
        approvedAt: updated.approvedAt?.toISOString() ?? null,
        createdAt: updated.createdAt.toISOString(),
        user: {
          ...updated.user,
          createdAt: updated.user.createdAt.toISOString(),
        },
      },
    });
  } catch (error) {
    console.error("Failed to update staff profile:", getErrorMessage(error));
    return errorResponse("STAFF_UPDATE_FAILED", "Unable to update staff profile.", 500);
  }
}
