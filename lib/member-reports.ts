import type { IssueCategory, Prisma, ReportStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  fullReportInclude,
  serializeCleaningReport,
  type FullCleaningReport,
} from "@/lib/post-serializer";
import type { CleaningReportItem } from "@/types/campus";

const DEFAULT_LIMIT = 20;
const MIN_LIMIT = 1;
const MAX_LIMIT = 50;
const MAX_CURSOR_LENGTH = 256;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const ISO_UTC_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

const MEMBER_OPEN_STATUSES: ReadonlySet<ReportStatus> = new Set([
  "OPEN",
  "IN_PROGRESS",
  "REOPENED",
]);

export class InvalidCursorError extends Error {
  readonly code = "INVALID_CURSOR" as const;
  readonly status = 400 as const;

  constructor(message = "Invalid pagination cursor.") {
    super(message);
    this.name = "InvalidCursorError";
  }
}

export interface MemberReportCursor {
  createdAt: Date;
  id: string;
}

export interface MemberReportStatusCount {
  status: ReportStatus;
  count: number;
}

export interface MemberReportsRepository {
  findMemberReports(params: {
    reporterId: string;
    category?: IssueCategory;
    zoneId?: string;
    cursor?: MemberReportCursor | null;
    take: number;
  }): Promise<FullCleaningReport[]>;
  countCampusOpen(): Promise<number>;
  countCampusCleanedToday(startOfToday: Date): Promise<number>;
  groupMemberStatusCounts(reporterId: string): Promise<MemberReportStatusCount[]>;
}

export interface MemberReportsStats {
  campusOpenCount: number;
  campusCleanedTodayCount: number;
  myOpenCount: number;
  myCleanedCount: number;
}

export interface GetMemberReportsPageInput {
  userId: string;
  role?: UserRole;
  limit?: number | string | null;
  cursor?: string | null;
  category?: IssueCategory;
  zoneId?: string;
  includeStats?: boolean;
}

export interface GetMemberReportsPageDeps {
  repository?: MemberReportsRepository;
  now?: () => Date;
}

export interface GetMemberReportsPageResult {
  reports: CleaningReportItem[];
  stats: MemberReportsStats | null;
  nextCursor: string | null;
  hasMore: boolean;
}

export function clampMemberReportsLimit(rawLimit?: number | string | null): number {
  if (rawLimit === undefined || rawLimit === null) {
    return DEFAULT_LIMIT;
  }
  if (typeof rawLimit === "string" && rawLimit.trim() === "") {
    return DEFAULT_LIMIT;
  }

  const parsed = typeof rawLimit === "number" ? rawLimit : Number(rawLimit);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_LIMIT;
  }

  return Math.max(MIN_LIMIT, Math.min(MAX_LIMIT, Math.floor(parsed)));
}

