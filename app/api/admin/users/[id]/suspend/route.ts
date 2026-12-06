import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  toCommunityErrorResponse,
  updateUserModerationStatus,
} from "@/lib/community-service";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { authenticateRequest } from "@/lib/server-auth";
import { adminSuspendUserSchema } from "@/lib/validations/community";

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

  const parsed = adminSuspendUserSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { id } = await context.params;
  try {
    const user = await updateUserModerationStatus({
      adminId: auth.user.id,
      userId: id,
      isSuspended: parsed.data.isSuspended,
      commentBanHours: parsed.data.commentBanHours,
      reason: parsed.data.reason,
    });
    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "users" },
    });
    return successResponse({ user });
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to update user moderation:", getErrorMessage(error));
    return errorResponse(
      "USER_MODERATION_FAILED",
      "Unable to update user status.",
      500,
    );
  }
}
