import { NextResponse } from "next/server";
import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const zones = await prisma.campusZone.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
      select: {
        id: true,
        code: true,
        nameEn: true,
        nameBn: true,
        type: true,
        isActive: true,
        sortOrder: true,
      },
    });

    return successResponse({ zones });
  } catch (error) {
    console.error("Failed to fetch campus zones:", getErrorMessage(error));
    return NextResponse.json(
      errorResponse("ZONES_FETCH_FAILED", "Unable to load campus zones.", 500),
      { status: 500 },
    );
  }
}
