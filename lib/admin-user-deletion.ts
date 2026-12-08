import { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";

export type UserDeletionErrorCode =
  | "FORBIDDEN_SELF_DELETE"
  | "FORBIDDEN_ADMIN_DELETE"
  | "NOT_FOUND";

export class UserDeletionError extends Error {
  readonly code: UserDeletionErrorCode;
  readonly status: number;

  constructor(code: UserDeletionErrorCode, message: string, status: number) {
    super(message);
    this.name = "UserDeletionError";
    this.code = code;
    this.status = status;
  }
}

export class ForbiddenSelfDeleteError extends UserDeletionError {
  constructor(message = "You cannot delete your own admin account.") {
    super("FORBIDDEN_SELF_DELETE", message, 400);
    this.name = "ForbiddenSelfDeleteError";
  }
}

export class ForbiddenAdminDeleteError extends UserDeletionError {
  constructor(message = "Admin accounts cannot be deleted directly.") {
    super("FORBIDDEN_ADMIN_DELETE", message, 403);
    this.name = "ForbiddenAdminDeleteError";
  }
}

export class UserNotFoundError extends UserDeletionError {
  constructor(message = "User not found.") {
    super("NOT_FOUND", message, 404);
    this.name = "UserNotFoundError";
  }
}

export interface TargetUserRecord {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
}

export interface AffectedDeletionIds {
  likedPostIds: string[];
  likedCommentIds: string[];
  authoredCommentPostIds: string[];
  cascadeReplyPostIds: string[];
  ratedUserIds: string[];
}

export interface AdminDeleteAuditLogInput {
  adminId: string;
  action: "ADMIN_DELETE_USER";
  targetType: "USER";
  targetId: string;
  meta: {
    fullName: string;
    email: string;
    role: UserRole;
  };
}

export interface AdminUserDeletionTx {
  getAffectedIds(userId: string): Promise<AffectedDeletionIds>;
  resetInProgressReports(userId: string): Promise<void>;
  deleteUser(userId: string): Promise<void>;
  reconcilePostLikeCounts(postIds: string[]): Promise<void>;
  reconcilePostCommentCounts(postIds: string[]): Promise<void>;
  reconcileCommentLikeCounts(commentIds: string[]): Promise<void>;
  reconcileUserRatings(userIds: string[]): Promise<void>;
  createAuditLog(entry: AdminDeleteAuditLogInput): Promise<void>;
}

export interface AdminUserDeletionAdapter {
  findTargetUser(userId: string): Promise<TargetUserRecord | null>;
  runInTransaction<T>(fn: (tx: AdminUserDeletionTx) => Promise<T>): Promise<T>;
}

export interface DeleteUserWithReconciliationInput {
  actorAdminId: string;
  targetUserId: string;
}

export interface DeleteUserWithReconciliationResult {
  deleted: true;
  id: string;
}

export function dedupeIds(ids: readonly string[]): string[] {
  return Array.from(new Set(ids));
}

/**
 * Matches `app/api/ratings/route.ts` 1-decimal rounding (`0` when count is 0).
 */
export function roundRatingAvg(avg: number | null | undefined, ratingCount: number): number {
  if (ratingCount <= 0 || avg === null || avg === undefined || Number.isNaN(avg)) {
    return 0;
  }
  return Math.round(avg * 10) / 10;
}

export function createPrismaAdminUserDeletionAdapter(
  db = prisma,
): AdminUserDeletionAdapter {
  return {
    findTargetUser(userId: string) {
      return db.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, email: true, role: true },
      });
    },

    runInTransaction<T>(fn: (tx: AdminUserDeletionTx) => Promise<T>) {
      return db.$transaction(async (tx) => {
        const txAdapter: AdminUserDeletionTx = {
          async getAffectedIds(userId: string): Promise<AffectedDeletionIds> {
            const [
              likedPosts,
              likedComments,
              authoredComments,
              cascadeReplyPosts,
              givenRatings,
            ] = await Promise.all([
              tx.postLike.findMany({
                where: { userId },
                select: { postId: true },
                distinct: ["postId"],
              }),
              tx.commentLike.findMany({
                where: { userId },
                select: { commentId: true },
                distinct: ["commentId"],
              }),
              tx.postComment.findMany({
                where: { authorId: userId },
                select: { postId: true },
                distinct: ["postId"],
              }),
              tx.postComment.findMany({
                where: { parent: { authorId: userId } },
                select: { postId: true },
                distinct: ["postId"],
              }),
              tx.rating.findMany({
                where: { fromUserId: userId },
                select: { toUserId: true },
                distinct: ["toUserId"],
              }),
            ]);

            return {
              likedPostIds: likedPosts.map((item) => item.postId),
              likedCommentIds: likedComments.map((item) => item.commentId),
              authoredCommentPostIds: authoredComments.map((item) => item.postId),
              cascadeReplyPostIds: cascadeReplyPosts.map((item) => item.postId),
              ratedUserIds: givenRatings.map((item) => item.toUserId),
            };
          },

          async resetInProgressReports(userId: string): Promise<void> {
            await tx.cleaningReport.updateMany({
              where: { assignedStaffId: userId, status: "IN_PROGRESS" },
              data: { status: "OPEN", assignedStaffId: null, acceptedAt: null },
            });
          },

          async deleteUser(userId: string): Promise<void> {
            await tx.user.delete({ where: { id: userId } });
          },

          async reconcilePostLikeCounts(postIds: string[]): Promise<void> {
            if (postIds.length === 0) return;
            await tx.$executeRaw(Prisma.sql`
              UPDATE "CleaningReport" cr
              SET "likeCount" = COALESCE(agg.cnt, 0)
              FROM (
                SELECT target."id", COUNT(pl."id")::int AS cnt
                FROM "CleaningReport" target
                LEFT JOIN "PostLike" pl ON pl."postId" = target."id"
                WHERE target."id" = ANY(${postIds}::text[])
                GROUP BY target."id"
              ) agg
              WHERE cr."id" = agg."id"
            `);
          },

          async reconcilePostCommentCounts(postIds: string[]): Promise<void> {
            if (postIds.length === 0) return;
            await tx.$executeRaw(Prisma.sql`
              UPDATE "CleaningReport" cr
              SET "commentCount" = COALESCE(agg.cnt, 0)
              FROM (
                SELECT target."id", COUNT(pc."id")::int AS cnt
                FROM "CleaningReport" target
                LEFT JOIN "PostComment" pc
                  ON pc."postId" = target."id"
                 AND pc."status" = 'VISIBLE'::"CommentStatus"
                WHERE target."id" = ANY(${postIds}::text[])
                GROUP BY target."id"
              ) agg
              WHERE cr."id" = agg."id"
            `);
          },

          async reconcileCommentLikeCounts(commentIds: string[]): Promise<void> {
            if (commentIds.length === 0) return;
            await tx.$executeRaw(Prisma.sql`
              UPDATE "PostComment" pc
              SET "likeCount" = COALESCE(agg.cnt, 0)
              FROM (
                SELECT target."id", COUNT(cl."id")::int AS cnt
                FROM "PostComment" target
                LEFT JOIN "CommentLike" cl ON cl."commentId" = target."id"
                WHERE target."id" = ANY(${commentIds}::text[])
                GROUP BY target."id"
              ) agg
              WHERE pc."id" = agg."id"
            `);
          },

          async reconcileUserRatings(userIds: string[]): Promise<void> {
            if (userIds.length === 0) return;
            await tx.$executeRaw(Prisma.sql`
              UPDATE "User" usr
              SET
                "ratingCount" = agg.cnt,
                "ratingAvg" = agg.avg_score
              FROM (
                SELECT
                  target."id",
                  COUNT(r."id")::int AS cnt,
                  COALESCE(ROUND(AVG(r."score")::numeric, 1), 0)::double precision AS avg_score
                FROM "User" target
                LEFT JOIN "Rating" r ON r."toUserId" = target."id"
                WHERE target."id" = ANY(${userIds}::text[])
                GROUP BY target."id"
              ) agg
              WHERE usr."id" = agg."id"
            `);
          },

          async createAuditLog(entry: AdminDeleteAuditLogInput): Promise<void> {
            await tx.adminAuditLog.create({
              data: {
                adminId: entry.adminId,
                action: entry.action,
                targetType: entry.targetType,
                targetId: entry.targetId,
                meta: entry.meta,
              },
            });
          },
        };

        return fn(txAdapter);
      });
    },
  };
}

