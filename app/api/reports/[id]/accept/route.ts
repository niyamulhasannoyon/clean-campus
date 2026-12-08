import { NextRequest } from "next/server";
import { createApiHandler } from "@/lib/api-guard";
import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import {
  acceptCleaningReport,
  toCleaningErrorResponse,
} from "@/lib/cleaning-service";
import { REPORT_WRITE_RATE_LIMITS } from "@/lib/report-write-policies";

const guardedPost = createApiHandler<undefined, true, { id: string }>({
  roles: ["STAFF"],
  blockSuspended: true,
  rateLimit: REPORT_WRITE_RATE_LIMITS.accept,
  handler: async ({ auth, params }) => {
    const { id } = params;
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
  },
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return guardedPost(request, context);
}
