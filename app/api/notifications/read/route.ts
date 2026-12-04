import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { markUserNotificationsRead } from "@/lib/community-service";
import { authenticateRequest } from "@/lib/server-auth";
import { markNotificationsReadSchema } from "@/lib/validations/community";

export async function PATCH(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  let body: unknown = {};
  const text = await request.text();
  if (text.trim()) {
    try {
      body = JSON.parse(text);
    } catch {
      return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
    }
  }

  const parsed = markNotificationsReadSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    const result = await markUserNotificationsRead({
      userId: auth.user.id,
      ids: parsed.data.ids,
    });
    return successResponse(result);
  } catch (error) {
    console.error("Failed to mark notifications read:", getErrorMessage(error));
    return errorResponse(
      "NOTIFICATIONS_READ_FAILED",
      "Unable to mark notifications as read.",
      500,
    );
  }
}
