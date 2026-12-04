import { NextRequest } from "next/server";
import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import {
  acceptCleaningReport,
  toCleaningErrorResponse,
} from "@/lib/cleaning-service";
import { authenticateRequest } from "@/lib/server-auth";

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

  const { id } = await context.params;
  try {
    const report = await acceptCleaningReport({
      reportId: id,
      staffId: auth.user.id,
    });
    return successResponse({ report });
  } catch (error) {
    const handled = toCleaningErrorResponse(error);
    if (handled) return handled;
    console.error("Accept report failed:", getErrorMessage(error));
    return errorResponse(
      "REPORT_ACCEPT_FAILED",
      "Unable to accept this cleaning task.",
      500,
    );
  }
}
