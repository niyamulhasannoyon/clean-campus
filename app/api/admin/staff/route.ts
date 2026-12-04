import { NextRequest } from "next/server";
import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { authenticateRequest } from "@/lib/server-auth";

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const statusParam = new URL(request.url).searchParams.get("status");
    const statusFilter =
      statusParam === "PENDING" ||
      statusParam === "APPROVED" ||
      statusParam === "SUSPENDED"
        ? statusParam
        : undefined;

    const staffProfiles = await prisma.staffProfile.findMany({
      where: statusFilter ? { verificationStatus: statusFilter } : undefined,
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
    });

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
    });
  } catch (error) {
    console.error("Failed to fetch cleaning staff:", getErrorMessage(error));
    return errorResponse(
      "STAFF_FETCH_FAILED",
      "Unable to load cleaning staff roster.",
      500,
    );
  }
}
