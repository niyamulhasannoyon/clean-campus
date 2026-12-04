import type { Metadata } from "next";
import { DownloadPageClient } from "@/components/download/download-page-client";
import { getLatestAppRelease } from "@/lib/app-release";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Download Clean Campus Android App — Latest APK Release",
  description:
    "Download the latest official Clean Campus Android APK for students, faculty, and campus cleaning staff.",
};

export default async function DownloadPage() {
  const release = await getLatestAppRelease({ fresh: true });
  return <DownloadPageClient release={release} />;
}
