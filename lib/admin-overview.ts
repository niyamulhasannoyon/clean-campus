import { Prisma } from "@prisma/client";
import type {
  AdminOverviewResponse,
  AdminStaffRecord,
  AdminZoneRecord,
  PasswordResetRecord,
  RecentCleanupItem,
  ZoneBreakdownItem,
} from "@/components/admin/admin-types";
import { prisma } from "@/lib/db";
import type { StaffShift, StaffVerificationStatus } from "@/types/auth";
import type { IssueCategory, UrgencyLevel, ZoneType } from "@/types/campus";

export type NumericLike = number | bigint | string | null | undefined;

export interface StaffProfileRow {
  id: string;
  userId: string;
  employeeCode: string | null;
  shift: StaffShift;
  assignedZoneIds: string[];
  verificationStatus: StaffVerificationStatus;
  approvedAt: Date | null;
  createdAt: Date;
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
    createdAt: Date;
  };
}

export interface ZoneWithStatsRow {
  id: string;
  code: string;
  nameEn: string;
  nameBn: string;
  type: string;
  isActive: boolean;
  sortOrder: NumericLike;
  createdAt: Date;
  updatedAt: Date;
  reportCount: NumericLike;
  openCount: NumericLike;
  inProgressCount: NumericLike;
  completedCount: NumericLike;
  avgCleanupMinutes: NumericLike;
}

export interface PasswordResetRow {
  id: string;
  identifier: string;
  status: "PENDING" | "HANDLED";
  createdAt: Date;
}

export interface RecentCleanupRow {
  id: string;
  title: string;
  category: IssueCategory;
  urgency: UrgencyLevel;
  floor: string;
  beforePhotos: string[];
  afterPhotos: string[];
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
  zone: {
    id: string;
    code: string;
    nameEn: string;
    nameBn: string;
  };
  reporter: {
    id: string;
    fullName: string;
    departmentOrHall: string;
  };
  assignedStaff: {
    id: string;
    fullName: string;
    staffProfile: {
      employeeCode: string | null;
    } | null;
  } | null;
}

export interface ReportStatsRow {
  totalReports: NumericLike;
  openReports: NumericLike;
  inProgressReports: NumericLike;
  reopenedReports: NumericLike;
  completedReports: NumericLike;
  completedToday: NumericLike;
  cancelledReports: NumericLike;
  hiddenReports: NumericLike;
  avgCleanupMinutes: NumericLike;
}

export interface CommunityUserStatsRow {
  totalUsers: NumericLike;
  memberCount: NumericLike;
  staffCount: NumericLike;
  suspendedUsers: NumericLike;
  mutedUsers: NumericLike;
  totalComments: NumericLike;
  hiddenComments: NumericLike;
  totalPostLikes: NumericLike;
  totalCommentLikes: NumericLike;
  openContentReports: NumericLike;
}

export interface AdminOverviewRepository {
  findStaffProfiles(): Promise<StaffProfileRow[]>;
  findZonesWithStats(): Promise<ZoneWithStatsRow[]>;
  findPasswordResets(): Promise<PasswordResetRow[]>;
  findRecentCleanups(): Promise<RecentCleanupRow[]>;
  aggregateReportStats(startOfToday: Date): Promise<ReportStatsRow | null>;
  aggregateCommunityAndUserStats(now: Date): Promise<CommunityUserStatsRow | null>;
}

export interface PrismaOverviewClient {
  staffProfile: {
    findMany(args: unknown): Promise<StaffProfileRow[]>;
  };
  passwordResetRequest: {
    findMany(args: unknown): Promise<PasswordResetRow[]>;
  };
  cleaningReport: {
    findMany(args: unknown): Promise<RecentCleanupRow[]>;
  };
  $queryRaw<T = unknown>(query: Prisma.Sql): Promise<T>;
}

export interface GetAdminOverviewOptions {
  repo?: AdminOverviewRepository;
  now?: () => Date;
}

/** Coerces SQL numeric/bigint/null values into safe finite JS integers. */
export function toSafeInt(value: NumericLike): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "bigint") {
    const num = Number(value);
    return Number.isFinite(num) ? Math.trunc(num) : 0;
  }
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? Math.round(num) : 0;
}

/** Computes start of the current local day (00:00:00.000) from the given timestamp. */
export function getStartOfToday(nowDate: Date): Date {
  const startOfToday = new Date(nowDate);
  startOfToday.setHours(0, 0, 0, 0);
  return startOfToday;
}

