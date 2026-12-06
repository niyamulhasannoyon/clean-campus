import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { authenticateRequest } from "@/lib/server-auth";
import { toPublicUser } from "@/lib/user";
import { profileUpdateSchema } from "@/lib/validations/auth";

export async function PATCH(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  if (auth.rawUser.isSuspended) {
    return errorResponse(
      "ACCOUNT_SUSPENDED",
      "Your account is currently suspended in read-only mode.",
      403,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    const { fullName, avatarUrl, departmentOrHall, studentOrStaffId, shift } =
      parsed.data;

    const updated = await prisma.user.update({
      where: { id: auth.user.id },
      data: {
        ...(fullName !== undefined ? { fullName } : {}),
        ...(avatarUrl !== undefined ? { avatarUrl: avatarUrl || null } : {}),
        ...(departmentOrHall !== undefined ? { departmentOrHall } : {}),
        ...(studentOrStaffId !== undefined
          ? { studentOrStaffId: studentOrStaffId || null }
          : {}),
        ...(shift !== undefined && auth.user.role === "STAFF" && auth.rawUser.staffProfile
          ? {
              staffProfile: {
                update: { shift },
              },
            }
          : {}),
      },
      include: { staffProfile: true },
    });

    return successResponse({ user: toPublicUser(updated) });
  } catch (error) {
    console.error("Profile update failed:", getErrorMessage(error));
    return errorResponse("PROFILE_UPDATE_FAILED", "Unable to update profile.", 500);
  }
}
