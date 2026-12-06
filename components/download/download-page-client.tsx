"use client";

import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  LayoutDashboard,
  PackageCheck,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/components/auth/auth-provider";
import { CopyChecksumButton } from "@/components/download/copy-checksum-button";
import { formatApkSize } from "@/components/download/mobile-apk-card";
import { useLanguage } from "@/components/i18n/language-provider";
import { GradientBlob } from "@/components/marketing/gradient-blob";
import { SmartMinimalHeader } from "@/components/mobile/minimal-header";
import { BrandMark } from "@/components/site/brand";
import { useToast } from "@/components/ui/toast";
import type { AppReleaseInfo } from "@/lib/app-release";
import { getDashboardPathForRole } from "@/lib/geo";
import { triggerHaptic } from "@/lib/native";

function formatBytes(bytes: number | null): string {
  return formatApkSize(bytes) ?? "—";
}

export function DownloadPageClient({ release }: { release: AppReleaseInfo }) {
  const { user } = useAuth();
  const { lang, t, formatDate } = useLanguage();
  const { showToast } = useToast();

  const backHref = user ? getDashboardPathForRole(user.role) : "/";
  const backLabel = user ? t.download.backToDashboard : t.download.backToHome;

  const releasedText = release.publishedAt
    ? formatDate(release.publishedAt)
    : t.statuses.PENDING;

  const handleDownloadStart = () => {
    void triggerHaptic("light");
    showToast({
      title: t.download.downloadingTitle,
      description: t.download.downloadingDesc,
      tone: "success",
      durationMs: 5200,
    });
  };

  return (
    <div className="relative min-h-[100dvh] overflow-x-clip bg-ledger-canvas text-ledger-ink">
      <GradientBlob variant="hero" />

      {/* Top Navigation */}
      <SmartMinimalHeader
        title={t.brand.name}
        titleAs="span"
        subtitle={release.available ? `APK v${release.versionName}` : t.nav.downloadApk}
        backHref={backHref}
        backLabel={backLabel}
        brandHref={backHref}
        maxWidthClass="max-w-5xl"
      />

      <main className="relative z-10 mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12 lg:px-8">
        {/* Main Release Hero Card */}
        <section className="rounded-3xl border border-ledger-border bg-ledger-surface p-6 shadow-elevated sm:p-8 lg:p-10">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center rounded-full border border-ledger-glassBorder bg-ledger-recessed/70 px-3.5 py-1.5 text-xs font-semibold text-ledger-accentInk">
                <span>
                  {release.available
                    ? lang === "bn"
                      ? `সর্বশেষ অফিশিয়াল রিলিজ · ${release.tagName}`
                      : `Latest Official Release · ${release.tagName}`
                    : lang === "bn"
                      ? "অটোমেটেড রিলিজ পাইপলাইন প্রস্তুত"
                      : "Automated Release Pipeline Ready"}
                </span>
              </div>

              <h1 className="mt-4 text-3xl font-extrabold tracking-[-0.03em] text-ledger-ink sm:text-4xl">
                {t.download.title}
              </h1>

              <p className="mt-3 text-sm leading-relaxed text-ledger-secondary sm:text-base">
                {release.available ? t.download.subtitle : t.download.unavailable}
              </p>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                {release.available ? (
                  <a
                    href={release.directEndpointPath}
                    download={release.fileName}
                    onClick={handleDownloadStart}
                    className="eco-btn-shimmer group inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-ledger-forest px-6 text-[15px] font-semibold text-ledger-forestInk shadow-soft transition-[transform,background-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:bg-ledger-forestHover hover:shadow-glow active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
                  >
                    <Download size={18} aria-hidden="true" />
                    <span>
                      {t.download.downloadBtn} ({release.tagName})
                    </span>
                    {release.sizeBytes ? (
                      <span className="shrink-0 whitespace-nowrap rounded-lg bg-white/15 px-2 py-0.5 font-mono text-xs font-medium">
                        {formatBytes(release.sizeBytes)}
                      </span>
                    ) : null}
                  </a>
                ) : (
                  <a
                    href={release.allReleasesUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-ledger-forest px-6 text-[15px] font-semibold text-ledger-forestInk shadow-soft transition hover:bg-ledger-forestHover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
                  >
                    <span>
                      {lang === "bn" ? "GitHub রিলিজ দেখুন" : "Check GitHub Releases"}
                    </span>
                    <ExternalLink size={16} aria-hidden="true" />
                  </a>
                )}

                <a
                  href={release.releasePageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-ledger-border bg-ledger-canvas px-5 text-sm font-semibold text-ledger-ink transition hover:bg-ledger-recessed active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
                >
                  <span>{lang === "bn" ? "রিলিজ নোটস" : "Release Notes"}</span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Right Quick Specs Card */}
            <div className="w-full shrink-0 rounded-2xl border border-ledger-border bg-ledger-canvas p-5 lg:w-72">
              <div className="flex items-center gap-3">
                <BrandMark size={44} />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-ledger-muted">
                    {lang === "bn" ? "অ্যান্ড্রয়েড প্যাকেজ" : "Android Package"}
                  </p>
                  <p className="font-mono text-sm font-bold text-ledger-ink">
                    {release.appId}
                  </p>
                </div>
              </div>

              <dl className="mt-5 space-y-3 border-t border-ledger-border pt-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ledger-secondary">{t.download.versionLabel}</dt>
                  <dd className="font-mono font-semibold text-ledger-ink">
                    {release.available
                      ? `v${release.versionName}${release.versionCode ? ` (${release.versionCode})` : ""}`
                      : t.statuses.PENDING}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ledger-secondary">{t.download.sizeLabel}</dt>
                  <dd className="font-mono font-semibold text-ledger-ink">
                    {formatBytes(release.sizeBytes)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ledger-secondary">
                    {lang === "bn" ? "প্রকাশিত" : "Released"}
                  </dt>
                  <dd className="font-semibold text-ledger-ink">{releasedText}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ledger-secondary">
                    {lang === "bn" ? "প্রয়োজনীয়" : "Requirement"}
                  </dt>
                  <dd className="font-semibold text-ledger-ink">
                    {release.minAndroidVersion}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Checksum / File Bar */}
          {release.available && (release.sha256 || release.fileName) ? (
            <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-ledger-border bg-ledger-recessed/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-ledger-ink">
                  <FileCheck2
                    size={15}
                    className="shrink-0 text-ledger-accentInk"
                    aria-hidden="true"
                  />
                  <span className="truncate">{release.fileName}</span>
                </div>
                {release.sha256 ? (
                  <p className="truncate font-mono text-[11px] text-ledger-muted">
                    {t.download.sha256Label}: {release.sha256}
                  </p>
                ) : null}
              </div>

              {release.sha256 ? (
                <CopyChecksumButton checksum={release.sha256} />
              ) : null}
            </div>
          ) : null}
        </section>

        {/* Release Notes (if provided) */}
        {release.releaseNotes ? (
          <section className="mt-6 rounded-3xl border border-ledger-border bg-ledger-surface p-6 shadow-ledger">
            <div className="flex items-center gap-2 text-sm font-bold text-ledger-ink">
              <PackageCheck
                size={18}
                className="text-ledger-accentInk"
                aria-hidden="true"
              />
              <h2>
                {lang === "bn"
                  ? `${release.tagName}-এ যা নতুন আছে`
                  : `What's in ${release.tagName}`}
              </h2>
            </div>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ledger-secondary">
              {release.releaseNotes}
            </p>
            {release.commitSha ? (
              <p className="mt-3 font-mono text-xs text-ledger-muted">
                Commit: {release.commitSha.slice(0, 7)}
              </p>
            ) : null}
          </section>
        ) : null}

        {/* Installation Guide */}
        <section className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-3xl border border-ledger-border bg-ledger-surface p-5 shadow-ledger">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-ledger-recessed font-mono text-xs font-bold text-ledger-accentInk">
              01
            </span>
            <h2 className="mt-3 text-base font-bold text-ledger-ink">
              {lang === "bn" ? "APK ডাউনলোড করুন" : "Download the APK"}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ledger-secondary">
              {t.download.installStep1}
            </p>
          </div>

          <div className="rounded-3xl border border-ledger-border bg-ledger-surface p-5 shadow-ledger">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-ledger-recessed font-mono text-xs font-bold text-ledger-accentInk">
              02
            </span>
            <h2 className="mt-3 text-base font-bold text-ledger-ink">
              {lang === "bn" ? "ইনস্টলের অনুমতি দিন" : "Allow APK install"}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ledger-secondary">
              {t.download.installStep2} {t.download.installStep3}
            </p>
          </div>

          <div className="rounded-3xl border border-ledger-border bg-ledger-surface p-5 shadow-ledger">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-ledger-recessed font-mono text-xs font-bold text-ledger-accentInk">
              03
            </span>
            <h2 className="mt-3 text-base font-bold text-ledger-ink">
              {lang === "bn" ? "লগইন ও রিপোর্ট শুরু করুন" : "Sign in & keep campus clean"}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ledger-secondary">
              {lang === "bn"
                ? "অ্যাপ খুলে ময়লার ছবি বা বাংলা ভয়েস দিয়ে রিপোর্ট করুন এবং পরিষ্কারের পরের প্রমাণ দেখুন।"
                : "Launch Clean Campus to snap waste spots, use Bangla voice auto-fill, and receive instant cleanup updates."}
            </p>
          </div>
        </section>

        {/* Web & Trust Strip */}
        <section className="mt-6 flex flex-col items-start justify-between gap-4 rounded-3xl border border-ledger-border bg-ledger-surface p-6 shadow-ledger sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ledger-recessed text-ledger-accentInk">
              <ShieldCheck size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-ledger-ink">
                {lang === "bn"
                  ? "আইফোন বা ডেস্কটপ ব্যবহার করছেন?"
                  : "Using iPhone or desktop?"}
              </h2>
              <p className="mt-0.5 text-xs text-ledger-secondary">
                {lang === "bn"
                  ? "যেকোনো আধুনিক ব্রাউজারেই ক্লিন ক্যাম্পাস ব্যবহার করা যায়—লাইভ ফিড, ছবি আপলোড ও অ্যালার্টসহ।"
                  : "Clean Campus works in any modern browser with live campus feed, photo uploads, and dispatch tracking."}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {user ? (
              <Link
                href={backHref}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-ledger-border bg-ledger-canvas px-4 text-xs font-semibold text-ledger-ink transition hover:bg-ledger-recessed"
              >
                <LayoutDashboard
                  size={15}
                  className="text-ledger-accentInk"
                  aria-hidden="true"
                />
                <span>{t.download.openDashboard}</span>
              </Link>
            ) : (
              <Link
                href="/register"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-ledger-border bg-ledger-canvas px-4 text-xs font-semibold text-ledger-ink transition hover:bg-ledger-recessed"
              >
                <CheckCircle2
                  size={15}
                  className="text-ledger-accentInk"
                  aria-hidden="true"
                />
                <span>{t.common.createAccount}</span>
              </Link>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
