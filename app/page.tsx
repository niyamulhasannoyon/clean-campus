import { redirect } from "next/navigation";
import { WelcomeScreen } from "@/components/mobile/welcome-screen";
import { getLatestAppRelease } from "@/lib/app-release";
import { getDashboardPathForRole } from "@/lib/geo";
import { getAuthenticatedServerUser } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getAuthenticatedServerUser();
  if (user) {
    redirect(getDashboardPathForRole(user.role));
  }

  const latestRelease = await getLatestAppRelease().catch(() => null);

  return (
    <WelcomeScreen
      apkVersion={latestRelease?.available ? latestRelease.tagName : null}
    />
  );
}
