import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const DEFAULT_GITHUB_REPO = "niyamulhasannoyon/clean-campus";
const APP_ID = "bd.cleancampus.app";
const MIN_ANDROID_VERSION = "Android 8.0+ (API 26)";

export interface AppReleaseInfo {
  available: boolean;
  appName: string;
  appId: string;
  versionName: string;
  versionCode: number | null;
  tagName: string;
  fileName: string;
  downloadUrl: string | null;
  directEndpointPath: string;
  releasePageUrl: string;
  allReleasesUrl: string;
  sizeBytes: number | null;
  sha256: string | null;
  minAndroidVersion: string;
  publishedAt: string | null;
  releaseNotes: string | null;
  commitSha: string | null;
  source: "env" | "release-json" | "github-api" | "local" | "fallback";
}

interface ReleaseJsonManifest {
  appName?: string;
  appId?: string;
  versionName?: string;
  versionCode?: number;
  tagName?: string;
  fileName?: string;
  latestAssetName?: string;
  sizeBytes?: number;
  sha256?: string;
  minSdkVersion?: number;
  releaseNotes?: string;
  commitSha?: string;
  publishedAt?: string;
}

interface GitHubReleaseAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
}

interface GitHubLatestReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

function getReleaseRepo(): string {
  return process.env.GITHUB_RELEASE_REPO?.trim() || DEFAULT_GITHUB_REPO;
}

function getFetchOptions(fresh: boolean): RequestInit & {
  next?: { revalidate: number };
} {
  if (fresh) {
    return {
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
    };
  }

  return {
    next: { revalidate: 60 },
    signal: AbortSignal.timeout(4500),
  };
}

