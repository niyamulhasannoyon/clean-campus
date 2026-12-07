import type { ZoneType } from "@prisma/client";
import { prisma } from "@/lib/db";

export interface DefaultCampusZoneSeed {
  code: string;
  nameEn: string;
  nameBn: string;
  type: ZoneType;
  sortOrder: number;
}

export const DEFAULT_CAMPUS_ZONES: readonly DefaultCampusZoneSeed[] = [
  {
    code: "AC-1",
    nameEn: "Academic Building 1",
    nameBn: "একাডেমিক ভবন ১",
    type: "ACADEMIC",
    sortOrder: 1,
  },
  {
    code: "AC-2",
    nameEn: "Academic Building 2",
    nameBn: "একাডেমিক ভবন ২",
    type: "ACADEMIC",
    sortOrder: 2,
  },
  {
    code: "AC-3",
    nameEn: "Academic Building 3",
    nameBn: "একাডেমিক ভবন ৩",
    type: "ACADEMIC",
    sortOrder: 3,
  },
  {
    code: "AD",
    nameEn: "Administration Building",
    nameBn: "প্রশাসনিক ভবন",
    type: "ADMINISTRATION",
    sortOrder: 4,
  },
  {
    code: "HALL-M1",
    nameEn: "Male Hall 1",
    nameBn: "ছাত্র হল ১",
    type: "HALL",
    sortOrder: 5,
  },
  {
    code: "HALL-M2",
    nameEn: "Male Hall 2",
    nameBn: "ছাত্র হল ২",
    type: "HALL",
    sortOrder: 6,
  },
  {
    code: "HALL-F1",
    nameEn: "Female Hall 1",
    nameBn: "ছাত্রী হল ১",
    type: "HALL",
    sortOrder: 7,
  },
  {
    code: "CANTEEN",
    nameEn: "Campus Canteen",
    nameBn: "ক্যাম্পাস ক্যান্টিন",
    type: "COMMON",
    sortOrder: 8,
  },
  {
    code: "LIBRARY",
    nameEn: "Central Library",
    nameBn: "কেন্দ্রীয় লাইব্রেরি",
    type: "COMMON",
    sortOrder: 9,
  },
  {
    code: "GROUND",
    nameEn: "Campus Ground & Main Gate",
    nameBn: "মাঠ ও প্রধান ফটক",
    type: "COMMON",
    sortOrder: 10,
  },
];

let pendingSeed: Promise<boolean> | null = null;

/**
 * Seeds default campus zones when the database has no zones at all.
 * Safe against concurrent requests via in-flight promise deduplication and skipDuplicates.
 */
export async function ensureDefaultCampusZones(): Promise<boolean> {
  if (pendingSeed) return pendingSeed;

  pendingSeed = (async () => {
    const totalZones = await prisma.campusZone.count();
    if (totalZones > 0) return false;

    await prisma.campusZone.createMany({
      data: DEFAULT_CAMPUS_ZONES.map((zone) => ({
        ...zone,
        isActive: true,
      })),
      skipDuplicates: true,
    });
    return true;
  })().finally(() => {
    pendingSeed = null;
  });

  return pendingSeed;
}
