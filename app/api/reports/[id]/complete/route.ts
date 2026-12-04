import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  completeCleaningReport,
  toCleaningErrorResponse,
} from "@/lib/cleaning-service";
import { authenticateRequest } from "@/lib/server-auth";
import { completeCleaningReportSchema } from "@/lib/validations/campus";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request, ["STAFF"]);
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

  const parsed = completeCleaningReportSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { id } = await context.params;
  try {
    const report = await completeCleaningReport({
      reportId: id,
      staffId: auth.user.id,
      afterPhotos: parsed.data.afterPhotos,
      completionNote: parsed.data.completionNote,
    });
    return successResponse({ report });
  } catch (error) {
    const handled = toCleaningErrorResponse(error);
    if (handled) return handled;
    console.error("Complete report failed:", getErrorMessage(error));
    return errorResponse(
      "REPORT_COMPLETE_FAILED",
      "Unable to complete this cleaning task.",
      500,
    );
  }
}
