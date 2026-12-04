import { NextRequest, NextResponse } from "next/server";
import { getLatestAppRelease } from "@/lib/app-release";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const release = await getLatestAppRelease({ fresh: true });

  if (release.downloadUrl) {
    const targetUrl = release.downloadUrl.startsWith("/")
      ? new URL(release.downloadUrl, request.url)
      : release.downloadUrl;

    return NextResponse.redirect(targetUrl, {
      status: 302,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  }

  const accept = request.headers.get("accept") ?? "";
  if (accept.includes("text/html")) {
    return NextResponse.redirect(new URL("/download", request.url), {
      status: 302,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  }

  return NextResponse.json(
    {
      ok: false,
      error: "No Android APK release has been published yet.",
      releasesUrl: release.allReleasesUrl,
    },
    {
      status: 404,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    },
  );
}
