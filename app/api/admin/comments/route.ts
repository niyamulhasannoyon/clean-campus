import { CommentStatus, Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { authenticateRequest } from "@/lib/server-auth";

const VALID_STATUSES: CommentStatus[] = ["VISIBLE", "HIDDEN", "DELETED"];

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status")?.trim().toUpperCase();
    const postId = searchParams.get("postId")?.trim() ?? "";
    const authorId = searchParams.get("authorId")?.trim() ?? "";
    const query = searchParams.get("q")?.trim() ?? "";
    const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
    const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") ?? "20") || 20));

    const where: Prisma.PostCommentWhereInput = {};

    if (statusParam && VALID_STATUSES.includes(statusParam as CommentStatus)) {
      where.status = statusParam as CommentStatus;
    }
    if (postId) {
      where.postId = postId;
    }
    if (authorId) {
      where.authorId = authorId;
    }
    if (query) {
      where.OR = [
        { body: { contains: query, mode: "insensitive" } },
        { author: { fullName: { contains: query, mode: "insensitive" } } },
        { author: { phone: { contains: query, mode: "insensitive" } } },
        { post: { title: { contains: query, mode: "insensitive" } } },
      ];
    }

    const [total, comments] = await Promise.all([
      prisma.postComment.count({ where }),
      prisma.postComment.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          author: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              role: true,
              isSuspended: true,
              commentBannedUntil: true,
            },
          },
          post: {
            select: {
              id: true,
              title: true,
              category: true,
              isHidden: true,
            },
          },
          _count: {
            select: { replies: true },
          },
        },
      }),
    ]);

    return successResponse({
      comments: comments.map((c) => ({
        id: c.id,
        postId: c.postId,
        parentId: c.parentId,
        body: c.body,
        status: c.status,
        likeCount: c.likeCount,
        replyCount: c._count.replies,
        editedAt: c.editedAt?.toISOString() ?? null,
        createdAt: c.createdAt.toISOString(),
        author: {
          ...c.author,
          commentBannedUntil: c.author.commentBannedUntil?.toISOString() ?? null,
        },
        post: c.post,
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Failed to fetch admin comments:", getErrorMessage(error));
    return errorResponse("COMMENTS_FETCH_FAILED", "Unable to load comments.", 500);
  }
}
