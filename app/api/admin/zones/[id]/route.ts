import { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { invalidateCampusZonesCache } from "@/lib/public-cache";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { authenticateRequest } from "@/lib/server-auth";
import { adminCampusZoneSchema } from "@/lib/validations/campus";

const patchZoneSchema = adminCampusZoneSchema.partial();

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

  const parsed = patchZoneSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { id } = await context.params;
  try {
    const existing = await prisma.campusZone.findUnique({ where: { id } });
    if (!existing) {
      return errorResponse("NOT_FOUND", "Campus zone not found.", 404);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.campusZone.update({
        where: { id },
        data: parsed.data,
        include: { _count: { select: { reports: true } } },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId: auth.user.id,
          action: "ADMIN_UPDATE_ZONE",
          targetType: "CAMPUS_ZONE",
          targetId: id,
          meta: { code: next.code, changes: parsed.data },
        },
      });

      return next;
    });

    invalidateCampusZonesCache();

    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "zones" },
    });

    return successResponse({
      zone: {
        id: updated.id,
        code: updated.code,
        nameEn: updated.nameEn,
        nameBn: updated.nameBn,
        type: updated.type,
        isActive: updated.isActive,
        sortOrder: updated.sortOrder,
        reportCount: updated._count.reports,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return errorResponse(
        "DUPLICATE_ZONE_CODE",
        "A campus zone with this code already exists.",
        409,
        { code: ["Zone code already exists"] },
      );
    }
    console.error("Failed to update campus zone:", getErrorMessage(error));
    return errorResponse("ZONE_UPDATE_FAILED", "Unable to update campus zone.", 500);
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
    const existing = await prisma.campusZone.findUnique({
      where: { id },
      include: { _count: { select: { reports: true } } },
    });

    if (!existing) {
      return errorResponse("NOT_FOUND", "Campus zone not found.", 404);
    }

    if (existing._count.reports > 0) {
      return errorResponse(
        "ZONE_IN_USE",
        "Cannot delete a zone that has existing reports. Deactivate it instead.",
        409,
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.campusZone.delete({ where: { id } });
      await tx.adminAuditLog.create({
        data: {
          adminId: auth.user.id,
          action: "ADMIN_DELETE_ZONE",
          targetType: "CAMPUS_ZONE",
          targetId: id,
          meta: { code: existing.code, nameEn: existing.nameEn },
        },
      });
    });

    invalidateCampusZonesCache();

    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "zones" },
    });

    return successResponse({ deleted: true, id });
  } catch (error) {
    console.error("Failed to delete campus zone:", getErrorMessage(error));
    return errorResponse("ZONE_DELETE_FAILED", "Unable to delete campus zone.", 500);
  }
}
