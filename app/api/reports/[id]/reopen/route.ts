import { NextRequest } from "next/server";
import { createApiHandler } from "@/lib/api-guard";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
} from "@/lib/api-response";
import {
  reopenCleaningReport,
  toCleaningErrorResponse,
} from "@/lib/cleaning-service";
import {
  REPORT_WRITE_BODY_LIMITS,
  REPORT_WRITE_RATE_LIMITS,
} from "@/lib/report-write-policies";
import { reopenCleaningReportSchema } from "@/lib/validations/campus";

const guardedPost = createApiHandler<
  typeof reopenCleaningReportSchema,
  true,
  { id: string }
>({
  roles: ["MEMBER"],
  blockSuspended: true,
  rateLimit: REPORT_WRITE_RATE_LIMITS.reopen,
  bodySchema: reopenCleaningReportSchema,
  maxBodyBytes: REPORT_WRITE_BODY_LIMITS.reopen,
  handler: async ({ auth, body, params }) => {
    const { id } = params;
    try {
      const report = await reopenCleaningReport({
        reportId: id,
        reporterId: auth.user.id,
        reason: body.reason,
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
  },
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return guardedPost(request, context);
}
