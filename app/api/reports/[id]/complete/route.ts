import { NextRequest } from "next/server";
import { createApiHandler } from "@/lib/api-guard";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
} from "@/lib/api-response";
import {
  completeCleaningReport,
  toCleaningErrorResponse,
} from "@/lib/cleaning-service";
import {
  REPORT_WRITE_BODY_LIMITS,
  REPORT_WRITE_RATE_LIMITS,
} from "@/lib/report-write-policies";
import { completeCleaningReportSchema } from "@/lib/validations/campus";

const guardedPost = createApiHandler<
  typeof completeCleaningReportSchema,
  true,
  { id: string }
>({
  roles: ["STAFF"],
  blockSuspended: true,
  rateLimit: REPORT_WRITE_RATE_LIMITS.complete,
  bodySchema: completeCleaningReportSchema,
  maxBodyBytes: REPORT_WRITE_BODY_LIMITS.complete,
  handler: async ({ auth, body, params }) => {
    const { id } = params;
    try {
      const report = await completeCleaningReport({
        reportId: id,
        staffId: auth.user.id,
        afterPhotos: body.afterPhotos,
        completionNote: body.completionNote,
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
  },
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return guardedPost(request, context);
}
