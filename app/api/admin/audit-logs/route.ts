import { Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { authenticateRequest } from "@/lib/server-auth";

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const { searchParams } = new URL(request.url);
    const targetType = searchParams.get("targetType")?.trim().toUpperCase();
    const query = searchParams.get("q")?.trim() ?? "";
    const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") ?? "25") || 25));

    const where: Prisma.AdminAuditLogWhereInput = {};
    if (targetType && targetType !== "ALL") {
      where.targetType = targetType;
    }
    if (query) {
      where.OR = [
        { action: { contains: query, mode: "insensitive" } },
        { targetId: { contains: query, mode: "insensitive" } },
        { admin: { fullName: { contains: query, mode: "insensitive" } } },
        { admin: { email: { contains: query, mode: "insensitive" } } },
      ];
    }

    const [total, logs] = await Promise.all([
      prisma.adminAuditLog.count({ where }),
      prisma.adminAuditLog.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          admin: {
            select: { id: true, fullName: true, email: true },
          },
        },
      }),
    ]);

    return successResponse({
      logs: logs.map((l) => ({
        id: l.id,
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId,
        meta: (l.meta as Record<string, unknown> | null) ?? null,
        createdAt: l.createdAt.toISOString(),
        admin: l.admin,
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Failed to fetch audit logs:", getErrorMessage(error));
    return errorResponse("AUDIT_FETCH_FAILED", "Unable to load audit logs.", 500);
  }
}
