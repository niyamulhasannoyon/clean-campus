import { NextRequest } from "next/server";
import { z } from "zod";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { authenticateRequest } from "@/lib/server-auth";

const patchResetSchema = z.object({
  status: z.enum(["PENDING", "HANDLED"]),
});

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

  const parsed = patchResetSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { id } = await context.params;
  try {
    const updated = await prisma.passwordResetRequest.update({
      where: { id },
      data: { status: parsed.data.status },
    });

    return successResponse({
      resetRequest: {
        id: updated.id,
        identifier: updated.identifier,
        status: updated.status,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("Failed to update reset request:", getErrorMessage(error));
    return errorResponse(
      "RESET_UPDATE_FAILED",
      "Unable to update password reset request.",
      500,
    );
  }
}
