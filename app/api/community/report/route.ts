import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { COMMUNITY_RATE_LIMITS } from "@/lib/community-config";
import {
  createContentReport,
  toCommunityErrorResponse,
} from "@/lib/community-service";
import { checkRateLimit, rateLimitErrorResponse } from "@/lib/rate-limit";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { authenticateRequest } from "@/lib/server-auth";
import { createReportSchema } from "@/lib/validations/community";

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  const rl = await checkRateLimit({
    key: `community:report:${auth.user.id}`,
    limit: COMMUNITY_RATE_LIMITS.reports.limit,
    windowMs: COMMUNITY_RATE_LIMITS.reports.windowMs,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(rl);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = createReportSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    const report = await createContentReport({
      viewer: {
        userId: auth.user.id,
        role: auth.user.role,
        departmentOrHall: auth.user.departmentOrHall,
        isSuspended: auth.rawUser.isSuspended,
      },
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      reason: parsed.data.reason,
      note: parsed.data.note,
    });
    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "content_reports" },
    });
    return successResponse({ report }, 201);
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to create report:", getErrorMessage(error));
    return errorResponse("REPORT_FAILED", "Unable to submit report.", 500);
  }
}