/** Builds a Prisma-backed repository executing consolidated PostgreSQL FILTER queries. */
export function createPrismaAdminOverviewRepository(
  db: PrismaOverviewClient = prisma as unknown as PrismaOverviewClient,
): AdminOverviewRepository {
  return {
    findStaffProfiles() {
      return db.staffProfile.findMany({
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              email: true,
              departmentOrHall: true,
              studentOrStaffId: true,
              ratingAvg: true,
              ratingCount: true,
              isSuspended: true,
              createdAt: true,
            },
          },
        },
        orderBy: [{ verificationStatus: "asc" }, { createdAt: "desc" }],
      });
    },

    findZonesWithStats() {
      return db.$queryRaw<ZoneWithStatsRow[]>(Prisma.sql`
        SELECT
          z.id,
          z.code,
          z."nameEn",
          z."nameBn",
          z.type::text AS type,
          z."isActive",
          z."sortOrder"::int AS "sortOrder",
          z."createdAt",
          z."updatedAt",
          COUNT(r.id)::int AS "reportCount",
          COUNT(r.id) FILTER (WHERE r.status IN ('OPEN', 'REOPENED'))::int AS "openCount",
          COUNT(r.id) FILTER (WHERE r.status = 'IN_PROGRESS')::int AS "inProgressCount",
          COUNT(r.id) FILTER (WHERE r.status = 'COMPLETED')::int AS "completedCount",
          COALESCE(
            ROUND(
              AVG(
                GREATEST(
                  1,
                  ROUND((EXTRACT(EPOCH FROM (r."completedAt" - r."createdAt")) / 60.0)::numeric)
                )
              ) FILTER (WHERE r.status = 'COMPLETED' AND r."completedAt" IS NOT NULL)
            ),
            0
          )::int AS "avgCleanupMinutes"
        FROM "CampusZone" z
        LEFT JOIN "CleaningReport" r ON r."zoneId" = z.id
        GROUP BY z.id
        ORDER BY z."sortOrder" ASC, z.code ASC
      `);
    },

    findPasswordResets() {
      return db.passwordResetRequest.findMany({
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 50,
      });
    },

    findRecentCleanups() {
      return db.cleaningReport.findMany({
        where: { status: "COMPLETED" },
        take: 10,
        orderBy: { completedAt: "desc" },
        include: {
          zone: {
            select: { id: true, code: true, nameEn: true, nameBn: true },
          },
          reporter: {
            select: { id: true, fullName: true, departmentOrHall: true },
          },
          assignedStaff: {
            select: {
              id: true,
              fullName: true,
              staffProfile: { select: { employeeCode: true } },
            },
          },
        },
      });
    },

    async aggregateReportStats(startOfToday: Date) {
      const rows = await db.$queryRaw<ReportStatsRow[]>(Prisma.sql`
        SELECT
          COUNT(*)::int AS "totalReports",
          COUNT(*) FILTER (WHERE status IN ('OPEN', 'REOPENED'))::int AS "openReports",
          COUNT(*) FILTER (WHERE status = 'IN_PROGRESS')::int AS "inProgressReports",
          COUNT(*) FILTER (WHERE status = 'REOPENED')::int AS "reopenedReports",
          COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS "completedReports",
          COUNT(*) FILTER (WHERE status = 'COMPLETED' AND "completedAt" >= ${startOfToday})::int AS "completedToday",
          COUNT(*) FILTER (WHERE status = 'CANCELLED')::int AS "cancelledReports",
          COUNT(*) FILTER (WHERE "isHidden" = true)::int AS "hiddenReports",
          COALESCE(
            ROUND(
              AVG(
                GREATEST(
                  1,
                  ROUND((EXTRACT(EPOCH FROM ("completedAt" - "createdAt")) / 60.0)::numeric)
                )
              ) FILTER (WHERE status = 'COMPLETED' AND "completedAt" IS NOT NULL)
            ),
            0
          )::int AS "avgCleanupMinutes"
        FROM "CleaningReport"
      `);
      return rows[0] ?? null;
    },

    async aggregateCommunityAndUserStats(nowDate: Date) {
      const rows = await db.$queryRaw<CommunityUserStatsRow[]>(Prisma.sql`
        SELECT
          (SELECT COUNT(*)::int FROM "User") AS "totalUsers",
          (SELECT COUNT(*) FILTER (WHERE role = 'MEMBER')::int FROM "User") AS "memberCount",
          (SELECT COUNT(*) FILTER (WHERE role = 'STAFF')::int FROM "User") AS "staffCount",
          (SELECT COUNT(*) FILTER (WHERE "isSuspended" = true)::int FROM "User") AS "suspendedUsers",
          (SELECT COUNT(*) FILTER (WHERE "commentBannedUntil" > ${nowDate})::int FROM "User") AS "mutedUsers",
          (SELECT COUNT(*)::int FROM "PostComment") AS "totalComments",
          (SELECT COUNT(*) FILTER (WHERE status <> 'VISIBLE')::int FROM "PostComment") AS "hiddenComments",
          (SELECT COUNT(*)::int FROM "PostLike") AS "totalPostLikes",
          (SELECT COUNT(*)::int FROM "CommentLike") AS "totalCommentLikes",
          (SELECT COUNT(*) FILTER (WHERE status = 'OPEN')::int FROM "ContentReport") AS "openContentReports"
      `);
      return rows[0] ?? null;
    },
  };
}

export const defaultAdminOverviewRepository =
  createPrismaAdminOverviewRepository();

function mapStaffRecord(row: StaffProfileRow): AdminStaffRecord {
  return {
    id: row.id,
    userId: row.userId,
    employeeCode: row.employeeCode,
    shift: row.shift,
    assignedZoneIds: row.assignedZoneIds,
    verificationStatus: row.verificationStatus,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    user: {
      ...row.user,
      createdAt: row.user.createdAt.toISOString(),
    },
  };
}

