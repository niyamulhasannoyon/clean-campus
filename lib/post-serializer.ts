import type { Prisma, UserRole } from "@prisma/client";
import {
  COMMENT_EDIT_WINDOW_MS,
  formatFeedDisplayName,
  getAvatarInitials,
  getAvatarTone,
} from "@/lib/community-config";
import type { CleaningReportItem } from "@/types/campus";
import type {
  CommunityCommentItem,
  CommunityPostItem,
} from "@/types/community";

export const fullReportInclude = {
  zone: true,
  reporter: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      departmentOrHall: true,
      ratingAvg: true,
      ratingCount: true,
    },
  },
  assignedStaff: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      departmentOrHall: true,
      ratingAvg: true,
      ratingCount: true,
      staffProfile: {
        select: {
          employeeCode: true,
          shift: true,
          verificationStatus: true,
        },
      },
    },
  },
  ratings: {
    orderBy: { createdAt: "desc" },
  },
} satisfies Prisma.CleaningReportInclude;

export type FullCleaningReport = Prisma.CleaningReportGetPayload<{
  include: typeof fullReportInclude;
}>;

export function serializeCleaningReport(
  report: FullCleaningReport,
  viewer: {
    userId: string;
    role?: UserRole;
  },
): CleaningReportItem {
  const isReporter = report.reporterId === viewer.userId;
  const isAssignedStaff = report.assignedStaffId === viewer.userId;
  const isAdmin = viewer.role === "ADMIN";
  const canSeePhones = isReporter || isAssignedStaff || isAdmin;

  return {
    id: report.id,
    reporterId: report.reporterId,
    zoneId: report.zoneId,
    zone: {
      id: report.zone.id,
      code: report.zone.code,
      nameEn: report.zone.nameEn,
      nameBn: report.zone.nameBn,
      type: report.zone.type,
      isActive: report.zone.isActive,
      sortOrder: report.zone.sortOrder,
    },
    floor: report.floor,
    spotDetail: report.spotDetail,
    category: report.category,
    urgency: report.urgency,
    title: report.title,
    description: report.description,
    beforePhotos: report.beforePhotos,
    status: report.status,
    assignedStaffId: report.assignedStaffId,
    acceptedAt: report.acceptedAt ? report.acceptedAt.toISOString() : null,
    afterPhotos: report.afterPhotos,
    completionNote: report.completionNote,
    completedAt: report.completedAt ? report.completedAt.toISOString() : null,
    reopenReason: report.reopenReason,
    likeCount: report.likeCount,
    commentCount: report.commentCount,
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString(),
    reporter: {
      id: report.reporter.id,
      fullName: report.reporter.fullName,
      phone: canSeePhones ? report.reporter.phone : "",
      departmentOrHall: report.reporter.departmentOrHall,
      ratingAvg: report.reporter.ratingAvg,
      ratingCount: report.reporter.ratingCount,
    },
    assignedStaff: report.assignedStaff
      ? {
          id: report.assignedStaff.id,
          fullName: report.assignedStaff.fullName,
          phone: canSeePhones ? report.assignedStaff.phone : "",
          departmentOrHall: report.assignedStaff.departmentOrHall,
          ratingAvg: report.assignedStaff.ratingAvg,
          ratingCount: report.assignedStaff.ratingCount,
          employeeCode: report.assignedStaff.staffProfile?.employeeCode ?? null,
          shift: report.assignedStaff.staffProfile?.shift ?? null,
          verificationStatus:
            report.assignedStaff.staffProfile?.verificationStatus ?? null,
        }
      : null,
    ratings: report.ratings.map((r) => ({
      id: r.id,
      postId: r.postId,
      fromUserId: r.fromUserId,
      toUserId: r.toUserId,
      score: r.score,
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

/**
 * Privacy-safe feed projection: omits reporter phone/email/studentId.
 */
export const feedCommentSelect = {
  id: true,
  postId: true,
  authorId: true,
  parentId: true,
  body: true,
  status: true,
  likeCount: true,
  editedAt: true,
  createdAt: true,
  author: {
    select: {
      id: true,
      fullName: true,
      avatarUrl: true,
      role: true,
      staffProfile: {
        select: {
          employeeCode: true,
          verificationStatus: true,
        },
      },
    },
  },
} satisfies Prisma.PostCommentSelect;

export type FeedCommentRecord = Prisma.PostCommentGetPayload<{
  select: typeof feedCommentSelect;
}>;

export function buildFeedPostSelect(viewerId: string) {
  return {
    id: true,
    reporterId: true,
    zoneId: true,
    floor: true,
    spotDetail: true,
    category: true,
    urgency: true,
    title: true,
    description: true,
    beforePhotos: true,
    afterPhotos: true,
    status: true,
    assignedStaffId: true,
    acceptedAt: true,
    completedAt: true,
    completionNote: true,
    reopenReason: true,
    likeCount: true,
    commentCount: true,
    createdAt: true,
    updatedAt: true,
    zone: {
      select: {
        id: true,
        code: true,
        nameEn: true,
        nameBn: true,
        type: true,
        isActive: true,
        sortOrder: true,
      },
    },
    reporter: {
      select: {
        id: true,
        fullName: true,
        avatarUrl: true,
        departmentOrHall: true,
        ratingAvg: true,
        ratingCount: true,
      },
    },
    assignedStaff: {
      select: {
        id: true,
        fullName: true,
      },
    },
    likes: {
      where: { userId: viewerId },
      select: { id: true },
      take: 1,
    },
    saves: {
      where: { userId: viewerId },
      select: { id: true },
      take: 1,
    },
  } satisfies Prisma.CleaningReportSelect;
}

export type FeedCleaningReport = Prisma.CleaningReportGetPayload<{
  select: ReturnType<typeof buildFeedPostSelect>;
}>;

export function serializeFeedComment(
  comment: FeedCommentRecord,
  viewer: {
    userId: string;
    role: UserRole;
  },
  postReporterId: string,
  options?: {
    viewerLikedIds?: Set<string>;
    replyCount?: number;
    replies?: CommunityCommentItem[];
    nowMs?: number;
  },
): CommunityCommentItem {
  const nowMs = options?.nowMs ?? Date.now();
  const displayName = formatFeedDisplayName(comment.author.fullName);
  const isApprovedStaff =
    comment.author.role === "STAFF" &&
    comment.author.staffProfile?.verificationStatus === "APPROVED";
  const isAuthor = comment.authorId === viewer.userId;
  const isPostOwner = postReporterId === viewer.userId;
  const isAdmin = viewer.role === "ADMIN";
  const withinEditWindow =
    nowMs - comment.createdAt.getTime() <= COMMENT_EDIT_WINDOW_MS;

  const isVisible = comment.status === "VISIBLE";

  return {
    id: comment.id,
    postId: comment.postId,
    parentId: comment.parentId,
    body: isVisible
      ? comment.body
      : comment.status === "HIDDEN"
        ? "[Hidden by moderator]"
        : "[Comment deleted]",
    status: comment.status,
    likeCount: comment.likeCount,
    viewerHasLiked: options?.viewerLikedIds?.has(comment.id) ?? false,
    createdAt: comment.createdAt.toISOString(),
    editedAt: comment.editedAt ? comment.editedAt.toISOString() : null,
    replyCount: options?.replyCount ?? options?.replies?.length ?? 0,
    ...(options?.replies ? { replies: options.replies } : {}),
    author: {
      id: comment.author.id,
      displayName,
      role: comment.author.role,
      isApprovedStaff,
      employeeCode: isApprovedStaff
        ? (comment.author.staffProfile?.employeeCode ?? null)
        : null,
      initials: getAvatarInitials(displayName),
      avatarUrl: comment.author.avatarUrl ?? null,
      avatarColor: getAvatarTone(comment.author.id),
    },
    canEdit: isVisible && isAuthor && withinEditWindow,
    canDelete: isVisible && (isAuthor || isPostOwner || isAdmin),
  };
}

export function serializeFeedPost(
  report: FeedCleaningReport,
  viewer: {
    userId: string;
    role: UserRole;
  },
  recentComments: CommunityCommentItem[] = [],
): CommunityPostItem {
  const reporterDisplayName = formatFeedDisplayName(report.reporter.fullName);

  return {
    id: report.id,
    reporterId: report.reporterId,
    zoneId: report.zoneId,
    zone: report.zone,
    floor: report.floor,
    spotDetail: report.spotDetail,
    category: report.category,
    urgency: report.urgency,
    title: report.title,
    description: report.description,
    beforePhotos: report.beforePhotos,
    afterPhotos: report.afterPhotos,
    status: report.status,
    assignedStaffId: report.assignedStaffId,
    assignedStaffName: report.assignedStaff
      ? formatFeedDisplayName(report.assignedStaff.fullName)
      : null,
    acceptedAt: report.acceptedAt ? report.acceptedAt.toISOString() : null,
    completedAt: report.completedAt ? report.completedAt.toISOString() : null,
    completionNote: report.completionNote,
    reopenReason: report.reopenReason,
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString(),
    likeCount: report.likeCount,
    commentCount: report.commentCount,
    viewerHasLiked: report.likes.length > 0,
    viewerHasSaved: report.saves.length > 0,
    reporter: {
      id: report.reporter.id,
      displayName: reporterDisplayName,
      departmentOrHall: report.reporter.departmentOrHall,
      ratingAvg: report.reporter.ratingAvg,
      ratingCount: report.reporter.ratingCount,
      initials: getAvatarInitials(reporterDisplayName),
      avatarUrl: report.reporter.avatarUrl ?? null,
      avatarColor: getAvatarTone(report.reporter.id),
    },
    recentComments,
    isOwner: report.reporterId === viewer.userId,
  };
}
