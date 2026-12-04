import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  handleAdminReportAction,
  toCommunityErrorResponse,
} from "@/lib/community-service";
import { authenticateRequest } from "@/lib/server-auth";
import { adminReportActionSchema } from "@/lib/validations/community";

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

  const parsed = adminReportActionSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { id } = await context.params;
  try {
    const report = await handleAdminReportAction({
      adminId: auth.user.id,
      reportId: id,
      action: parsed.data.action,
      note: parsed.data.note,
      commentBanHours: parsed.data.commentBanHours,
    });
    return successResponse({ report });
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to moderate report:", getErrorMessage(error));
    return errorResponse("REPORT_ACTION_FAILED", "Unable to process report.", 500);
  }
}
