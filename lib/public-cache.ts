import { revalidateTag, unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import { ensureDefaultCampusZones } from "@/lib/default-zones";
import type { CampusZoneItem } from "@/types/campus";
import type { AnonymizedTeaserItem } from "@/types/community";

export const CAMPUS_ZONES_TAG = "campus-zones";
export const HOME_TEASERS_TAG = "home-teasers";

const ACTIVE_ZONES_REVALIDATE_SECONDS = 300;
const HOME_TEASERS_REVALIDATE_SECONDS = 60;
const MAX_HOME_TEASERS = 3;

const ACTIVE_ZONE_SELECT = {
  id: true,
  code: true,
  nameEn: true,
  nameBn: true,
  type: true,
  isActive: true,
  sortOrder: true,
} as const;

export interface CacheOptions {
  revalidate?: number | false;
  tags?: string[];
}

export type CacheWrapper = <TResult>(
  cb: () => Promise<TResult>,
  keyParts?: string[],
  options?: CacheOptions,
) => () => Promise<TResult>;

export interface PublicCacheDeps {
  cache?: CacheWrapper;
  revalidateTag?: (tag: string) => void;
  fetchActiveZones?: () => Promise<CampusZoneItem[]>;
  ensureDefaultZones?: () => Promise<boolean>;
  fetchHomeTeasers?: () => Promise<AnonymizedTeaserItem[]>;
}

export interface PublicCacheService {
  getCachedActiveZones: () => Promise<CampusZoneItem[]>;
  getCachedHomeTeasers: () => Promise<AnonymizedTeaserItem[]>;
  invalidateCampusZonesCache: () => void;
  invalidateHomeTeasersCache: () => void;
}

async function defaultFetchActiveZones(): Promise<CampusZoneItem[]> {
  return prisma.campusZone.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
    select: ACTIVE_ZONE_SELECT,
  });
}

async function defaultFetchHomeTeasers(): Promise<AnonymizedTeaserItem[]> {
  const rawReports = await prisma.cleaningReport.findMany({
    where: {
      status: { in: ["OPEN", "IN_PROGRESS", "REOPENED"] },
      isHidden: false,
      reporter: { isSuspended: false },
    },
    select: {
      id: true,
      category: true,
      urgency: true,
      title: true,
      floor: true,
      status: true,
      likeCount: true,
      commentCount: true,
      createdAt: true,
      zone: {
        select: {
          code: true,
          nameEn: true,
          nameBn: true,
        },
      },
    },
    orderBy: [{ urgency: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    take: MAX_HOME_TEASERS,
  });

  return rawReports.map((report) => ({
    id: report.id,
    category: report.category,
    urgency: report.urgency,
    title: report.title,
    zoneCode: report.zone.code,
    zoneNameEn: report.zone.nameEn,
    zoneNameBn: report.zone.nameBn,
    floor: report.floor,
    status: report.status,
    likeCount: report.likeCount,
    commentCount: report.commentCount,
    createdAt: report.createdAt.toISOString(),
  }));
}

function serializeZone(zone: CampusZoneItem): CampusZoneItem {
  return {
    id: zone.id,
    code: zone.code,
    nameEn: zone.nameEn,
    nameBn: zone.nameBn,
    type: zone.type,
    isActive: zone.isActive,
    sortOrder: zone.sortOrder,
  };
}

function serializeTeaser(item: AnonymizedTeaserItem): AnonymizedTeaserItem {
  const rawCreatedAt: unknown = item.createdAt;
  const createdAt =
    rawCreatedAt instanceof Date
      ? rawCreatedAt.toISOString()
      : typeof rawCreatedAt === "string"
        ? rawCreatedAt
        : new Date(String(rawCreatedAt)).toISOString();

  return {
    id: item.id,
    category: item.category,
    urgency: item.urgency,
    title: item.title,
    zoneCode: item.zoneCode,
    zoneNameEn: item.zoneNameEn,
    zoneNameBn: item.zoneNameBn,
    floor: item.floor,
    status: item.status,
    likeCount: item.likeCount,
    commentCount: item.commentCount,
    createdAt,
  };
}

/**
 * Builds a testable public read-cache service with injectable cache, invalidation,
 * and database fetch adapters.
 */
export function createPublicCache(
  deps: PublicCacheDeps = {},
): PublicCacheService {
  const cache: CacheWrapper = deps.cache ?? unstable_cache;
  const invalidateTag = deps.revalidateTag ?? revalidateTag;
  const fetchActiveZones = deps.fetchActiveZones ?? defaultFetchActiveZones;
  const ensureDefaultZones = deps.ensureDefaultZones ?? ensureDefaultCampusZones;
  const fetchHomeTeasers = deps.fetchHomeTeasers ?? defaultFetchHomeTeasers;

  const getCachedActiveZones = cache(
    async (): Promise<CampusZoneItem[]> => {
      let zones = await fetchActiveZones();

      if (zones.length === 0) {
        const seeded = await ensureDefaultZones();
        if (seeded) {
          zones = await fetchActiveZones();
        }
      }

      return zones.map(serializeZone);
    },
    [CAMPUS_ZONES_TAG],
    {
      revalidate: ACTIVE_ZONES_REVALIDATE_SECONDS,
      tags: [CAMPUS_ZONES_TAG],
    },
  );

  const getCachedHomeTeasers = cache(
    async (): Promise<AnonymizedTeaserItem[]> => {
      const teasers = await fetchHomeTeasers();
      return teasers.slice(0, MAX_HOME_TEASERS).map(serializeTeaser);
    },
    [HOME_TEASERS_TAG],
    {
      revalidate: HOME_TEASERS_REVALIDATE_SECONDS,
      tags: [HOME_TEASERS_TAG],
    },
  );

  const safeRevalidate = (tag: string): void => {
    try {
      invalidateTag(tag);
    } catch {
      // Safe no-op when invoked outside a Next.js request lifecycle (e.g., CLI scripts or unit tests)
    }
  };

  return {
    getCachedActiveZones,
    getCachedHomeTeasers,
    invalidateCampusZonesCache: () => safeRevalidate(CAMPUS_ZONES_TAG),
    invalidateHomeTeasersCache: () => safeRevalidate(HOME_TEASERS_TAG),
  };
}

const defaultPublicCache = createPublicCache();

export const getCachedActiveZones = defaultPublicCache.getCachedActiveZones;
export const getCachedHomeTeasers = defaultPublicCache.getCachedHomeTeasers;
export const invalidateCampusZonesCache =
  defaultPublicCache.invalidateCampusZonesCache;
export const invalidateHomeTeasersCache =
  defaultPublicCache.invalidateHomeTeasersCache;
