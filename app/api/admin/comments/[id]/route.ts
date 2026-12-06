import { CommentStatus } from "@prisma/client";
import { NextRequest } from "next/server";
import { z } from "zod";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { publishRealtimeEvent } from "@/lib/realtime-bus";
import { authenticateRequest } from "@/lib/server-auth";
import { normalizeWhitespace } from "@/lib/validations/auth";

const patchCommentSchema = z.object({
  status: z.enum(["VISIBLE", "HIDDEN", "DELETED"]).optional(),
  body: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().min(1).max(1000))
    .optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = patchCommentSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { id } = await context.params;
  try {
    const existing = await prisma.postComment.findUnique({
      where: { id },
      select: { id: true, postId: true, status: true, body: true },
    });
    if (!existing) {
      return errorResponse("NOT_FOUND", "Comment not found.", 404);
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.postComment.update({
        where: { id },
        data: {
          ...(parsed.data.status !== undefined
            ? { status: parsed.data.status as CommentStatus }
            : {}),
          ...(parsed.data.body !== undefined
            ? { body: parsed.data.body, editedAt: new Date() }
            : {}),
        },
        select: {
          id: true,
          postId: true,
          status: true,
          body: true,
          editedAt: true,
        },
      });

      if (parsed.data.status === "HIDDEN" || parsed.data.status === "DELETED") {
        await tx.postComment.updateMany({
          where: { parentId: id, status: "VISIBLE" },
          data: { status: parsed.data.status as CommentStatus },
        });
      }

      const visibleCount = await tx.postComment.count({
        where: { postId: existing.postId, status: "VISIBLE" },
      });

      await tx.cleaningReport.update({
        where: { id: existing.postId },
        data: { commentCount: visibleCount },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId: auth.user.id,
          action:
            parsed.data.status === "HIDDEN"
              ? "ADMIN_HIDE_COMMENT"
              : parsed.data.status === "VISIBLE"
                ? "ADMIN_RESTORE_COMMENT"
                : parsed.data.status === "DELETED"
                  ? "ADMIN_SOFT_DELETE_COMMENT"
                  : "ADMIN_EDIT_COMMENT",
          targetType: "COMMENT",
          targetId: id,
          meta: {
            postId: existing.postId,
            previousStatus: existing.status,
            nextStatus: updated.status,
          },
        },
      });

      return { updated, visibleCount };
    });

    if (result.updated.status === "DELETED" || result.updated.status === "HIDDEN") {
      publishRealtimeEvent({
        type: "community:comment_deleted",
        payload: {
          postId: existing.postId,
          commentId: id,
          commentCount: result.visibleCount,
        },
      });
    } else {
      publishRealtimeEvent({
        type: "community:post_updated",
        payload: { postId: existing.postId },
      });
    }
    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "comments" },
    });

    return successResponse({
      comment: {
        ...result.updated,
        editedAt: result.updated.editedAt?.toISOString() ?? null,
      },
      commentCount: result.visibleCount,
    });
  } catch (error) {
    console.error("Failed to update comment:", getErrorMessage(error));
    return errorResponse("COMMENT_UPDATE_FAILED", "Unable to update comment.", 500);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const existing = await prisma.postComment.findUnique({
      where: { id },
      select: { id: true, postId: true, authorId: true, body: true },
    });
    if (!existing) {
      return errorResponse("NOT_FOUND", "Comment not found.", 404);
    }

    const visibleCount = await prisma.$transaction(async (tx) => {
      await tx.postComment.delete({ where: { id } });

      const count = await tx.postComment.count({
        where: { postId: existing.postId, status: "VISIBLE" },
      });
      await tx.cleaningReport.update({
        where: { id: existing.postId },
        data: { commentCount: count },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId: auth.user.id,
          action: "ADMIN_DELETE_COMMENT",
          targetType: "COMMENT",
          targetId: id,
          meta: {
            postId: existing.postId,
            authorId: existing.authorId,
            snippet: existing.body.slice(0, 120),
          },
        },
      });

      return count;
    });

    publishRealtimeEvent({
      type: "community:comment_deleted",
      payload: {
        postId: existing.postId,
        commentId: id,
        commentCount: visibleCount,
      },
    });
    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "comments" },
    });

    return successResponse({ deleted: true, id, commentCount: visibleCount });
  } catch (error) {
    console.error("Failed to delete comment:", getErrorMessage(error));
    return errorResponse("COMMENT_DELETE_FAILED", "Unable to delete comment.", 500);
  }
}
