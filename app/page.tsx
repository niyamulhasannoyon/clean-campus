import { redirect } from "next/navigation";
import { WelcomeScreen } from "@/components/mobile/welcome-screen";
import { getLatestAppRelease } from "@/lib/app-release";
import { prisma } from "@/lib/db";
import { getDashboardPathForRole } from "@/lib/geo";
import { getAuthenticatedServerUser } from "@/lib/server-auth";
import type { CampusZoneItem } from "@/types/campus";
import type { AnonymizedTeaserItem } from "@/types/community";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getAuthenticatedServerUser();
  if (user) {
    redirect(getDashboardPathForRole(user.role));
  }

  let zones: CampusZoneItem[] = [];
  let teasers: AnonymizedTeaserItem[] = [];

  try {
    const [dbZones, rawReports] = await Promise.all([
      prisma.campusZone.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
      }),
      prisma.cleaningReport.findMany({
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
        take: 3,
      }),
    ]);

    zones = dbZones.map((z) => ({
      id: z.id,
      code: z.code,
      nameEn: z.nameEn,
      nameBn: z.nameBn,
      type: z.type,
      isActive: z.isActive,
      sortOrder: z.sortOrder,
    }));

    teasers = rawReports.map((r) => ({
      id: r.id,
      category: r.category,
      urgency: r.urgency,
      title: r.title,
      zoneCode: r.zone.code,
      zoneNameEn: r.zone.nameEn,
      zoneNameBn: r.zone.nameBn,
      floor: r.floor,
      status: r.status,
      likeCount: r.likeCount,
      commentCount: r.commentCount,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch {
    zones = [];
    teasers = [];
  }

  const latestRelease = await getLatestAppRelease().catch(() => null);

  return (
    <WelcomeScreen
      zones={zones}
      teasers={teasers}
      apkVersion={latestRelease?.available ? latestRelease.tagName : null}
      apkSizeBytes={latestRelease?.available ? latestRelease.sizeBytes : null}
      apkFileName={latestRelease?.available ? latestRelease.fileName : null}
      apkAvailable={Boolean(latestRelease?.available)}
    />
  );
}
