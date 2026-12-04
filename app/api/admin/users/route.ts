import { Prisma, UserRole } from "@prisma/client";
import { NextRequest } from "next/server";
import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { authenticateRequest } from "@/lib/server-auth";

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const { searchParams } = new URL(request.url);
    const roleParam = searchParams.get("role")?.trim().toUpperCase();
    const statusParam = searchParams.get("status")?.trim().toUpperCase();
    const query = searchParams.get("q")?.trim() ?? "";
    const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") ?? "20") || 20));

    const where: Prisma.UserWhereInput = {};

    if (
      roleParam === "MEMBER" ||
      roleParam === "STAFF" ||
      roleParam === "ADMIN"
    ) {
      where.role = roleParam as UserRole;
    }

    if (statusParam === "SUSPENDED") {
      where.isSuspended = true;
    } else if (statusParam === "MUTED") {
      where.commentBannedUntil = { gt: new Date() };
    } else if (statusParam === "ACTIVE") {
      where.isSuspended = false;
    }

    if (query) {
      where.OR = [
        { fullName: { contains: query, mode: "insensitive" } },
        { phone: { contains: query, mode: "insensitive" } },
        { email: { contains: query, mode: "insensitive" } },
        { departmentOrHall: { contains: query, mode: "insensitive" } },
        { studentOrStaffId: { contains: query, mode: "insensitive" } },
        {
          staffProfile: {
            employeeCode: { contains: query, mode: "insensitive" },
          },
        },
      ];
    }

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          fullName: true,
          phone: true,
          email: true,
          departmentOrHall: true,
          studentOrStaffId: true,
          role: true,
          ratingAvg: true,
          ratingCount: true,
          isSuspended: true,
          commentBannedUntil: true,
          createdAt: true,
          staffProfile: {
            select: {
              id: true,
              employeeCode: true,
              shift: true,
              assignedZoneIds: true,
              verificationStatus: true,
            },
          },
          _count: {
            select: {
              reportedIssues: true,
              assignedCleanups: true,
              postComments: true,
              postLikes: true,
            },
          },
        },
      }),
    ]);

    return successResponse({
      users: users.map((u) => ({
        ...u,
        commentBannedUntil: u.commentBannedUntil
          ? u.commentBannedUntil.toISOString()
          : null,
        createdAt: u.createdAt.toISOString(),
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Failed to fetch admin users:", getErrorMessage(error));
    return errorResponse("USERS_FETCH_FAILED", "Unable to load users.", 500);
  }
}
