import { NextRequest } from "next/server";
import { z } from "zod";
import { createApiHandler } from "@/lib/api-guard";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
} from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { fullReportInclude, serializeCleaningReport } from "@/lib/post-serializer";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import {
  REPORT_WRITE_BODY_LIMITS,
  REPORT_WRITE_RATE_LIMITS,
} from "@/lib/report-write-policies";
import { authenticateRequest } from "@/lib/server-auth";

const patchReportSchema = z.object({
  status: z.enum(["CANCELLED"]),
});

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const report = await prisma.cleaningReport.findUnique({
      where: { id },
      include: fullReportInclude,
    });
    if (!report) {
      return errorResponse("NOT_FOUND", "Cleaning report not found.", 404);
    }

    if (
      report.isHidden &&
      auth.user.role !== "ADMIN" &&
      report.reporterId !== auth.user.id
    ) {
      return errorResponse("NOT_FOUND", "Cleaning report not found.", 404);
    }

    return successResponse({
      report: serializeCleaningReport(report, {
        userId: auth.user.id,
        role: auth.user.role,
      }),
    });
  } catch (error) {
    console.error("Failed to fetch cleaning report:", getErrorMessage(error));
    return errorResponse(
      "REPORT_FETCH_FAILED",
      "Unable to load cleaning report.",
      500,
    );
  }
}

const guardedPatch = createApiHandler<
  typeof patchReportSchema,
  true,
  { id: string }
>({
  blockSuspended: true,
  rateLimit: REPORT_WRITE_RATE_LIMITS.cancel,
  bodySchema: patchReportSchema,
  maxBodyBytes: REPORT_WRITE_BODY_LIMITS.cancel,
  handler: async ({ auth, params }) => {
    const { id } = params;
    try {
      const existing = await prisma.cleaningReport.findUnique({
        where: { id },
        select: { id: true, reporterId: true, status: true },
      });

      if (!existing) {
        return errorResponse("NOT_FOUND", "Cleaning report not found.", 404);
      }

      if (existing.reporterId !== auth.user.id && auth.user.role !== "ADMIN") {
        return errorResponse(
          "FORBIDDEN",
          "Only the reporter can cancel this report.",
          403,
        );
      }

      if (existing.status !== "OPEN") {
        return errorResponse(
          "INVALID_STATUS",
          "Only open reports can be cancelled.",
          400,
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const claimed = await tx.cleaningReport.updateMany({
          where: { id, status: "OPEN" },
          data: { status: "CANCELLED" },
        });
        if (claimed.count !== 1) return null;
        return tx.cleaningReport.findUniqueOrThrow({
          where: { id },
          include: fullReportInclude,
        });
      });

      if (!updated) {
        return errorResponse(
          "INVALID_STATUS",
          "Report status changed before cancellation.",
          409,
        );
      }

      publishRealtimeEvent({
        type: "community:post_updated",
        payload: { postId: id, status: "CANCELLED" },
      });
      publishRealtimeEvent({
        type: "admin:updated",
        payload: { scope: "reports" },
      });

      return successResponse({
        report: serializeCleaningReport(updated, {
          userId: auth.user.id,
          role: auth.user.role,
        }),
      });
    } catch (error) {
      console.error("Failed to update cleaning report:", getErrorMessage(error));
      return errorResponse(
        "REPORT_UPDATE_FAILED",
        "Unable to update cleaning report.",
        500,
      );
    }
  },
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return guardedPatch(request, context);
}
