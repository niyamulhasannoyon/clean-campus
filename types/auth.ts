export type UserRole = "MEMBER" | "STAFF" | "ADMIN";
export type StaffVerificationStatus = "PENDING" | "APPROVED" | "SUSPENDED";
export type StaffShift = "MORNING" | "AFTERNOON" | "FULL_DAY";

export interface StaffProfile {
  employeeCode?: string | null;
  shift: StaffShift;
  assignedZoneIds: string[];
  verificationStatus: StaffVerificationStatus;
  approvedAt?: string | null;
}

export interface User {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  avatarUrl?: string | null;
  departmentOrHall: string;
  studentOrStaffId?: string | null;
  role: UserRole;
  ratingAvg: number;
  ratingCount: number;
  isSuspended?: boolean;
  commentBannedUntil?: string | null;
  staffProfile?: StaffProfile | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export interface AuthResponse {
  user: User;
  token: string;
}
