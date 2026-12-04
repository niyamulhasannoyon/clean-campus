import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  getCommunityFeed,
  toCommunityErrorResponse,
} from "@/lib/community-service";
import { authenticateRequest } from "@/lib/server-auth";
import { feedQuerySchema } from "@/lib/validations/community";

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  const url = new URL(request.url);
  const rawQuery = {
    cursor: url.searchParams.get("cursor") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
    category: url.searchParams.get("category") || undefined,
    zoneId: url.searchParams.get("zoneId") || undefined,
    sort: url.searchParams.get("sort") || undefined,
    q: url.searchParams.get("q") || undefined,
    saved: url.searchParams.get("saved") ?? undefined,
    status: url.searchParams.get("status") || undefined,
  };

  const parsed = feedQuerySchema.safeParse(rawQuery);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    const data = await getCommunityFeed({
      viewer: {
        userId: auth.user.id,
        role: auth.user.role,
        departmentOrHall: auth.user.departmentOrHall,
        isSuspended: auth.rawUser.isSuspended,
        commentBannedUntil: auth.rawUser.commentBannedUntil,
      },
      cursor: parsed.data.cursor,
      limit: parsed.data.limit,
      category: parsed.data.category,
      zoneId: parsed.data.zoneId,
      sort: parsed.data.sort,
      q: parsed.data.q,
      saved: parsed.data.saved,
      status: parsed.data.status,
    });

    return successResponse(data);
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to load community feed:", getErrorMessage(error));
    return errorResponse(
      "COMMUNITY_FEED_FAILED",
      "Unable to load campus feed.",
      500,
    );
  }
}
