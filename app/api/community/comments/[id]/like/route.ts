import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
} from "@/lib/api-response";
import { COMMUNITY_RATE_LIMITS } from "@/lib/community-config";
import {
  toCommunityErrorResponse,
  toggleCommentLike,
} from "@/lib/community-service";
import { prisma } from "@/lib/db";
import { checkRateLimit, rateLimitErrorResponse } from "@/lib/rate-limit";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { authenticateRequest } from "@/lib/server-auth";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  const rl = await checkRateLimit({
    key: `community:like:${auth.user.id}`,
    limit: COMMUNITY_RATE_LIMITS.likes.limit,
    windowMs: COMMUNITY_RATE_LIMITS.likes.windowMs,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      rl,
      "Too many like actions. Please slow down for a moment.",
    );
  }

  const { id } = await context.params;
  try {
    const result = await toggleCommentLike({
      commentId: id,
      viewer: {
        userId: auth.user.id,
        role: auth.user.role,
        departmentOrHall: auth.user.departmentOrHall,
        isSuspended: auth.rawUser.isSuspended,
      },
    });

    const commentMeta = await prisma.postComment
      .findUnique({ where: { id }, select: { postId: true } })
      .catch(() => null);
    if (commentMeta) {
      publishRealtimeEvent({
        type: "community:comment_liked",
        payload: {
          postId: commentMeta.postId,
          commentId: id,
          likeCount: result.likeCount,
          actorId: auth.user.id,
          liked: result.liked,
        },
      });
    }

    return successResponse(result);
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to toggle comment like:", getErrorMessage(error));
    return errorResponse("COMMENT_LIKE_FAILED", "Unable to update like.", 500);
  }
}
