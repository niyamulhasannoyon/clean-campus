import type { UserRole } from "@/types/auth";
import type {
  CampusZoneItem,
  IssueCategory,
  ReportStatus,
  UrgencyLevel,
} from "@/types/campus";

export type FeedSort = "newest" | "urgent" | "engaged";
export type FeedStatusFilter = "ALL" | "OPEN" | "IN_PROGRESS" | "COMPLETED";
export type CommentSort = "newest" | "top";
export type CommentStatus = "VISIBLE" | "HIDDEN" | "DELETED";
export type ReportTargetType = "POST" | "COMMENT";
export type ReportReason =
  | "SPAM"
  | "CONTACT_LEAK"
  | "INAPPROPRIATE"
  | "FRAUD_OR_SCAM"
  | "HARASSMENT"
  | "MISLEADING"
  | "OTHER";
export type ContentReportStatus = "OPEN" | "DISMISSED" | "ACTIONED";
export type NotificationType =
  | "REPORT_ACCEPTED"
  | "REPORT_COMPLETED"
  | "REPORT_REOPENED"
  | "POST_LIKED"
  | "COMMENT_ADDED"
  | "COMMENT_REPLIED"
  | "STAFF_APPROVED"
  | "URGENT_ZONE_REPORT"
  | "MODERATION_WARNING";

export interface CommunityReporterSummary {
  id: string;
  displayName: string;
  departmentOrHall: string;
  ratingAvg: number;
  ratingCount: number;
  initials: string;
  avatarUrl?: string | null;
  avatarColor: { bg: string; text: string };
}

export interface CommunityCommentAuthor {
  id: string;
  displayName: string;
  role: UserRole;
  isApprovedStaff: boolean;
  employeeCode: string | null;
  initials: string;
  avatarUrl?: string | null;
  avatarColor: { bg: string; text: string };
}

export interface CommunityPostLiker extends CommunityCommentAuthor {
  likedAt: string;
}

export interface CommunityCommentItem {
  id: string;
  postId: string;
  parentId: string | null;
  body: string;
  status: CommentStatus;
  likeCount: number;
  viewerHasLiked: boolean;
  createdAt: string;
  editedAt: string | null;
  replyCount: number;
  replies?: CommunityCommentItem[];
  author: CommunityCommentAuthor;
  canEdit: boolean;
  canDelete: boolean;
}

export interface CommunityPostItem {
  id: string;
  reporterId: string;
  zoneId: string;
  zone: CampusZoneItem;
  floor: string;
  spotDetail: string;
  category: IssueCategory;
  urgency: UrgencyLevel;
  title: string;
  description: string;
  beforePhotos: string[];
  afterPhotos: string[];
  status: ReportStatus;
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  acceptedAt: string | null;
  completedAt: string | null;
  completionNote: string | null;
  reopenReason: string | null;
  createdAt: string;
  updatedAt: string;
  likeCount: number;
  commentCount: number;
  viewerHasLiked: boolean;
  viewerHasSaved: boolean;
  reporter: CommunityReporterSummary;
  recentComments: CommunityCommentItem[];
  isOwner: boolean;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  postId: string | null;
  commentId: string | null;
  readAt: string | null;
  createdAt: string;
  actorDisplayName: string | null;
  postTitle: string | null;
}

export interface ContentReportItem {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  note: string | null;
  status: ContentReportStatus;
  createdAt: string;
  updatedAt: string;
  reporter: {
    id: string;
    fullName: string;
    role: UserRole;
  };
  targetPreview: {
    exists: boolean;
    postId: string | null;
    titleOrSnippet: string;
    authorId: string | null;
    authorName: string | null;
    authorSuspended: boolean;
    isHidden: boolean;
  };
}

export interface AnonymizedTeaserItem {
  id: string;
  category: IssueCategory;
  urgency: UrgencyLevel;
  title: string;
  zoneCode: string;
  zoneNameEn: string;
  zoneNameBn: string;
  floor: string;
  status: ReportStatus;
  likeCount: number;
  commentCount: number;
  createdAt: string;
}
