import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  reopenCleaningReport,
  toCleaningErrorResponse,
} from "@/lib/cleaning-service";
import { authenticateRequest } from "@/lib/server-auth";
import { reopenCleaningReportSchema } from "@/lib/validations/campus";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request, ["MEMBER"]);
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

  const parsed = reopenCleaningReportSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { id } = await context.params;
  try {
    const report = await reopenCleaningReport({
      reportId: id,
      reporterId: auth.user.id,
      reason: parsed.data.reason,
    });
    return successResponse({ report });
  } catch (error) {
    const handled = toCleaningErrorResponse(error);
    if (handled) return handled;
    console.error("Reopen report failed:", getErrorMessage(error));
    return errorResponse(
      "REPORT_REOPEN_FAILED",
      "Unable to reopen this cleaning report.",
      500,
    );
  }
}
