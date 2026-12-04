import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
} from "@/lib/api-response";
import {
  getCommunityPostById,
  toCommunityErrorResponse,
} from "@/lib/community-service";
import { authenticateRequest } from "@/lib/server-auth";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const post = await getCommunityPostById(id, {
      userId: auth.user.id,
      role: auth.user.role,
      departmentOrHall: auth.user.departmentOrHall,
      isSuspended: auth.rawUser.isSuspended,
      commentBannedUntil: auth.rawUser.commentBannedUntil,
    });
    return successResponse({ post });
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to fetch community post:", getErrorMessage(error));
    return errorResponse(
      "COMMUNITY_POST_FAILED",
      "Unable to load community post.",
      500,
    );
  }
}
