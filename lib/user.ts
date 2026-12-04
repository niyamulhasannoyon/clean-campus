import type { Prisma } from "@prisma/client";
import type { User } from "@/types/auth";

export type UserWithStaff = Prisma.UserGetPayload<{
  include: { staffProfile: true };
}>;

export function toPublicUser(user: UserWithStaff): User {
  return {
    id: user.id,
    fullName: user.fullName,
    phone: user.phone,
    email: user.email,
    avatarUrl: user.avatarUrl ?? null,
    departmentOrHall: user.departmentOrHall,
    studentOrStaffId: user.studentOrStaffId ?? null,
    role: user.role,
    ratingAvg: user.ratingAvg,
    ratingCount: user.ratingCount,
    isSuspended: user.isSuspended,
    commentBannedUntil: user.commentBannedUntil
      ? user.commentBannedUntil.toISOString()
      : null,
    staffProfile: user.staffProfile
      ? {
          employeeCode: user.staffProfile.employeeCode ?? null,
          shift: user.staffProfile.shift,
          assignedZoneIds: user.staffProfile.assignedZoneIds,
          verificationStatus: user.staffProfile.verificationStatus,
          approvedAt: user.staffProfile.approvedAt
            ? user.staffProfile.approvedAt.toISOString()
            : null,
        }
      : null,
  };
}