function mapZoneRecord(row: ZoneWithStatsRow): AdminZoneRecord {
  return {
    id: row.id,
    code: row.code,
    nameEn: row.nameEn,
    nameBn: row.nameBn,
    type: row.type as ZoneType,
    isActive: row.isActive,
    sortOrder: toSafeInt(row.sortOrder),
    reportCount: toSafeInt(row.reportCount),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapZoneBreakdownItem(row: ZoneWithStatsRow): ZoneBreakdownItem {
  return {
    zoneId: row.id,
    code: row.code,
    nameEn: row.nameEn,
    nameBn: row.nameBn,
    type: row.type,
    openCount: toSafeInt(row.openCount),
    inProgressCount: toSafeInt(row.inProgressCount),
    completedCount: toSafeInt(row.completedCount),
    avgCleanupMinutes: toSafeInt(row.avgCleanupMinutes),
  };
}

function mapPasswordResetRecord(row: PasswordResetRow): PasswordResetRecord {
  return {
    id: row.id,
    identifier: row.identifier,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapRecentCleanupItem(row: RecentCleanupRow): RecentCleanupItem {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    urgency: row.urgency,
    zoneCode: row.zone.code,
    zoneNameEn: row.zone.nameEn,
    zoneNameBn: row.zone.nameBn,
    floor: row.floor,
    reporterName: row.reporter.fullName,
    staffName: row.assignedStaff?.fullName ?? "Unassigned",
    beforePhotos: row.beforePhotos,
    afterPhotos: row.afterPhotos,
    completedAt: (row.completedAt ?? row.updatedAt).toISOString(),
    cleanupMinutes: row.completedAt
      ? Math.max(
          1,
          Math.round(
            (row.completedAt.getTime() - row.createdAt.getTime()) / 60_000,
          ),
        )
      : null,
  };
}

/** Fetches and assembles the complete AdminOverviewResponse using consolidated SQL aggregations. */
export async function getAdminOverviewData(
  options: GetAdminOverviewOptions = {},
): Promise<AdminOverviewResponse> {
  const repo = options.repo ?? defaultAdminOverviewRepository;
  const nowFn = options.now ?? (() => new Date());
  const currentNow = nowFn();
  const startOfToday = getStartOfToday(currentNow);

  const [
    staffProfiles,
    zonesWithStats,
    passwordResets,
    recentCleanups,
    reportStats,
    communityUserStats,
  ] = await Promise.all([
    repo.findStaffProfiles(),
    repo.findZonesWithStats(),
    repo.findPasswordResets(),
    repo.findRecentCleanups(),
    repo.aggregateReportStats(startOfToday),
    repo.aggregateCommunityAndUserStats(currentNow),
  ]);

  const activeStaff = staffProfiles.filter(
    (s) => s.verificationStatus === "APPROVED" && !s.user.isSuspended,
  ).length;
  const pendingStaff = staffProfiles.filter(
    (s) => s.verificationStatus === "PENDING",
  ).length;
  const pendingResets = passwordResets.filter(
    (r) => r.status === "PENDING",
  ).length;

  return {
    staff: staffProfiles.map(mapStaffRecord),
    zones: zonesWithStats.map(mapZoneRecord),
    passwordResets: passwordResets.map(mapPasswordResetRecord),
    stats: {
      totalReports: toSafeInt(reportStats?.totalReports),
      openReports: toSafeInt(reportStats?.openReports),
      inProgressReports: toSafeInt(reportStats?.inProgressReports),
      reopenedReports: toSafeInt(reportStats?.reopenedReports),
      completedReports: toSafeInt(reportStats?.completedReports),
      completedToday: toSafeInt(reportStats?.completedToday),
      cancelledReports: toSafeInt(reportStats?.cancelledReports),
      hiddenReports: toSafeInt(reportStats?.hiddenReports),
      avgCleanupMinutes: toSafeInt(reportStats?.avgCleanupMinutes),
      totalZones: zonesWithStats.length,
      activeZones: zonesWithStats.filter((z) => z.isActive).length,
      totalUsers: toSafeInt(communityUserStats?.totalUsers),
      memberCount: toSafeInt(communityUserStats?.memberCount),
      staffCount: toSafeInt(communityUserStats?.staffCount),
      activeStaff,
      pendingStaff,
      suspendedUsers: toSafeInt(communityUserStats?.suspendedUsers),
      mutedUsers: toSafeInt(communityUserStats?.mutedUsers),
      pendingResets,
      openContentReports: toSafeInt(communityUserStats?.openContentReports),
      totalComments: toSafeInt(communityUserStats?.totalComments),
      hiddenComments: toSafeInt(communityUserStats?.hiddenComments),
      totalPostLikes: toSafeInt(communityUserStats?.totalPostLikes),
      totalCommentLikes: toSafeInt(communityUserStats?.totalCommentLikes),
    },
    zoneBreakdown: zonesWithStats.map(mapZoneBreakdownItem),
    recentCleanups: recentCleanups.map(mapRecentCleanupItem),
  };
}
