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

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const zones = await prisma.campusZone.findMany({
      orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
      include: {
        _count: { select: { reports: true } },
      },
    });

    return successResponse({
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
    });
  } catch (error) {
    console.error("Failed to fetch admin zones:", getErrorMessage(error));
    return errorResponse("ZONES_FETCH_FAILED", "Unable to load campus zones.", 500);
  }
}

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = adminCampusZoneSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    const zone = await prisma.$transaction(async (tx) => {
      const created = await tx.campusZone.create({
        data: parsed.data,
      });

      await tx.adminAuditLog.create({
        data: {
          adminId: auth.user.id,
          action: "ADMIN_CREATE_ZONE",
          targetType: "CAMPUS_ZONE",
          targetId: created.id,
          meta: { code: created.code, nameEn: created.nameEn },
        },
      });

      return created;
    });

    invalidateCampusZonesCache();

    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "zones" },
    });

    return successResponse(
      {
        zone: {
          ...zone,
          reportCount: 0,
          createdAt: zone.createdAt.toISOString(),
          updatedAt: zone.updatedAt.toISOString(),
        },
      },
      201,
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return errorResponse(
        "DUPLICATE_ZONE_CODE",
        "A campus zone with this code already exists.",
        409,
        { code: ["Zone code already exists"] },
      );
    }
    console.error("Failed to create campus zone:", getErrorMessage(error));
    return errorResponse("ZONE_CREATE_FAILED", "Unable to create campus zone.", 500);
  }
}
