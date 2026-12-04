import type { StaffShift, StaffVerificationStatus, UserRole } from "@/types/auth";
import type {
  IssueCategory,
  ReportStatus,
  UrgencyLevel,
  ZoneType,
} from "@/types/campus";

export type AdminSection =
  | "overview"
  | "staff"
  | "zones"
  | "cleaningReports"
  | "community"
  | "reports"
  | "resets"
  | "users"
  | "audit";

export interface AdminStaffRecord {
  id: string;
  userId: string;
  employeeCode: string | null;
  shift: StaffShift;
  assignedZoneIds: string[];
  verificationStatus: StaffVerificationStatus;
  approvedAt: string | null;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    phone: string;
    email: string;
    departmentOrHall: string;
    studentOrStaffId: string | null;
    ratingAvg: number;
    ratingCount: number;
    isSuspended: boolean;
    createdAt: string;
  };
}

export interface AdminZoneRecord {
  id: string;
  code: string;
  nameEn: string;
  nameBn: string;
  type: ZoneType;
  isActive: boolean;
  sortOrder: number;
  reportCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PasswordResetRecord {
  id: string;
  identifier: string;
  status: "PENDING" | "HANDLED";
  createdAt: string;
}

export interface AdminStats {
  totalReports: number;
  openReports: number;
  inProgressReports: number;
  reopenedReports: number;
  completedReports: number;
  completedToday: number;
  cancelledReports: number;
  hiddenReports: number;
  avgCleanupMinutes: number;
  totalZones: number;
  activeZones: number;
  totalUsers: number;
  memberCount: number;
  staffCount: number;
  activeStaff: number;
  pendingStaff: number;
  suspendedUsers: number;
  mutedUsers: number;
  pendingResets: number;
  openContentReports: number;
  totalComments: number;
  hiddenComments: number;
  totalPostLikes: number;
  totalCommentLikes: number;
}

export interface ZoneBreakdownItem {
  zoneId: string;
  code: string;
  nameEn: string;
  nameBn: string;
  type: string;
  openCount: number;
  inProgressCount: number;
  completedCount: number;
  avgCleanupMinutes: number;
}

export interface RecentCleanupItem {
  id: string;
  title: string;
  category: IssueCategory;
  urgency: UrgencyLevel;
  zoneCode: string;
  zoneNameEn: string;
  zoneNameBn: string;
  floor: string;
  reporterName: string;
  staffName: string;
  beforePhotos: string[];
  afterPhotos: string[];
  completedAt: string;
  cleanupMinutes: number | null;
}

export interface AdminOverviewResponse {
  staff: AdminStaffRecord[];
  zones: AdminZoneRecord[];
  passwordResets: PasswordResetRecord[];
  stats: AdminStats;
  zoneBreakdown: ZoneBreakdownItem[];
  recentCleanups: RecentCleanupItem[];
}

export interface AdminCleaningReportRecord {
  id: string;
  title: string;
  description: string;
  category: IssueCategory;
  urgency: UrgencyLevel;
  floor: string;
  spotDetail: string;
  status: ReportStatus;
  isHidden: boolean;
  likeCount: number;
  commentCount: number;
  saveCount: number;
  ratingCount: number;
  beforePhotos: string[];
  afterPhotos: string[];
  completionNote: string | null;
  reopenReason: string | null;
  acceptedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  zone: {
    id: string;
    code: string;
    nameEn: string;
    nameBn: string;
    type: ZoneType;
  };
  reporter: {
    id: string;
    fullName: string;
    phone: string;
    departmentOrHall: string;
  };
  assignedStaff: {
    id: string;
    fullName: string;
    phone: string;
    staffProfile: {
      employeeCode: string | null;
      shift: StaffShift;
    } | null;
  } | null;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminUserRecord {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  departmentOrHall: string;
  studentOrStaffId: string | null;
  role: UserRole;
  ratingAvg: number;
  ratingCount: number;
  isSuspended?: boolean;
  commentBannedUntil?: string | null;
  createdAt: string;
  staffProfile: {
    id: string;
    employeeCode: string | null;
    shift: StaffShift;
    assignedZoneIds: string[];
    verificationStatus: StaffVerificationStatus;
  } | null;
  _count: {
    reportedIssues: number;
    assignedCleanups: number;
    postComments?: number;
    postLikes?: number;
  };
}

export interface AdminUserDetail {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  avatarUrl: string | null;
  departmentOrHall: string;
  studentOrStaffId: string | null;
  role: UserRole;
  ratingAvg: number;
  ratingCount: number;
  isSuspended: boolean;
  commentBannedUntil: string | null;
  createdAt: string;
  updatedAt: string;
  staffProfile: {
    id: string;
    employeeCode: string | null;
    shift: StaffShift;
    assignedZoneIds: string[];
    verificationStatus: StaffVerificationStatus;
    approvedAt: string | null;
  } | null;
  counts: {
    reportedIssues: number;
    assignedCleanups: number;
    postComments: number;
    postLikes: number;
    commentLikes: number;
    postSaves: number;
    contentReports: number;
    ratingsGiven: number;
    ratingsReceived: number;
  };
  recentReports: Array<{
    id: string;
    title: string;
    category: IssueCategory;
    urgency: UrgencyLevel;
    status: ReportStatus;
    isHidden: boolean;
    likeCount: number;
    commentCount: number;
    createdAt: string;
    zone: { code: string; nameEn: string };
  }>;
  recentCleanups: Array<{
    id: string;
    title: string;
    status: ReportStatus;
    urgency: UrgencyLevel;
    completedAt: string | null;
    createdAt: string;
    zone: { code: string; nameEn: string };
  }>;
  recentComments: Array<{
    id: string;
    body: string;
    status: "VISIBLE" | "HIDDEN" | "DELETED";
    likeCount: number;
    createdAt: string;
    post: { id: string; title: string };
  }>;
  recentLikes: Array<{
    id: string;
    createdAt: string;
    post: { id: string; title: string };
  }>;
}

export interface AdminCommentRecord {
  id: string;
  postId: string;
  parentId: string | null;
  body: string;
  status: "VISIBLE" | "HIDDEN" | "DELETED";
  likeCount: number;
  replyCount: number;
  editedAt: string | null;
  createdAt: string;
  author: {
    id: string;
    fullName: string;
    phone: string;
    role: UserRole;
    isSuspended: boolean;
    commentBannedUntil: string | null;
  };
  post: {
    id: string;
    title: string;
    category: IssueCategory;
    isHidden: boolean;
  };
}

export interface AdminLikeRecord {
  id: string;
  type: "POST" | "COMMENT";
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    phone: string;
    role: UserRole;
  };
  target: {
    id: string;
    postId: string;
    label: string;
  };
}

export interface AdminAuditLogRecord {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  meta: Record<string, unknown> | null;
  createdAt: string;
  admin: {
    id: string;
    fullName: string;
    email: string;
  };
}
