import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import {
  deletePostComment,
  editPostComment,
  toCommunityErrorResponse,
} from "@/lib/community-service";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { authenticateRequest } from "@/lib/server-auth";
import { updateCommentSchema } from "@/lib/validations/community";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = updateCommentSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { id } = await context.params;
  try {
    const comment = await editPostComment({
      commentId: id,
      viewer: {
        userId: auth.user.id,
        role: auth.user.role,
        departmentOrHall: auth.user.departmentOrHall,
        isSuspended: auth.rawUser.isSuspended,
        commentBannedUntil: auth.rawUser.commentBannedUntil,
      },
      body: parsed.data.body,
    });

    publishRealtimeEvent({
      type: "community:comment_updated",
      payload: {
        postId: comment.postId,
        comment,
      },
    });
    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "comments" },
    });

    return successResponse({ comment });
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to edit comment:", getErrorMessage(error));
    return errorResponse("COMMENT_UPDATE_FAILED", "Unable to edit comment.", 500);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const result = await deletePostComment({
      commentId: id,
      viewer: {
        userId: auth.user.id,
        role: auth.user.role,
        departmentOrHall: auth.user.departmentOrHall,
        isSuspended: auth.rawUser.isSuspended,
      },
    });

    publishRealtimeEvent({
      type: "community:comment_deleted",
      payload: {
        postId: result.postId,
        commentId: id,
        commentCount: result.commentCount,
      },
    });
    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "comments" },
    });

    return successResponse(result);
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to delete comment:", getErrorMessage(error));
    return errorResponse("COMMENT_DELETE_FAILED", "Unable to delete comment.", 500);
  }
}