async function fetchReleaseManifest(
  repo: string,
  fresh: boolean,
): Promise<ReleaseJsonManifest | null> {
  try {
    const url = `https://github.com/${repo}/releases/latest/download/release.json`;
    const response = await fetch(url, {
      ...getFetchOptions(fresh),
      redirect: "follow",
      headers: {
        Accept: "application/json",
      },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as ReleaseJsonManifest;
    if (!data || typeof data !== "object" || !data.versionName) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

async function fetchGitHubApiRelease(
  repo: string,
  fresh: boolean,
): Promise<GitHubLatestReleaseResponse | null> {
  try {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "CleanCampus-Web",
    };
    const token = process.env.GITHUB_TOKEN?.trim();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const url = `https://api.github.com/repos/${repo}/releases/latest`;
    const response = await fetch(url, {
      ...getFetchOptions(fresh),
      headers,
    });
    if (!response.ok) return null;
    return (await response.json()) as GitHubLatestReleaseResponse;
  } catch {
    return null;
  }
}

function pickBestApkAsset(
  assets: GitHubReleaseAsset[] | undefined,
): GitHubReleaseAsset | null {
  if (!assets || assets.length === 0) return null;
  const apkAssets = assets.filter(
    (asset) =>
      typeof asset.name === "string" &&
      asset.name.toLowerCase().endsWith(".apk") &&
      typeof asset.browser_download_url === "string",
  );
  if (apkAssets.length === 0) return null;

  const versioned = apkAssets.find(
    (asset) => asset.name && !asset.name.toLowerCase().includes("latest"),
  );
  return versioned ?? apkAssets[0] ?? null;
}

export async function getLatestAppRelease(options?: {
  fresh?: boolean;
}): Promise<AppReleaseInfo> {
  const fresh = Boolean(options?.fresh);
  const repo = getReleaseRepo();
  const allReleasesUrl = `https://github.com/${repo}/releases`;
  const directEndpointPath = "/api/download/apk";

  const envDownloadUrl = process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL?.trim();
  const manifest = await fetchReleaseManifest(repo, fresh);

  if (envDownloadUrl) {
    const versionName = manifest?.versionName ?? "1.2.1";
    const tagName = manifest?.tagName ?? `v${versionName}`;
    return {
      available: true,
      appName: manifest?.appName ?? "Clean Campus",
      appId: manifest?.appId ?? APP_ID,
      versionName,
      versionCode: manifest?.versionCode ?? null,
      tagName,
      fileName: manifest?.fileName ?? `CleanCampus-v${versionName}.apk`,
      downloadUrl: envDownloadUrl,
      directEndpointPath,
      releasePageUrl: `https://github.com/${repo}/releases/tag/${encodeURIComponent(tagName)}`,
      allReleasesUrl,
      sizeBytes: manifest?.sizeBytes ?? null,
      sha256: manifest?.sha256 ?? null,
      minAndroidVersion: manifest?.minSdkVersion
        ? `Android 8.0+ (API ${manifest.minSdkVersion})`
        : MIN_ANDROID_VERSION,
      publishedAt: manifest?.publishedAt ?? null,
      releaseNotes: manifest?.releaseNotes ?? null,
      commitSha: manifest?.commitSha ?? null,
      source: "env",
    };
  }

  if (manifest && manifest.versionName) {
    const tagName = manifest.tagName ?? `v${manifest.versionName}`;
    const assetName =
      manifest.fileName || manifest.latestAssetName || "CleanCampus-latest.apk";
    return {
      available: true,
      appName: manifest.appName ?? "Clean Campus",
      appId: manifest.appId ?? APP_ID,
      versionName: manifest.versionName,
      versionCode:
        typeof manifest.versionCode === "number" ? manifest.versionCode : null,
      tagName,
      fileName: assetName,
      downloadUrl: `https://github.com/${repo}/releases/latest/download/${encodeURIComponent(assetName)}`,
      directEndpointPath,
      releasePageUrl: `https://github.com/${repo}/releases/tag/${encodeURIComponent(tagName)}`,
      allReleasesUrl,
      sizeBytes:
        typeof manifest.sizeBytes === "number" ? manifest.sizeBytes : null,
      sha256: manifest.sha256 ?? null,
      minAndroidVersion: manifest.minSdkVersion
        ? `Android 8.0+ (API ${manifest.minSdkVersion})`
        : MIN_ANDROID_VERSION,
      publishedAt: manifest.publishedAt ?? null,
      releaseNotes: manifest.releaseNotes ?? null,
      commitSha: manifest.commitSha ?? null,
      source: "release-json",
    };
  }

  const ghRelease = await fetchGitHubApiRelease(repo, fresh);
  const bestAsset = pickBestApkAsset(ghRelease?.assets);
  if (ghRelease && bestAsset?.browser_download_url) {
    const tagName = ghRelease.tag_name ?? "latest";
    const versionName = tagName.replace(/^v/i, "") || "1.2.1";
    return {
      available: true,
      appName: "Clean Campus",
      appId: APP_ID,
      versionName,
      versionCode: null,
      tagName,
      fileName: bestAsset.name ?? "CleanCampus-latest.apk",
      downloadUrl: bestAsset.browser_download_url,
      directEndpointPath,
      releasePageUrl: ghRelease.html_url ?? allReleasesUrl,
      allReleasesUrl,
      sizeBytes: typeof bestAsset.size === "number" ? bestAsset.size : null,
      sha256: null,
      minAndroidVersion: MIN_ANDROID_VERSION,
      publishedAt: ghRelease.published_at ?? null,
      releaseNotes: ghRelease.body ?? null,
      commitSha: null,
      source: "github-api",
    };
  }

  try {
    const localDir = path.join(process.cwd(), "public", "downloads");
    const localManifestPath = path.join(localDir, "release.json");
    let localManifest: ReleaseJsonManifest | null = null;
    try {
      const raw = await readFile(localManifestPath, "utf8");
      localManifest = JSON.parse(raw) as ReleaseJsonManifest;
    } catch {
      localManifest = null;
    }

    const preferredFile =
      localManifest?.latestAssetName ||
      localManifest?.fileName ||
      "CleanCampus-latest.apk";
    const localApkPath = path.join(localDir, preferredFile);
    const fileStats = await stat(localApkPath);
    if (fileStats.isFile()) {
      const versionName = localManifest?.versionName ?? "1.2.1";
      const tagName = localManifest?.tagName ?? `v${versionName}`;
      return {
        available: true,
        appName: localManifest?.appName ?? "Clean Campus",
        appId: localManifest?.appId ?? APP_ID,
        versionName,
        versionCode:
          typeof localManifest?.versionCode === "number"
            ? localManifest.versionCode
            : 2,
        tagName,
        fileName: localManifest?.fileName ?? preferredFile,
        downloadUrl: `/downloads/${encodeURIComponent(preferredFile)}`,
        directEndpointPath,
        releasePageUrl: allReleasesUrl,
        allReleasesUrl,
        sizeBytes: fileStats.size,
        sha256: localManifest?.sha256 ?? null,
        minAndroidVersion: localManifest?.minSdkVersion
          ? `Android 8.0+ (API ${localManifest.minSdkVersion})`
          : MIN_ANDROID_VERSION,
        publishedAt: localManifest?.publishedAt ?? fileStats.mtime.toISOString(),
        releaseNotes: localManifest?.releaseNotes ?? null,
        commitSha: localManifest?.commitSha ?? null,
        source: "local",
      };
    }
  } catch {
    // No local APK present
  }

  return {
    available: false,
    appName: "Clean Campus",
    appId: APP_ID,
    versionName: "1.2.1",
    versionCode: null,
    tagName: "v1.2.1",
    fileName: "CleanCampus-latest.apk",
    downloadUrl: null,
    directEndpointPath,
    releasePageUrl: allReleasesUrl,
    allReleasesUrl,
    sizeBytes: null,
    sha256: null,
    minAndroidVersion: MIN_ANDROID_VERSION,
    publishedAt: null,
    releaseNotes: null,
    commitSha: null,
    source: "fallback",
  };
}
