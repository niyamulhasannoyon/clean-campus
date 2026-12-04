import { Prisma } from "@prisma/client";
import { hash } from "bcryptjs";
import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { assertAuthConfigured, AUTH_COOKIE, createAuthToken } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  rateLimitErrorResponse,
} from "@/lib/rate-limit";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { toPublicUser } from "@/lib/user";
import { registerSchema } from "@/lib/validations/auth";

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request);
  const ipLimit = await checkRateLimit({
    key: `auth:register:ip:${clientIp}`,
    limit: 8,
    windowMs: 15 * 60 * 1000,
  });
  if (!ipLimit.allowed) {
    return rateLimitErrorResponse(
      ipLimit,
      "Too many registration attempts from this network. Please try again shortly.",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  try {
    assertAuthConfigured();
  } catch {
    return errorResponse(
      "AUTH_NOT_CONFIGURED",
      "Authentication is not configured.",
      503,
    );
  }

  try {
    const input = parsed.data;
    const passwordHash = await hash(input.password, 12);

    let validZoneIds: string[] = [];
    if (input.role === "STAFF" && input.assignedZoneIds.length > 0) {
      const existingZones = await prisma.campusZone.findMany({
        where: { id: { in: input.assignedZoneIds }, isActive: true },
        select: { id: true },
      });
      validZoneIds = existingZones.map((z) => z.id);
    }

    const user = await prisma.user.create({
      data: {
        fullName: input.fullName,
        phone: input.phone,
        email: input.email.toLowerCase(),
        departmentOrHall: input.departmentOrHall,
        studentOrStaffId: input.studentOrStaffId || null,
        passwordHash,
        role: input.role,
        ...(input.role === "STAFF"
          ? {
              staffProfile: {
                create: {
                  employeeCode: input.employeeCode || null,
                  shift: input.shift,
                  assignedZoneIds: validZoneIds,
                  verificationStatus: "PENDING",
                },
              },
            }
          : {}),
      },
      include: { staffProfile: true },
    });

    if (input.role === "STAFF") {
      publishRealtimeEvent({
        type: "admin:updated",
        payload: { scope: "staff" },
      });
    }

    const publicUser = toPublicUser(user);
    const { token, duration } = await createAuthToken(publicUser, true);
    const response = successResponse({ user: publicUser, token }, 201);
    response.cookies.set(AUTH_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: duration,
    });
    return response;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const target = error.meta?.target;
      const duplicateField = Array.isArray(target)
        ? target.includes("email")
          ? "email"
          : target.includes("phone")
            ? "phone"
            : undefined
        : undefined;
      if (duplicateField === "email" || duplicateField === "phone") {
        return errorResponse(
          "ACCOUNT_ALREADY_EXISTS",
          `An account with this ${duplicateField} already exists.`,
          409,
          { [duplicateField]: [`This ${duplicateField} is already registered`] },
        );
      }
    }
    console.error("Registration failed:", getErrorMessage(error));
    if (error instanceof Error && error.message.startsWith("JWT_SECRET")) {
      return errorResponse(
        "AUTH_NOT_CONFIGURED",
        "Authentication is not configured.",
        503,
      );
    }
    return errorResponse(
      "REGISTRATION_FAILED",
      "Unable to create your account right now.",
      500,
    );
  }
}
