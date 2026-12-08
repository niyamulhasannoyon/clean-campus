import { redirect } from "next/navigation";
import { WelcomeScreen } from "@/components/mobile/welcome-screen";
import { getLatestAppRelease } from "@/lib/app-release";
import { getDashboardPathForRole } from "@/lib/geo";
import { getCachedActiveZones, getCachedHomeTeasers } from "@/lib/public-cache";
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
    const [cachedZones, cachedTeasers] = await Promise.all([
      getCachedActiveZones(),
      getCachedHomeTeasers(),
    ]);

    zones = cachedZones;
    teasers = cachedTeasers;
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
