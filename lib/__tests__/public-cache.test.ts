import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CAMPUS_ZONES_TAG,
  type CacheWrapper,
  createPublicCache,
  HOME_TEASERS_TAG,
} from "@/lib/public-cache";
import type { CampusZoneItem } from "@/types/campus";
import type { AnonymizedTeaserItem } from "@/types/community";

const mockGetCachedActiveZones = vi.fn<() => Promise<CampusZoneItem[]>>();
const mockGetCachedHomeTeasers = vi.fn<() => Promise<AnonymizedTeaserItem[]>>();
const mockInvalidateCampusZonesCache = vi.fn<() => void>();
const mockInvalidateHomeTeasersCache = vi.fn<() => void>();

vi.mock("@/lib/public-cache", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/public-cache")>();
  return {
    ...actual,
    getCachedActiveZones: () => mockGetCachedActiveZones(),
    getCachedHomeTeasers: () => mockGetCachedHomeTeasers(),
    invalidateCampusZonesCache: () => mockInvalidateCampusZonesCache(),
    invalidateHomeTeasersCache: () => mockInvalidateHomeTeasersCache(),
  };
});

const mockAuthenticateRequest = vi.fn();
const mockZoneFindUnique = vi.fn();
const mockZoneUpdate = vi.fn();
const mockAuditLogCreate = vi.fn();
const mockTransaction = vi.fn();
const mockPublishRealtimeEvent = vi.fn();

vi.mock("@/lib/server-auth", () => ({
  authenticateRequest: (...args: unknown[]) => mockAuthenticateRequest(...args),
  getAuthenticatedServerUser: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    campusZone: {
      findUnique: (...args: unknown[]) => mockZoneFindUnique(...args),
    },
    $transaction: (...args: unknown[]) => mockTransaction(...args),
  },
}));

vi.mock("@/lib/realtime-bus", () => ({
  publishRealtimeEvent: (...args: unknown[]) =>
    mockPublishRealtimeEvent(...args),
}));

function createInMemoryNextCache() {
  const store = new Map<string, { value: unknown; tags: string[] }>();

  const cache: CacheWrapper = (fn, keyParts = [], options = {}) => {
    const key = keyParts.join(":");
    const tags = options.tags ?? [];

    return async (...args) => {
      const existing = store.get(key);
      if (existing) {
        return JSON.parse(JSON.stringify(existing.value));
      }

      const result = await fn(...args);
      const serialized = JSON.parse(JSON.stringify(result));
      store.set(key, { value: serialized, tags });
      return JSON.parse(JSON.stringify(serialized));
    };
  };

  const revalidateTag = vi.fn((tag: string) => {
    for (const [key, entry] of store.entries()) {
      if (entry.tags.includes(tag)) {
        store.delete(key);
      }
    }
  });

  return { cache, revalidateTag, store };
}

const SAMPLE_ZONES: CampusZoneItem[] = [
  {
    id: "zone-1",
    code: "AC-1",
    nameEn: "Academic Building 1",
    nameBn: "একাডেমিক ভবন ১",
    type: "ACADEMIC",
    isActive: true,
    sortOrder: 1,
  },
  {
    id: "zone-2",
    code: "LIBRARY",
    nameEn: "Central Library",
    nameBn: "কেন্দ্রীয় লাইব্রেরি",
    type: "COMMON",
    isActive: true,
    sortOrder: 2,
  },
];

