import { UserRole } from "@prisma/client";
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

const patchUserSchema = z.object({
  fullName: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().min(2).max(100))
    .optional(),
  departmentOrHall: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().min(2).max(160))
    .optional(),
  role: z.enum(["MEMBER", "STAFF", "ADMIN"]).optional(),
  isSuspended: z.boolean().optional(),
  commentBanHours: z.coerce
    .number()
    .int()
    .min(0)
    .max(24 * 365)
    .nullable()
    .optional(),
});

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        avatarUrl: true,
        departmentOrHall: true,
        studentOrStaffId: true,
        role: true,
        ratingAvg: true,
        ratingCount: true,
        isSuspended: true,
        commentBannedUntil: true,
        createdAt: true,
        updatedAt: true,
        staffProfile: {
          select: {
            id: true,
            employeeCode: true,
            shift: true,
            assignedZoneIds: true,
            verificationStatus: true,
            approvedAt: true,
          },
        },
        _count: {
          select: {
            reportedIssues: true,
            assignedCleanups: true,
            postComments: true,
            postLikes: true,
            commentLikes: true,
            postSaves: true,
            contentReports: true,
            ratingsGiven: true,
            ratingsReceived: true,
          },
        },
        reportedIssues: {
          take: 15,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            title: true,
            category: true,
            urgency: true,
            status: true,
            isHidden: true,
            likeCount: true,
            commentCount: true,
            createdAt: true,
            zone: { select: { code: true, nameEn: true } },
          },
        },
        assignedCleanups: {
          take: 15,
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            title: true,
            status: true,
            urgency: true,
            completedAt: true,
            createdAt: true,
            zone: { select: { code: true, nameEn: true } },
          },
        },
        postComments: {
          take: 15,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            body: true,
            status: true,
            likeCount: true,
            createdAt: true,
            post: { select: { id: true, title: true } },
          },
        },
        postLikes: {
          take: 15,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            createdAt: true,
            post: { select: { id: true, title: true } },
          },
        },
      },
    });

    if (!user) {
      return errorResponse("NOT_FOUND", "User not found.", 404);
    }

    return successResponse({
      user: {
        id: user.id,
        fullName: user.fullName,
        phone: user.phone,
        email: user.email,
        avatarUrl: user.avatarUrl,
        departmentOrHall: user.departmentOrHall,
        studentOrStaffId: user.studentOrStaffId,
        role: user.role,
        ratingAvg: user.ratingAvg,
        ratingCount: user.ratingCount,
        isSuspended: user.isSuspended,
        commentBannedUntil: user.commentBannedUntil?.toISOString() ?? null,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
        staffProfile: user.staffProfile
          ? {
              ...user.staffProfile,
              approvedAt: user.staffProfile.approvedAt?.toISOString() ?? null,
            }
          : null,
        counts: user._count,
        recentReports: user.reportedIssues.map((p) => ({
          ...p,
          createdAt: p.createdAt.toISOString(),
        })),
        recentCleanups: user.assignedCleanups.map((c) => ({
          ...c,
          completedAt: c.completedAt?.toISOString() ?? null,
          createdAt: c.createdAt.toISOString(),
        })),
        recentComments: user.postComments.map((c) => ({
          ...c,
          createdAt: c.createdAt.toISOString(),
        })),
        recentLikes: user.postLikes.map((l) => ({
          ...l,
          createdAt: l.createdAt.toISOString(),
        })),
      },
    });
  } catch (error) {
    console.error("Failed to fetch admin user detail:", getErrorMessage(error));
    return errorResponse("USER_FETCH_FAILED", "Unable to load user details.", 500);
  }
}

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

  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { id } = await context.params;
  if (auth.user.id === id) {
    if (parsed.data.isSuspended === true) {
      return errorResponse(
        "FORBIDDEN",
        "You cannot suspend your own admin account.",
        400,
      );
    }
    if (parsed.data.role && parsed.data.role !== "ADMIN") {
      return errorResponse(
        "FORBIDDEN",
        "You cannot demote your own admin account.",
        400,
      );
    }
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        departmentOrHall: true,
        role: true,
        isSuspended: true,
        commentBannedUntil: true,
      },
    });
    if (!existing) {
      return errorResponse("NOT_FOUND", "User not found.", 404);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.user.update({
        where: { id },
        data: {
          ...(parsed.data.fullName !== undefined
            ? { fullName: parsed.data.fullName }
            : {}),
          ...(parsed.data.departmentOrHall !== undefined
            ? { departmentOrHall: parsed.data.departmentOrHall }
            : {}),
          ...(parsed.data.role !== undefined
            ? {
                role: parsed.data.role as UserRole,
                ...(parsed.data.role === "STAFF"
                  ? {
                      staffProfile: {
                        upsert: {
                          create: { verificationStatus: "PENDING" },
                          update: {},
                        },
                      },
                    }
                  : {}),
              }
            : {}),
          ...(parsed.data.isSuspended !== undefined
            ? { isSuspended: parsed.data.isSuspended }
            : {}),
          ...(parsed.data.commentBanHours !== undefined
            ? {
                commentBannedUntil:
                  parsed.data.commentBanHours === null ||
                  parsed.data.commentBanHours === 0
                    ? null
                    : new Date(
                        Date.now() + parsed.data.commentBanHours * 3600 * 1000,
                      ),
              }
            : {}),
        },
        select: {
          id: true,
          fullName: true,
          departmentOrHall: true,
          role: true,
          isSuspended: true,
          commentBannedUntil: true,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminId: auth.user.id,
          action: "ADMIN_UPDATE_USER",
          targetType: "USER",
          targetId: id,
          meta: {
            changes: parsed.data,
            previousRole: existing.role,
            previousSuspended: existing.isSuspended,
          },
        },
      });

      return next;
    });

    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "users" },
    });

    return successResponse({
      user: {
        ...updated,
        commentBannedUntil: updated.commentBannedUntil?.toISOString() ?? null,
      },
    });
  } catch (error) {
    console.error("Failed to update user:", getErrorMessage(error));
    return errorResponse("USER_UPDATE_FAILED", "Unable to update user.", 500);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (auth.user.id === id) {
    return errorResponse(
      "FORBIDDEN",
      "You cannot delete your own admin account.",
      400,
    );
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { id },
      select: { id: true, fullName: true, email: true, role: true },
    });
    if (!existing) {
      return errorResponse("NOT_FOUND", "User not found.", 404);
    }
    if (existing.role === "ADMIN") {
      return errorResponse(
        "FORBIDDEN",
        "Admin accounts cannot be deleted directly.",
        403,
      );
    }

    await prisma.$transaction(async (tx) => {
      const [
        likedPosts,
        likedComments,
        authoredComments,
        cascadeReplyPosts,
        givenRatings,
      ] = await Promise.all([
        tx.postLike.findMany({ where: { userId: id }, select: { postId: true }, distinct: ["postId"] }),
        tx.commentLike.findMany({ where: { userId: id }, select: { commentId: true }, distinct: ["commentId"] }),
        tx.postComment.findMany({ where: { authorId: id }, select: { postId: true }, distinct: ["postId"] }),
        tx.postComment.findMany({
          where: { parent: { authorId: id } },
          select: { postId: true },
          distinct: ["postId"],
        }),
        tx.rating.findMany({ where: { fromUserId: id }, select: { toUserId: true }, distinct: ["toUserId"] }),
      ]);

      await tx.cleaningReport.updateMany({
        where: { assignedStaffId: id, status: "IN_PROGRESS" },
        data: { status: "OPEN", assignedStaffId: null, acceptedAt: null },
      });

      await tx.user.delete({ where: { id } });

      const affectedLikePostIds = likedPosts.map((item) => item.postId);
      if (affectedLikePostIds.length > 0) {
        const surviving = await tx.cleaningReport.findMany({
          where: { id: { in: affectedLikePostIds } },
          select: { id: true },
        });
        for (const post of surviving) {
          const likeCount = await tx.postLike.count({ where: { postId: post.id } });
          await tx.cleaningReport.update({
            where: { id: post.id },
            data: { likeCount },
          });
        }
      }

      const affectedCommentPostIds = Array.from(
        new Set([
          ...authoredComments.map((item) => item.postId),
          ...cascadeReplyPosts.map((item) => item.postId),
        ]),
      );
      if (affectedCommentPostIds.length > 0) {
        const surviving = await tx.cleaningReport.findMany({
          where: { id: { in: affectedCommentPostIds } },
          select: { id: true },
        });
        for (const post of surviving) {
          const commentCount = await tx.postComment.count({
            where: { postId: post.id, status: "VISIBLE" },
          });
          await tx.cleaningReport.update({
            where: { id: post.id },
            data: { commentCount },
          });
        }
      }

      const affectedCommentIds = likedComments.map((item) => item.commentId);
      if (affectedCommentIds.length > 0) {
        const surviving = await tx.postComment.findMany({
          where: { id: { in: affectedCommentIds } },
          select: { id: true },
        });
        for (const comment of surviving) {
          const likeCount = await tx.commentLike.count({
            where: { commentId: comment.id },
          });
          await tx.postComment.update({
            where: { id: comment.id },
            data: { likeCount },
          });
        }
      }

      const affectedRatedUserIds = givenRatings.map((item) => item.toUserId);
      if (affectedRatedUserIds.length > 0) {
        const survivingUsers = await tx.user.findMany({
          where: { id: { in: affectedRatedUserIds } },
          select: { id: true },
        });
        for (const ratedUser of survivingUsers) {
          const agg = await tx.rating.aggregate({
            where: { toUserId: ratedUser.id },
            _avg: { score: true },
            _count: { _all: true },
          });
          await tx.user.update({
            where: { id: ratedUser.id },
            data: {
              ratingCount: agg._count._all,
              ratingAvg: agg._avg.score ?? 0,
            },
          });
        }
      }

      await tx.adminAuditLog.create({
        data: {
          adminId: auth.user.id,
          action: "ADMIN_DELETE_USER",
          targetType: "USER",
          targetId: id,
          meta: {
            fullName: existing.fullName,
            email: existing.email,
            role: existing.role,
          },
        },
      });
    });

    publishRealtimeEvent({
      type: "admin:updated",
      payload: { scope: "overview" },
    });

    return successResponse({ deleted: true, id });
  } catch (error) {
    console.error("Failed to delete user:", getErrorMessage(error));
    return errorResponse("USER_DELETE_FAILED", "Unable to delete user.", 500);
  }
}