export const prismaAdminUserDeletionAdapter = createPrismaAdminUserDeletionAdapter();

export async function deleteUserWithReconciliation(
  input: DeleteUserWithReconciliationInput,
  adapter: AdminUserDeletionAdapter = prismaAdminUserDeletionAdapter,
): Promise<DeleteUserWithReconciliationResult> {
  const { actorAdminId, targetUserId } = input;

  if (actorAdminId === targetUserId) {
    throw new ForbiddenSelfDeleteError();
  }

  const existing = await adapter.findTargetUser(targetUserId);
  if (!existing) {
    throw new UserNotFoundError();
  }

  if (existing.role === "ADMIN") {
    throw new ForbiddenAdminDeleteError();
  }

  await adapter.runInTransaction(async (tx) => {
    const affected = await tx.getAffectedIds(targetUserId);

    const likedPostIds = dedupeIds(affected.likedPostIds);
    const commentPostIds = dedupeIds([
      ...affected.authoredCommentPostIds,
      ...affected.cascadeReplyPostIds,
    ]);
    const likedCommentIds = dedupeIds(affected.likedCommentIds);
    const ratedUserIds = dedupeIds(affected.ratedUserIds);

    // Reset IN_PROGRESS assignments before user.delete so onDelete: SetNull
    // does not leave orphaned IN_PROGRESS reports with assignedStaffId = null.
    await tx.resetInProgressReports(targetUserId);
    await tx.deleteUser(targetUserId);

    if (likedPostIds.length > 0) {
      await tx.reconcilePostLikeCounts(likedPostIds);
    }
    if (commentPostIds.length > 0) {
      await tx.reconcilePostCommentCounts(commentPostIds);
    }
    if (likedCommentIds.length > 0) {
      await tx.reconcileCommentLikeCounts(likedCommentIds);
    }
    if (ratedUserIds.length > 0) {
      await tx.reconcileUserRatings(ratedUserIds);
    }

    await tx.createAuditLog({
      adminId: actorAdminId,
      action: "ADMIN_DELETE_USER",
      targetType: "USER",
      targetId: targetUserId,
      meta: {
        fullName: existing.fullName,
        email: existing.email,
        role: existing.role,
      },
    });
  });

  return { deleted: true, id: targetUserId };
}
