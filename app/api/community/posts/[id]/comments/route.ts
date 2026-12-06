import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { COMMUNITY_RATE_LIMITS } from "@/lib/community-config";
import {
  createPostComment,
  getPostComments,
  toCommunityErrorResponse,
} from "@/lib/community-service";
import { prisma } from "@/lib/db";
import { checkRateLimit, rateLimitErrorResponse } from "@/lib/rate-limit";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { authenticateRequest } from "@/lib/server-auth";
import {
  commentSortSchema,
  createCommentSchema,
} from "@/lib/validations/community";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const url = new URL(request.url);
  const cursor = url.searchParams.get("cursor")?.trim() || undefined;
  const parentId = url.searchParams.get("parentId")?.trim() || undefined;
  const sortParam = url.searchParams.get("sort") || "newest";
  const parsedSort = commentSortSchema.safeParse(sortParam);
  const sort = parsedSort.success ? parsedSort.data : "newest";

  const rawLimit = Number(url.searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(30, Math.floor(rawLimit)))
    : 20;

  try {
    const data = await getPostComments({
      postId: id,
      viewer: {
        userId: auth.user.id,
        role: auth.user.role,
        departmentOrHall: auth.user.departmentOrHall,
        isSuspended: auth.rawUser.isSuspended,
      },
      cursor,
      parentId,
      sort,
      limit,
    });
    return successResponse(data);
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to load comments:", getErrorMessage(error));
    return errorResponse("COMMENTS_FETCH_FAILED", "Unable to load comments.", 500);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  const rl = await checkRateLimit({
    key: `community:comment:${auth.user.id}`,
    limit: COMMUNITY_RATE_LIMITS.comments.limit,
    windowMs: COMMUNITY_RATE_LIMITS.comments.windowMs,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      rl,
      "Comment limit reached (20 per 10 minutes). Please wait a moment.",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = createCommentSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { id } = await context.params;
  try {
    const result = await createPostComment({
      postId: id,
      viewer: {
        userId: auth.user.id,
        role: auth.user.role,
        departmentOrHall: auth.user.departmentOrHall,
        isSuspended: auth.rawUser.isSuspended,
        commentBannedUntil: auth.rawUser.commentBannedUntil,
      },
      body: parsed.data.body,
      parentId: parsed.data.parentId,
    });

    publishRealtimeEvent({
      type: "community:post_commented",
      payload: {
        postId: id,
        commentCount: result.commentCount,
        comment: result.comment,
        parentId: parsed.data.parentId ?? null,
        actorId: auth.user.id,
      },
    });
    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "comments" },
    });

    const [postMeta, parentMeta] = await Promise.all([
      prisma.cleaningReport
        .findUnique({ where: { id }, select: { reporterId: true } })
        .catch(() => null),
      parsed.data.parentId
        ? prisma.postComment
            .findUnique({
              where: { id: parsed.data.parentId },
              select: { authorId: true },
            })
            .catch(() => null)
        : Promise.resolve(null),
    ]);
    const notifyUserIds = new Set<string>();
    if (postMeta && postMeta.reporterId !== auth.user.id) {
      notifyUserIds.add(postMeta.reporterId);
    }
    if (parentMeta && parentMeta.authorId !== auth.user.id) {
      notifyUserIds.add(parentMeta.authorId);
    }
    for (const userId of notifyUserIds) {
      publishRealtimeEvent({
        type: "notifications:new",
        payload: { userId },
      });
    }

    return successResponse(result, 201);
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to post comment:", getErrorMessage(error));
    return errorResponse("COMMENT_CREATE_FAILED", "Unable to post comment.", 500);
  }
}
