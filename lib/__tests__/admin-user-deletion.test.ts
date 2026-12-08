import { describe, expect, it, vi } from "vitest";
import {
  deleteUserWithReconciliation,
  ForbiddenAdminDeleteError,
  ForbiddenSelfDeleteError,
  roundRatingAvg,
  UserNotFoundError,
  type AdminDeleteAuditLogInput,
  type AdminUserDeletionAdapter,
  type AdminUserDeletionTx,
  type AffectedDeletionIds,
  type TargetUserRecord,
} from "@/lib/admin-user-deletion";

interface InMemoryState {
  users: Map<
    string,
    TargetUserRecord & { ratingAvg: number; ratingCount: number }
  >;
  reports: Map<
    string,
    {
      id: string;
      reporterId: string;
      assignedStaffId: string | null;
      status: "OPEN" | "IN_PROGRESS" | "COMPLETED";
      acceptedAt: Date | null;
      likeCount: number;
      commentCount: number;
    }
  >;
  postLikes: Array<{ postId: string; userId: string }>;
  postComments: Array<{
    id: string;
    postId: string;
    authorId: string;
    parentId: string | null;
    status: "VISIBLE" | "HIDDEN" | "DELETED";
    likeCount: number;
  }>;
  commentLikes: Array<{ commentId: string; userId: string }>;
  ratings: Array<{ fromUserId: string; toUserId: string; score: number }>;
  auditLogs: AdminDeleteAuditLogInput[];
}

function createInMemoryHarness(initial: Partial<InMemoryState> = {}) {
  const state: InMemoryState = {
    users: initial.users ?? new Map(),
    reports: initial.reports ?? new Map(),
    postLikes: initial.postLikes ?? [],
    postComments: initial.postComments ?? [],
    commentLikes: initial.commentLikes ?? [],
    ratings: initial.ratings ?? [],
    auditLogs: initial.auditLogs ?? [],
  };

  const spies = {
    runInTransaction: vi.fn(),
    getAffectedIds: vi.fn(),
    resetInProgressReports: vi.fn(),
    deleteUser: vi.fn(),
    reconcilePostLikeCounts: vi.fn(),
    reconcilePostCommentCounts: vi.fn(),
    reconcileCommentLikeCounts: vi.fn(),
    reconcileUserRatings: vi.fn(),
    createAuditLog: vi.fn(),
  };

  const adapter: AdminUserDeletionAdapter = {
    async findTargetUser(userId: string) {
      const user = state.users.get(userId);
      if (!user) return null;
      return {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      };
    },

    async runInTransaction<T>(fn: (tx: AdminUserDeletionTx) => Promise<T>) {
      spies.runInTransaction();

      const tx: AdminUserDeletionTx = {
        async getAffectedIds(userId: string): Promise<AffectedDeletionIds> {
          spies.getAffectedIds(userId);
          const authoredIds = new Set(
            state.postComments
              .filter((c) => c.authorId === userId)
              .map((c) => c.id),
          );

          return {
            likedPostIds: state.postLikes
              .filter((l) => l.userId === userId)
              .map((l) => l.postId),
            likedCommentIds: state.commentLikes
              .filter((l) => l.userId === userId)
              .map((l) => l.commentId),
            authoredCommentPostIds: state.postComments
              .filter((c) => c.authorId === userId)
              .map((c) => c.postId),
            cascadeReplyPostIds: state.postComments
              .filter((c) => c.parentId !== null && authoredIds.has(c.parentId))
              .map((c) => c.postId),
            ratedUserIds: state.ratings
              .filter((r) => r.fromUserId === userId)
              .map((r) => r.toUserId),
          };
        },

        async resetInProgressReports(userId: string) {
          spies.resetInProgressReports(userId);
          for (const report of state.reports.values()) {
            if (
              report.assignedStaffId === userId &&
              report.status === "IN_PROGRESS"
            ) {
              report.status = "OPEN";
              report.assignedStaffId = null;
              report.acceptedAt = null;
            }
          }
        },

        async deleteUser(userId: string) {
          spies.deleteUser(userId);
          state.users.delete(userId);

          // Simulate PostgreSQL ON DELETE CASCADE
          const deletedReportIds = new Set<string>();
          for (const [reportId, report] of state.reports.entries()) {
            if (report.reporterId === userId) {
              deletedReportIds.add(reportId);
              state.reports.delete(reportId);
            }
          }

          const deletedCommentIds = new Set<string>();
          for (const c of state.postComments) {
            if (c.authorId === userId || deletedReportIds.has(c.postId)) {
              deletedCommentIds.add(c.id);
            }
          }
          // Cascade replies to deleted comments
          let added = true;
          while (added) {
            added = false;
            for (const c of state.postComments) {
              if (
                !deletedCommentIds.has(c.id) &&
                c.parentId !== null &&
                deletedCommentIds.has(c.parentId)
              ) {
                deletedCommentIds.add(c.id);
                added = true;
              }
            }
          }

          state.postLikes = state.postLikes.filter(
            (l) => l.userId !== userId && !deletedReportIds.has(l.postId),
          );
          state.postComments = state.postComments.filter(
            (c) => !deletedCommentIds.has(c.id),
          );
          state.commentLikes = state.commentLikes.filter(
            (l) =>
              l.userId !== userId && !deletedCommentIds.has(l.commentId),
          );
          state.ratings = state.ratings.filter(
            (r) =>
              r.fromUserId !== userId &&
              r.toUserId !== userId &&
              !deletedReportIds.has(
                // ratings on deleted posts would cascade too; keep surviving
                "",
              ),
          );
        },

        async reconcilePostLikeCounts(postIds: string[]) {
          spies.reconcilePostLikeCounts(postIds);
          for (const postId of postIds) {
            const report = state.reports.get(postId);
            if (!report) continue;
            report.likeCount = state.postLikes.filter(
              (l) => l.postId === postId,
            ).length;
          }
        },

        async reconcilePostCommentCounts(postIds: string[]) {
          spies.reconcilePostCommentCounts(postIds);
          for (const postId of postIds) {
            const report = state.reports.get(postId);
            if (!report) continue;
            report.commentCount = state.postComments.filter(
              (c) => c.postId === postId && c.status === "VISIBLE",
            ).length;
          }
        },

        async reconcileCommentLikeCounts(commentIds: string[]) {
          spies.reconcileCommentLikeCounts(commentIds);
          for (const commentId of commentIds) {
            const comment = state.postComments.find((c) => c.id === commentId);
            if (!comment) continue;
            comment.likeCount = state.commentLikes.filter(
              (l) => l.commentId === commentId,
            ).length;
          }
        },

        async reconcileUserRatings(userIds: string[]) {
          spies.reconcileUserRatings(userIds);
          for (const userId of userIds) {
            const user = state.users.get(userId);
            if (!user) continue;
            const userRatings = state.ratings.filter(
              (r) => r.toUserId === userId,
            );
            const count = userRatings.length;
            const avg =
              count === 0
                ? 0
                : userRatings.reduce((sum, r) => sum + r.score, 0) / count;
            user.ratingCount = count;
            user.ratingAvg = roundRatingAvg(avg, count);
          }
        },

        async createAuditLog(entry: AdminDeleteAuditLogInput) {
          spies.createAuditLog(entry);
          state.auditLogs.push(entry);
        },
      };

      return fn(tx);
    },
  };

  return { state, spies, adapter };
}

