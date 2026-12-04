import { Prisma } from "@prisma/client";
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

const deleteLikeSchema = z.object({
  type: z.enum(["POST", "COMMENT"]),
  id: z.string().trim().min(1),
});

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const { searchParams } = new URL(request.url);
    const typeParam =
      searchParams.get("type")?.trim().toUpperCase() === "COMMENT"
        ? "COMMENT"
        : "POST";
    const query = searchParams.get("q")?.trim() ?? "";
    const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") ?? "20") || 20));

    if (typeParam === "POST") {
      const where: Prisma.PostLikeWhereInput = {};
      if (query) {
        where.OR = [
          { user: { fullName: { contains: query, mode: "insensitive" } } },
          { user: { phone: { contains: query, mode: "insensitive" } } },
          { post: { title: { contains: query, mode: "insensitive" } } },
        ];
      }

      const [total, likes] = await Promise.all([
        prisma.postLike.count({ where }),
        prisma.postLike.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: "desc" },
          include: {
            user: {
              select: { id: true, fullName: true, phone: true, role: true },
            },
            post: {
              select: { id: true, title: true },
            },
          },
        }),
      ]);

      return successResponse({
        likes: likes.map((l) => ({
          id: l.id,
          type: "POST" as const,
          createdAt: l.createdAt.toISOString(),
          user: l.user,
          target: {
            id: l.post.id,
            postId: l.post.id,
            label: l.post.title,
          },
        })),
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      });
    }

    const where: Prisma.CommentLikeWhereInput = {};
    if (query) {
      where.OR = [
        { user: { fullName: { contains: query, mode: "insensitive" } } },
        { user: { phone: { contains: query, mode: "insensitive" } } },
        { comment: { body: { contains: query, mode: "insensitive" } } },
      ];
    }

    const [total, likes] = await Promise.all([
      prisma.commentLike.count({ where }),
      prisma.commentLike.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          user: {
            select: { id: true, fullName: true, phone: true, role: true },
          },
          comment: {
            select: { id: true, postId: true, body: true },
          },
        },
      }),
    ]);

    return successResponse({
      likes: likes.map((l) => ({
        id: l.id,
        type: "COMMENT" as const,
        createdAt: l.createdAt.toISOString(),
        user: l.user,
        target: {
          id: l.comment.id,
          postId: l.comment.postId,
          label: l.comment.body.slice(0, 90),
        },
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Failed to fetch admin likes:", getErrorMessage(error));
    return errorResponse("LIKES_FETCH_FAILED", "Unable to load likes.", 500);
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = deleteLikeSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    if (parsed.data.type === "POST") {
      const existing = await prisma.postLike.findUnique({
        where: { id: parsed.data.id },
        select: { id: true, postId: true, userId: true },
      });
      if (!existing) {
        return errorResponse("NOT_FOUND", "Like not found.", 404);
      }

      await prisma.$transaction(async (tx) => {
        await tx.postLike.delete({ where: { id: existing.id } });
        const count = await tx.postLike.count({
          where: { postId: existing.postId },
        });
        await tx.cleaningReport.update({
          where: { id: existing.postId },
          data: { likeCount: count },
        });
        await tx.adminAuditLog.create({
          data: {
            adminId: auth.user.id,
            action: "ADMIN_REMOVE_POST_LIKE",
            targetType: "LIKE",
            targetId: existing.id,
            meta: { postId: existing.postId, userId: existing.userId },
          },
        });
      });
    } else {
      const existing = await prisma.commentLike.findUnique({
        where: { id: parsed.data.id },
        select: { id: true, commentId: true, userId: true },
      });
      if (!existing) {
        return errorResponse("NOT_FOUND", "Comment like not found.", 404);
      }

      await prisma.$transaction(async (tx) => {
        await tx.commentLike.delete({ where: { id: existing.id } });
        const count = await tx.commentLike.count({
          where: { commentId: existing.commentId },
        });
        await tx.postComment.update({
          where: { id: existing.commentId },
          data: { likeCount: count },
        });
        await tx.adminAuditLog.create({
          data: {
            adminId: auth.user.id,
            action: "ADMIN_REMOVE_COMMENT_LIKE",
            targetType: "LIKE",
            targetId: existing.id,
            meta: { commentId: existing.commentId, userId: existing.userId },
          },
        });
      });
    }

    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "likes" },
    });

    return successResponse({ deleted: true, id: parsed.data.id });
  } catch (error) {
    console.error("Failed to remove like:", getErrorMessage(error));
    return errorResponse("LIKE_DELETE_FAILED", "Unable to remove like.", 500);
  }
}