describe("public-cache", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reuses cached zones and teasers across repeated reads and refreshes after tag invalidation", async () => {
    const { cache, revalidateTag } = createInMemoryNextCache();

    let zonesDbCalls = 0;
    let currentZones: CampusZoneItem[] = [...SAMPLE_ZONES];

    let teasersDbCalls = 0;
    const currentTeasers: AnonymizedTeaserItem[] = [
      {
        id: "rep-1",
        category: "GENERAL_WASTE",
        urgency: "URGENT",
        title: "Overflowing bin near lobby",
        zoneCode: "AC-1",
        zoneNameEn: "Academic Building 1",
        zoneNameBn: "একাডেমিক ভবন ১",
        floor: "Ground Floor",
        status: "OPEN",
        likeCount: 4,
        commentCount: 1,
        createdAt: "2026-12-08T09:00:00.000Z",
      },
    ];

    const service = createPublicCache({
      cache,
      revalidateTag,
      fetchActiveZones: async () => {
        zonesDbCalls += 1;
        return currentZones;
      },
      ensureDefaultZones: async () => false,
      fetchHomeTeasers: async () => {
        teasersDbCalls += 1;
        return currentTeasers;
      },
    });

    const firstZones = await service.getCachedActiveZones();
    const callsAfterInitialRead = zonesDbCalls;
    const secondZones = await service.getCachedActiveZones();
    const callsAfterCachedRead = zonesDbCalls;

    expect(firstZones).toEqual(SAMPLE_ZONES);
    expect(secondZones).toEqual(SAMPLE_ZONES);
    expect(callsAfterInitialRead).toBe(1);
    expect(callsAfterCachedRead).toBe(1);

    currentZones = [
      ...SAMPLE_ZONES,
      {
        id: "zone-3",
        code: "CANTEEN",
        nameEn: "Campus Canteen",
        nameBn: "ক্যাম্পাস ক্যান্টিন",
        type: "COMMON",
        isActive: true,
        sortOrder: 3,
      },
    ];

    service.invalidateCampusZonesCache();
    expect(revalidateTag).toHaveBeenCalledWith(CAMPUS_ZONES_TAG);

    const refreshedZones = await service.getCachedActiveZones();
    const callsAfterInvalidation = zonesDbCalls;

    expect(refreshedZones).toHaveLength(3);
    expect(refreshedZones[2]?.code).toBe("CANTEEN");
    expect(callsAfterInvalidation).toBe(2);

    const firstTeasers = await service.getCachedHomeTeasers();
    const secondTeasers = await service.getCachedHomeTeasers();
    expect(firstTeasers).toEqual(currentTeasers);
    expect(secondTeasers).toEqual(currentTeasers);
    expect(teasersDbCalls).toBe(1);

    service.invalidateHomeTeasersCache();
    expect(revalidateTag).toHaveBeenCalledWith(HOME_TEASERS_TAG);
    await service.getCachedHomeTeasers();
    expect(teasersDbCalls).toBe(2);

    console.info(
      `[public-cache] zones DB calls: initial=${callsAfterInitialRead}, cached=${callsAfterCachedRead}, postInvalidation=${callsAfterInvalidation}`,
    );
  });

  it("seeds default campus zones when DB is empty and caches the seeded result", async () => {
    const { cache, revalidateTag } = createInMemoryNextCache();

    let seeded = false;
    let fetchCalls = 0;
    let ensureCalls = 0;

    const service = createPublicCache({
      cache,
      revalidateTag,
      fetchActiveZones: async () => {
        fetchCalls += 1;
        return seeded ? SAMPLE_ZONES : [];
      },
      ensureDefaultZones: async () => {
        ensureCalls += 1;
        seeded = true;
        return true;
      },
      fetchHomeTeasers: async () => [],
    });

    const first = await service.getCachedActiveZones();
    const second = await service.getCachedActiveZones();

    expect(first).toEqual(SAMPLE_ZONES);
    expect(second).toEqual(SAMPLE_ZONES);
    expect(ensureCalls).toBe(1);
    expect(fetchCalls).toBe(2);
  });

  it("does not cache transient DB errors and recovers cleanly on the next retry", async () => {
    const { cache, revalidateTag } = createInMemoryNextCache();

    let attempt = 0;
    const service = createPublicCache({
      cache,
      revalidateTag,
      fetchActiveZones: async () => {
        attempt += 1;
        if (attempt === 1) {
          throw new Error("ECONNREFUSED");
        }
        return SAMPLE_ZONES;
      },
      ensureDefaultZones: async () => false,
      fetchHomeTeasers: async () => [],
    });

    await expect(service.getCachedActiveZones()).rejects.toThrow("ECONNREFUSED");

    const recovered = await service.getCachedActiveZones();
    expect(recovered).toEqual(SAMPLE_ZONES);
    expect(attempt).toBe(2);
  });

  it("degrades safely when invalidation is called outside a Next.js request lifecycle", () => {
    const { cache } = createInMemoryNextCache();
    const throwingRevalidate = vi.fn(() => {
      throw new Error("Invariant: static generation store missing");
    });

    const service = createPublicCache({
      cache,
      revalidateTag: throwingRevalidate,
      fetchActiveZones: async () => SAMPLE_ZONES,
      ensureDefaultZones: async () => false,
      fetchHomeTeasers: async () => [],
    });

    expect(() => service.invalidateCampusZonesCache()).not.toThrow();
    expect(() => service.invalidateHomeTeasersCache()).not.toThrow();
    expect(throwingRevalidate).toHaveBeenCalledTimes(2);
  });

  it("caps teasers at 3 items, serializes createdAt to ISO strings, and strips any reporter PII", async () => {
    const { cache, revalidateTag } = createInMemoryNextCache();

    const dirtyRows = [1, 2, 3, 4].map((index) => ({
      id: `rep-${index}`,
      category: "GENERAL_WASTE" as const,
      urgency: "NORMAL" as const,
      title: `Issue ${index}`,
      zoneCode: "AC-1",
      zoneNameEn: "Academic Building 1",
      zoneNameBn: "একাডেমিক ভবন ১",
      floor: `Floor ${index}`,
      status: "OPEN" as const,
      likeCount: index,
      commentCount: 0,
      createdAt: new Date(`2026-12-0${index}T10:00:00.000Z`) as unknown as string,
      reporterId: `user-${index}`,
      reporterPhone: "01700000000",
      reporterEmail: "student@example.com",
      reporterName: "Private Student",
    }));

    const service = createPublicCache({
      cache,
      revalidateTag,
      fetchActiveZones: async () => SAMPLE_ZONES,
      ensureDefaultZones: async () => false,
      fetchHomeTeasers: async () => dirtyRows,
    });

    const teasers = await service.getCachedHomeTeasers();

    expect(teasers).toHaveLength(3);
    for (const teaser of teasers) {
      expect(typeof teaser.createdAt).toBe("string");
      expect(teaser.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(teaser).not.toHaveProperty("reporterId");
      expect(teaser).not.toHaveProperty("reporterPhone");
      expect(teaser).not.toHaveProperty("reporterEmail");
      expect(teaser).not.toHaveProperty("reporterName");
      expect(Object.keys(teaser).sort()).toEqual([
        "category",
        "commentCount",
        "createdAt",
        "floor",
        "id",
        "likeCount",
        "status",
        "title",
        "urgency",
        "zoneCode",
        "zoneNameBn",
        "zoneNameEn",
      ]);
    }
  });

  it("sets CDN-safe Cache-Control headers on GET /api/zones 200 and no-store on 500", async () => {
    const { GET } = await import("@/app/api/zones/route");

    mockGetCachedActiveZones.mockResolvedValueOnce(SAMPLE_ZONES);
    const okResponse = await GET();
    const okJson = await okResponse.json();

    expect(okResponse.status).toBe(200);
    expect(okJson).toEqual({
      success: true,
      data: { zones: SAMPLE_ZONES },
    });
    expect(okResponse.headers.get("Cache-Control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    expect(okResponse.headers.get("X-Content-Type-Options")).toBe("nosniff");

    mockGetCachedActiveZones.mockRejectedValueOnce(new Error("DB timeout"));
    const errResponse = await GET();
    const errJson = await errResponse.json();

    expect(errResponse.status).toBe(500);
    expect(errJson.success).toBe(false);
    expect(errJson.error.code).toBe("ZONES_FETCH_FAILED");
    expect(errResponse.headers.get("Cache-Control")).toBe("no-store");
  });

  it("invalidates campus-zones cache after PATCH /api/admin/zones/[id] commits", async () => {
    const { PATCH } = await import("@/app/api/admin/zones/[id]/route");

    mockAuthenticateRequest.mockResolvedValueOnce({
      user: { id: "admin-1", role: "ADMIN" },
    });
    mockZoneFindUnique.mockResolvedValueOnce({
      id: "zone-1",
      code: "AC-1",
      nameEn: "Academic Building 1",
    });

    const now = new Date("2026-12-08T12:00:00.000Z");
    mockTransaction.mockImplementationOnce(async (callback) => {
      const tx = {
        campusZone: {
          update: mockZoneUpdate.mockResolvedValueOnce({
            id: "zone-1",
            code: "AC-1",
            nameEn: "Academic Building 1 Updated",
            nameBn: "একাডেমিক ভবন ১",
            type: "ACADEMIC",
            isActive: true,
            sortOrder: 1,
            createdAt: now,
            updatedAt: now,
            _count: { reports: 2 },
          }),
        },
        adminAuditLog: {
          create: mockAuditLogCreate.mockResolvedValueOnce({ id: "audit-1" }),
        },
      };
      return callback(tx);
    });

    const request = new Request("http://localhost:3000/api/admin/zones/zone-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nameEn: "Academic Building 1 Updated" }),
    });

    const response = await PATCH(request as never, {
      params: Promise.resolve({ id: "zone-1" }),
    });

    expect(response.status).toBe(200);
    expect(mockInvalidateCampusZonesCache).toHaveBeenCalledTimes(1);
    expect(mockPublishRealtimeEvent).toHaveBeenCalledWith({
      type: "admin:updated",
      payload: { scope: "zones" },
    });
  });
});
