import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatApkSize } from "@/components/download/mobile-apk-card";
import { bn } from "@/lib/i18n/bn";
import { en } from "@/lib/i18n/en";
import nextConfig from "@/next.config";

describe("mobile web APK download integration", () => {
  const originalFetch = global.fetch;
  const originalDownloadUrl = process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL;
  const originalRepo = process.env.GITHUB_RELEASE_REPO;

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalDownloadUrl === undefined) {
      delete process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL;
    } else {
      process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL = originalDownloadUrl;
    }
    if (originalRepo === undefined) {
      delete process.env.GITHUB_RELEASE_REPO;
    } else {
      process.env.GITHUB_RELEASE_REPO = originalRepo;
    }
    vi.restoreAllMocks();
  });

  it("formats APK byte sizes cleanly and handles empty values", () => {
    expect(formatApkSize(null)).toBeNull();
    expect(formatApkSize(0)).toBeNull();
    expect(formatApkSize(-100)).toBeNull();
    expect(formatApkSize(4_579_143)).toBe("4.4 MB");
  });

  it("provides complete bilingual download strings in English and Bangla", () => {
    const enKeys = Object.keys(en.download).sort();
    const bnKeys = Object.keys(bn.download).sort();
    expect(bnKeys).toEqual(enKeys);

    for (const key of enKeys) {
      const k = key as keyof typeof en.download;
      expect(en.download[k].trim().length).toBeGreaterThan(0);
      expect(bn.download[k].trim().length).toBeGreaterThan(0);
    }
  });

  it("configures Android package MIME and attachment headers for local APK downloads", async () => {
    expect(typeof nextConfig.headers).toBe("function");
    const headerRules = await nextConfig.headers!();
    const apkRule = headerRules.find((rule) =>
      rule.source.includes(".apk"),
    );

    expect(apkRule).toBeDefined();
    expect(apkRule?.headers).toEqual(
      expect.arrayContaining([
        {
          key: "Content-Type",
          value: "application/vnd.android.package-archive",
        },
        {
          key: "Content-Disposition",
          value: "attachment",
        },
        {
          key: "X-Content-Type-Options",
          value: "nosniff",
        },
      ]),
    );
  });

  it("GET /api/download/apk falls back cleanly to local APK asset when GitHub is unavailable", async () => {
    delete process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL;
    global.fetch = vi.fn(
      async () => new Response("Not Found", { status: 404 }),
    ) as typeof fetch;

    const { GET } = await import("@/app/api/download/apk/route");
    const req = new NextRequest("http://localhost:3000/api/download/apk", {
      headers: { accept: "text/html" },
    });

    const res = await GET(req);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/downloads/CleanCampus-latest.apk",
    );
  });
});
