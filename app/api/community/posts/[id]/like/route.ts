import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
} from "@/lib/api-response";
import { COMMUNITY_RATE_LIMITS } from "@/lib/community-config";
import {
  getPostLikes,
  toCommunityErrorResponse,
  togglePostLike,
} from "@/lib/community-service";
import { prisma } from "@/lib/db";
import { checkRateLimit, rateLimitErrorResponse } from "@/lib/rate-limit";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { authenticateRequest } from "@/lib/server-auth";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const result = await getPostLikes({ postId: id });
    return successResponse(result);
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to fetch post likes:", getErrorMessage(error));
    return errorResponse("LIKES_FETCH_FAILED", "Unable to load likes.", 500);
  }
}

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
    const result = await togglePostLike({
      postId: id,
      viewer: {
        userId: auth.user.id,
        role: auth.user.role,
        departmentOrHall: auth.user.departmentOrHall,
        isSuspended: auth.rawUser.isSuspended,
      },
    });

    publishRealtimeEvent({
      type: "community:post_liked",
      payload: {
        postId: id,
        likeCount: result.likeCount,
        actorId: auth.user.id,
        liked: result.liked,
      },
    });

    if (result.liked) {
      const post = await prisma.cleaningReport
        .findUnique({ where: { id }, select: { reporterId: true } })
        .catch(() => null);
      if (post && post.reporterId !== auth.user.id) {
        publishRealtimeEvent({
          type: "notifications:new",
          payload: { userId: post.reporterId },
        });
      }
    }

    return successResponse(result);
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to toggle post like:", getErrorMessage(error));
    return errorResponse("LIKE_FAILED", "Unable to update like.", 500);
  }
}