describe("deleteUserWithReconciliation", () => {
  it("executes O(1) batched reconciliation (4 calls total) for a user with 500 likes, 200 comments, 100 comment likes, and 25 ratings", async () => {
    const users = new Map<
      string,
      TargetUserRecord & { ratingAvg: number; ratingCount: number }
    >();
    users.set("user_heavy", {
      id: "user_heavy",
      fullName: "Heavy Member",
      email: "heavy@campus.edu",
      role: "MEMBER",
      ratingAvg: 0,
      ratingCount: 0,
    });
    for (let i = 0; i < 25; i++) {
      users.set(`staff_${i}`, {
        id: `staff_${i}`,
        fullName: `Staff ${i}`,
        email: `staff${i}@campus.edu`,
        role: "STAFF",
        ratingAvg: 5,
        ratingCount: 1,
      });
    }

    const postLikes = Array.from({ length: 500 }, (_, i) => ({
      postId: `post_${i}`,
      userId: "user_heavy",
    }));
    const postComments = Array.from({ length: 200 }, (_, i) => ({
      id: `comment_${i}`,
      postId: `cpost_${i}`,
      authorId: "user_heavy",
      parentId: null,
      status: "VISIBLE" as const,
      likeCount: 0,
    }));
    const commentLikes = Array.from({ length: 100 }, (_, i) => ({
      commentId: `other_comment_${i}`,
      userId: "user_heavy",
    }));
    const ratings = Array.from({ length: 25 }, (_, i) => ({
      fromUserId: "user_heavy",
      toUserId: `staff_${i}`,
      score: 5,
    }));

    const { state, spies, adapter } = createInMemoryHarness({
      users,
      postLikes,
      postComments,
      commentLikes,
      ratings,
    });

    const result = await deleteUserWithReconciliation(
      { actorAdminId: "admin_1", targetUserId: "user_heavy" },
      adapter,
    );

    expect(result).toEqual({ deleted: true, id: "user_heavy" });

    const totalReconciliationCalls =
      spies.reconcilePostLikeCounts.mock.calls.length +
      spies.reconcilePostCommentCounts.mock.calls.length +
      spies.reconcileCommentLikeCounts.mock.calls.length +
      spies.reconcileUserRatings.mock.calls.length;

    console.info(
      `[O(1) User Deletion Summary] 500 post likes + 200 comments + 100 comment likes + 25 ratings -> ${totalReconciliationCalls} total reconciliation calls (1 per affected table)`,
    );

    expect(spies.reconcilePostLikeCounts).toHaveBeenCalledTimes(1);
    expect(spies.reconcilePostCommentCounts).toHaveBeenCalledTimes(1);
    expect(spies.reconcileCommentLikeCounts).toHaveBeenCalledTimes(1);
    expect(spies.reconcileUserRatings).toHaveBeenCalledTimes(1);
    expect(totalReconciliationCalls).toBe(4);
    expect(spies.createAuditLog).toHaveBeenCalledTimes(1);
    expect(state.auditLogs[0]).toMatchObject({
      adminId: "admin_1",
      action: "ADMIN_DELETE_USER",
      targetType: "USER",
      targetId: "user_heavy",
    });
  });

  it("skips all reconciliation queries (0 calls) for a newly registered user with 0 activity", async () => {
    const users = new Map([
      [
        "user_new",
        {
          id: "user_new",
          fullName: "New Member",
          email: "new@campus.edu",
          role: "MEMBER" as const,
          ratingAvg: 0,
          ratingCount: 0,
        },
      ],
    ]);

    const { state, spies, adapter } = createInMemoryHarness({ users });

    const result = await deleteUserWithReconciliation(
      { actorAdminId: "admin_1", targetUserId: "user_new" },
      adapter,
    );

    expect(result).toEqual({ deleted: true, id: "user_new" });
    expect(spies.reconcilePostLikeCounts).not.toHaveBeenCalled();
    expect(spies.reconcilePostCommentCounts).not.toHaveBeenCalled();
    expect(spies.reconcileCommentLikeCounts).not.toHaveBeenCalled();
    expect(spies.reconcileUserRatings).not.toHaveBeenCalled();
    expect(spies.deleteUser).toHaveBeenCalledTimes(1);
    expect(spies.createAuditLog).toHaveBeenCalledTimes(1);
    expect(state.users.has("user_new")).toBe(false);
  });

  it("rounds surviving ratingAvg to 1 decimal place and resets ratingAvg/ratingCount to 0 when last rating is deleted", async () => {
    const users = new Map([
      [
        "user_rater",
        {
          id: "user_rater",
          fullName: "Rater",
          email: "rater@campus.edu",
          role: "MEMBER" as const,
          ratingAvg: 0,
          ratingCount: 0,
        },
      ],
      [
        "staff_partial",
        {
          id: "staff_partial",
          fullName: "Staff Partial",
          email: "partial@campus.edu",
          role: "STAFF" as const,
          ratingAvg: 4.5,
          ratingCount: 4,
        },
      ],
      [
        "staff_zero",
        {
          id: "staff_zero",
          fullName: "Staff Zero",
          email: "zero@campus.edu",
          role: "STAFF" as const,
          ratingAvg: 5,
          ratingCount: 1,
        },
      ],
    ]);

    // staff_partial surviving scores: 4, 5, 4 => avg 4.3333... => rounded 4.3
    // staff_zero surviving scores: [] => count 0, avg 0
    const ratings = [
      { fromUserId: "user_rater", toUserId: "staff_partial", score: 5 },
      { fromUserId: "other_1", toUserId: "staff_partial", score: 4 },
      { fromUserId: "other_2", toUserId: "staff_partial", score: 5 },
      { fromUserId: "other_3", toUserId: "staff_partial", score: 4 },
      { fromUserId: "user_rater", toUserId: "staff_zero", score: 5 },
    ];

    const { state, adapter } = createInMemoryHarness({ users, ratings });

    await deleteUserWithReconciliation(
      { actorAdminId: "admin_1", targetUserId: "user_rater" },
      adapter,
    );

    const partial = state.users.get("staff_partial")!;
    expect(partial.ratingCount).toBe(3);
    expect(partial.ratingAvg).toBe(4.3);

    const zeroed = state.users.get("staff_zero")!;
    expect(zeroed.ratingCount).toBe(0);
    expect(zeroed.ratingAvg).toBe(0);
    expect(Number.isNaN(zeroed.ratingAvg)).toBe(false);
  });

  it("aborts with FORBIDDEN_SELF_DELETE (400) before opening a transaction when admin targets own ID", async () => {
    const { spies, adapter } = createInMemoryHarness();

    await expect(
      deleteUserWithReconciliation(
        { actorAdminId: "admin_1", targetUserId: "admin_1" },
        adapter,
      ),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ForbiddenSelfDeleteError &&
        err.code === "FORBIDDEN_SELF_DELETE" &&
        err.status === 400,
    );

    expect(spies.runInTransaction).not.toHaveBeenCalled();
    expect(spies.createAuditLog).not.toHaveBeenCalled();
  });

  it("aborts with FORBIDDEN_ADMIN_DELETE (403) before opening a transaction when target user is ADMIN", async () => {
    const users = new Map([
      [
        "admin_2",
        {
          id: "admin_2",
          fullName: "Other Admin",
          email: "admin2@campus.edu",
          role: "ADMIN" as const,
          ratingAvg: 0,
          ratingCount: 0,
        },
      ],
    ]);
    const { spies, adapter } = createInMemoryHarness({ users });

    await expect(
      deleteUserWithReconciliation(
        { actorAdminId: "admin_1", targetUserId: "admin_2" },
        adapter,
      ),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ForbiddenAdminDeleteError &&
        err.code === "FORBIDDEN_ADMIN_DELETE" &&
        err.status === 403,
    );

    expect(spies.runInTransaction).not.toHaveBeenCalled();
    expect(spies.createAuditLog).not.toHaveBeenCalled();
  });

  it("throws NOT_FOUND (404) without opening a transaction or writing an audit log when user does not exist", async () => {
    const { spies, adapter } = createInMemoryHarness();

    await expect(
      deleteUserWithReconciliation(
        { actorAdminId: "admin_1", targetUserId: "missing_user" },
        adapter,
      ),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof UserNotFoundError &&
        err.code === "NOT_FOUND" &&
        err.status === 404,
    );

    expect(spies.runInTransaction).not.toHaveBeenCalled();
    expect(spies.createAuditLog).not.toHaveBeenCalled();
  });

  it("deduplicates overlapping IDs, resets IN_PROGRESS reports, and safely ignores cascade-deleted posts", async () => {
    const users = new Map([
      [
        "staff_del",
        {
          id: "staff_del",
          fullName: "Deleted Staff",
          email: "staffdel@campus.edu",
          role: "STAFF" as const,
          ratingAvg: 0,
          ratingCount: 0,
        },
      ],
    ]);

    const reports = new Map([
      [
        "post_owned",
        {
          id: "post_owned",
          reporterId: "staff_del", // Will be cascade-deleted!
          assignedStaffId: null,
          status: "OPEN" as const,
          acceptedAt: null,
          likeCount: 1,
          commentCount: 1,
        },
      ],
      [
        "post_shared",
        {
          id: "post_shared",
          reporterId: "other_user",
          assignedStaffId: "staff_del",
          status: "IN_PROGRESS" as const,
          acceptedAt: new Date("2026-01-01T00:00:00Z"),
          likeCount: 1,
          commentCount: 3,
        },
      ],
    ]);

    const postLikes = [
      { postId: "post_owned", userId: "staff_del" },
      { postId: "post_shared", userId: "staff_del" },
    ];

    const postComments = [
      // Authored on post_shared AND has a reply on post_shared -> overlapping IDs
      {
        id: "c_parent",
        postId: "post_shared",
        authorId: "staff_del",
        parentId: null,
        status: "VISIBLE" as const,
        likeCount: 0,
      },
      {
        id: "c_reply",
        postId: "post_shared",
        authorId: "other_user",
        parentId: "c_parent",
        status: "VISIBLE" as const,
        likeCount: 0,
      },
      {
        id: "c_surviving",
        postId: "post_shared",
        authorId: "other_user",
        parentId: null,
        status: "VISIBLE" as const,
        likeCount: 0,
      },
      {
        id: "c_owned_post",
        postId: "post_owned",
        authorId: "staff_del",
        parentId: null,
        status: "VISIBLE" as const,
        likeCount: 0,
      },
    ];

    const { state, spies, adapter } = createInMemoryHarness({
      users,
      reports,
      postLikes,
      postComments,
    });

    const result = await deleteUserWithReconciliation(
      { actorAdminId: "admin_1", targetUserId: "staff_del" },
      adapter,
    );

    expect(result).toEqual({ deleted: true, id: "staff_del" });

    // Deduplicated IDs passed to reconciliation
    expect(spies.reconcilePostLikeCounts).toHaveBeenCalledWith([
      "post_owned",
      "post_shared",
    ]);
    expect(spies.reconcilePostCommentCounts).toHaveBeenCalledWith([
      "post_shared",
      "post_owned",
    ]);

    // post_owned was cascade-deleted, post_shared survived and was reset + reconciled
    expect(state.reports.has("post_owned")).toBe(false);
    const shared = state.reports.get("post_shared")!;
    expect(shared.status).toBe("OPEN");
    expect(shared.assignedStaffId).toBeNull();
    expect(shared.acceptedAt).toBeNull();
    expect(shared.likeCount).toBe(0);
    expect(shared.commentCount).toBe(1);
  });
});
