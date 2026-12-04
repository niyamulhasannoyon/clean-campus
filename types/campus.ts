import type { StaffShift, StaffVerificationStatus } from "@/types/auth";

export type IssueCategory =
  | "GENERAL_WASTE"
  | "PLASTIC_BOTTLES"
  | "FOOD_WASTE"
  | "OVERFLOWING_BIN"
  | "WASHROOM_HYGIENE"
  | "LIQUID_SPILL"
  | "OTHER";

export type UrgencyLevel = "LOW" | "NORMAL" | "URGENT";

export type ReportStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "REOPENED"
  | "CANCELLED";

export type ZoneType = "HALL" | "ACADEMIC" | "ADMINISTRATION" | "COMMON";

export interface CampusZoneItem {
  id: string;
  code: string;
  nameEn: string;
  nameBn: string;
  type: ZoneType;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PartySummary {
  id: string;
  fullName: string;
  phone: string;
  departmentOrHall: string;
  ratingAvg: number;
  ratingCount: number;
  employeeCode?: string | null;
  shift?: StaffShift | null;
  verificationStatus?: StaffVerificationStatus | null;
}

export interface RatingItem {
  id: string;
  postId: string;
  fromUserId: string;
  toUserId: string;
  score: number;
  comment: string | null;
  createdAt: string;
}

export interface CleaningReportItem {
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
  status: ReportStatus;
  assignedStaffId: string | null;
  acceptedAt: string | null;
  afterPhotos: string[];
  completionNote: string | null;
  completedAt: string | null;
  reopenReason: string | null;
  likeCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  reporter?: PartySummary;
  assignedStaff?: PartySummary | null;
  ratings: RatingItem[];
}