export function encodeMemberReportCursor(cursor: {
  createdAt: Date | string;
  id: string;
}): string {
  const date =
    cursor.createdAt instanceof Date
      ? cursor.createdAt
      : new Date(cursor.createdAt);
  if (Number.isNaN(date.getTime()) || !cursor.id) {
    throw new InvalidCursorError("Cannot encode invalid pagination cursor.");
  }

  const payload = JSON.stringify({
    createdAt: date.toISOString(),
    id: cursor.id,
  });

  return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeMemberReportCursor(rawCursor: string): MemberReportCursor {
  if (
    typeof rawCursor !== "string" ||
    rawCursor.length === 0 ||
    rawCursor.length > MAX_CURSOR_LENGTH ||
    !BASE64URL_PATTERN.test(rawCursor)
  ) {
    throw new InvalidCursorError("Invalid pagination cursor.");
  }

  let parsed: unknown;
  try {
    const json = Buffer.from(rawCursor, "base64url").toString("utf8");
    parsed = JSON.parse(json);
  } catch {
    throw new InvalidCursorError("Invalid pagination cursor.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new InvalidCursorError("Invalid pagination cursor.");
  }

  const candidate = parsed as Record<string, unknown>;
  if (
    typeof candidate.id !== "string" ||
    candidate.id.trim().length === 0 ||
    typeof candidate.createdAt !== "string" ||
    !ISO_UTC_PATTERN.test(candidate.createdAt)
  ) {
    throw new InvalidCursorError("Invalid pagination cursor.");
  }

  const createdAt = new Date(candidate.createdAt);
  if (Number.isNaN(createdAt.getTime())) {
    throw new InvalidCursorError("Invalid pagination cursor.");
  }

  return {
    createdAt,
    id: candidate.id,
  };
}

export function createPrismaMemberReportsRepository(
  db: typeof prisma = prisma,
): MemberReportsRepository {
  return {
    async findMemberReports({ reporterId, category, zoneId, cursor, take }) {
      const where: Prisma.CleaningReportWhereInput = {
        reporterId,
        ...(category ? { category } : {}),
        ...(zoneId ? { zoneId } : {}),
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                {
                  createdAt: { equals: cursor.createdAt },
                  id: { lt: cursor.id },
                },
              ],
            }
          : {}),
      };

      return db.cleaningReport.findMany({
        where,
        include: fullReportInclude,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take,
      });
    },

    async countCampusOpen() {
      return db.cleaningReport.count({
        where: {
          isHidden: false,
          status: { in: ["OPEN", "IN_PROGRESS", "REOPENED"] },
        },
      });
    },

    async countCampusCleanedToday(startOfToday: Date) {
      return db.cleaningReport.count({
        where: {
          isHidden: false,
          status: "COMPLETED",
          completedAt: { gte: startOfToday },
        },
      });
    },

    async groupMemberStatusCounts(reporterId: string) {
      const groups = await db.cleaningReport.groupBy({
        by: ["status"],
        where: { reporterId },
        _count: { _all: true },
      });

      return groups.map((group) => ({
        status: group.status,
        count: group._count._all,
      }));
    },
  };
}

export const prismaMemberReportsRepository = createPrismaMemberReportsRepository();

export async function getMemberReportsPage(
  input: GetMemberReportsPageInput,
  deps: GetMemberReportsPageDeps = {},
): Promise<GetMemberReportsPageResult> {
  const repository = deps.repository ?? prismaMemberReportsRepository;
  const now = deps.now ?? (() => new Date());
  const limit = clampMemberReportsLimit(input.limit);
  const decodedCursor = input.cursor
    ? decodeMemberReportCursor(input.cursor)
    : null;
  const includeStats = input.includeStats ?? true;

  const startOfToday = now();
  startOfToday.setHours(0, 0, 0, 0);

  const reportsPromise = repository.findMemberReports({
    reporterId: input.userId,
    category: input.category,
    zoneId: input.zoneId,
    cursor: decodedCursor,
    take: limit + 1,
  });

  const [rows, campusOpenCount, campusCleanedTodayCount, statusGroups] =
    includeStats
      ? await Promise.all([
          reportsPromise,
          repository.countCampusOpen(),
          repository.countCampusCleanedToday(startOfToday),
          repository.groupMemberStatusCounts(input.userId),
        ])
      : [await reportsPromise, 0, 0, []];

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const lastRow = pageRows[pageRows.length - 1];
  const nextCursor =
    hasMore && lastRow
      ? encodeMemberReportCursor({ createdAt: lastRow.createdAt, id: lastRow.id })
      : null;

  const viewerRole = input.role ?? "MEMBER";
  const serializedReports = pageRows.map((report) =>
    serializeCleaningReport(report, { userId: input.userId, role: viewerRole }),
  );

  if (!includeStats) {
    return {
      reports: serializedReports,
      stats: null,
      nextCursor,
      hasMore,
    };
  }

  let myOpenCount = 0;
  let myCleanedCount = 0;
  for (const group of statusGroups) {
    if (MEMBER_OPEN_STATUSES.has(group.status)) {
      myOpenCount += group.count;
    } else if (group.status === "COMPLETED") {
      myCleanedCount += group.count;
    }
  }

  return {
    reports: serializedReports,
    stats: {
      campusOpenCount,
      campusCleanedTodayCount,
      myOpenCount,
      myCleanedCount,
    },
    nextCursor,
    hasMore,
  };
}
