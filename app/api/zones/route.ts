import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { ensureDefaultCampusZones } from "@/lib/default-zones";

const ZONE_SELECT = {
  id: true,
  code: true,
  nameEn: true,
  nameBn: true,
  type: true,
  isActive: true,
  sortOrder: true,
} as const;

export async function GET() {
  try {
    let zones = await prisma.campusZone.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
      select: ZONE_SELECT,
    });

    if (zones.length === 0) {
      const seeded = await ensureDefaultCampusZones();
      if (seeded) {
        zones = await prisma.campusZone.findMany({
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
          select: ZONE_SELECT,
        });
      }
    }

    return successResponse({ zones });
  } catch (error) {
    console.error("Failed to fetch campus zones:", getErrorMessage(error));
    return errorResponse("ZONES_FETCH_FAILED", "Unable to load campus zones.", 500);
  }
}
