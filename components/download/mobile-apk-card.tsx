"use client";

import { ArrowRight, Download, Smartphone, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { useToast } from "@/components/ui/toast";
import { isNativePlatform, triggerHaptic } from "@/lib/native";

export const APK_BANNER_DISMISS_KEY = "cleancampus_apk_banner_dismissed";

export function formatApkSize(bytes?: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Returns true only in regular web browsers (never inside the Capacitor Android APK),
 * deferred until mount to prevent SSR/hydration mismatches or APK flashes.
 */
export function useWebOnlyApkPrompt(): boolean {
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(!isNativePlatform());
  }, []);

  return show;
}

export function useApkDownloadToast(): () => void {
  const { t } = useLanguage();
  const { showToast } = useToast();

  return () => {
    void triggerHaptic("light");
    showToast({
      title: t.download.downloadingTitle,
      description: t.download.downloadingDesc,
      tone: "success",
      durationMs: 5200,
    });
  };
}

function ApkActionButtons({
  apkAvailable = true,
  apkFileName = null,
}: {
  apkAvailable?: boolean;
  apkFileName?: string | null;
}) {
  const { t } = useLanguage();
  const notifyDownloadStart = useApkDownloadToast();

  return (
    <div className="mt-3.5 flex items-center gap-2 max-[340px]:flex-col max-[340px]:items-stretch">
      {apkAvailable ? (
        <a
          href="/api/download/apk"
          download={apkFileName ?? undefined}
          onClick={notifyDownloadStart}
          className="eco-btn-shimmer inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-ledger-forest px-3.5 text-xs font-bold text-ledger-forestInk shadow-soft transition-[transform,background-color,box-shadow] duration-150 hover:bg-ledger-forestHover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
        >
          <Download size={15} aria-hidden="true" />
          <span>{t.download.downloadBtn}</span>
        </a>
      ) : (
        <Link
          href="/download"
          onClick={() => void triggerHaptic("light")}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-ledger-forest px-3.5 text-xs font-bold text-ledger-forestInk shadow-soft transition hover:bg-ledger-forestHover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
        >
          <Download size={15} aria-hidden="true" />
          <span>{t.download.checkReleases}</span>
        </Link>
      )}

      <Link
        href="/download"
        onClick={() => void triggerHaptic("light")}
        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-xl border border-ledger-border bg-ledger-surface px-3 text-xs font-semibold text-ledger-ink transition hover:bg-ledger-recessed active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
      >
        <span>{t.download.installGuide}</span>
        <ArrowRight size={13} aria-hidden="true" />
      </Link>
    </div>
  );
}

export function MobileHeaderApkPill({
  apkAvailable = true,
  apkFileName = null,
}: {
  apkAvailable?: boolean;
  apkFileName?: string | null;
}) {
  const { t } = useLanguage();
  const notifyDownloadStart = useApkDownloadToast();

  const pillContent = (
    <span className="inline-flex h-7 items-center justify-center gap-1 rounded-full border border-ledger-glassBorder bg-ledger-forest/10 px-2.5 text-[11px] font-bold text-ledger-accentInk">
      <Download size={12} aria-hidden="true" />
      <span>APK</span>
    </span>
  );

  const sharedClassName =
    "flex min-h-[40px] items-center justify-center px-1 transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-ringFocus";

  if (apkAvailable) {
    return (
      <a
        href="/api/download/apk"
        download={apkFileName ?? undefined}
        aria-label={t.download.downloadBtn}
        onClick={notifyDownloadStart}
        className={sharedClassName}
      >
        {pillContent}
      </a>
    );
  }

  return (
    <Link
      href="/download"
      aria-label={t.nav.downloadApk}
      onClick={() => void triggerHaptic("light")}
      className={sharedClassName}
    >
      {pillContent}
    </Link>
  );
}

export function MobileApkWelcomeCard({
  apkVersion = null,
  apkSizeBytes = null,
  apkFileName = null,
  apkAvailable = true,
}: {
  apkVersion?: string | null;
  apkSizeBytes?: number | null;
  apkFileName?: string | null;
  apkAvailable?: boolean;
}) {
  const { t } = useLanguage();
  const sizeLabel = formatApkSize(apkSizeBytes);

  return (
    <section
      aria-label={t.download.mobileCardTitle}
      className="rounded-[1.375rem] border border-ledger-glassBorder bg-ledger-canvas/85 p-4 shadow-ledger"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-ledger-glassBorder bg-ledger-forest/10 text-ledger-accentInk">
          <Smartphone size={20} strokeWidth={1.9} aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="text-sm font-bold leading-snug text-ledger-ink">
              {t.download.mobileCardTitle}
            </h2>
            {apkVersion ? (
              <span className="inline-flex items-center rounded-md bg-ledger-forest/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-ledger-accentInk">
                {apkVersion}
              </span>
            ) : null}
            {sizeLabel ? (
              <span className="inline-flex items-center rounded-md border border-ledger-border bg-ledger-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ledger-secondary">
                {sizeLabel}
              </span>
            ) : null}
          </div>

          <p className="mt-1 text-xs leading-relaxed text-ledger-secondary">
            {t.download.mobileCardSubtitle}
          </p>
        </div>
      </div>

      <ApkActionButtons
        apkAvailable={apkAvailable}
        apkFileName={apkFileName}
      />
    </section>
  );
}

export function MobileApkCompactStrip({
  title,
  subtitle,
  dismissible = false,
  apkFileName = null,
  className = "",
}: {
  title: string;
  subtitle: string;
  dismissible?: boolean;
  apkFileName?: string | null;
  className?: string;
}) {
  const { t } = useLanguage();
  const notifyDownloadStart = useApkDownloadToast();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isNativePlatform()) {
      setVisible(false);
      return;
    }
    if (dismissible && typeof window !== "undefined") {
      try {
        if (window.localStorage.getItem(APK_BANNER_DISMISS_KEY) === "1") {
          setVisible(false);
          return;
        }
      } catch {
        // Ignore storage errors
      }
    }
    setVisible(true);
  }, [dismissible]);

  if (!visible) return null;

  const handleDismiss = () => {
    void triggerHaptic("light");
    setVisible(false);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(APK_BANNER_DISMISS_KEY, "1");
      } catch {
        // Ignore storage errors
      }
    }
  };

  return (
    <aside
      aria-label={title}
      className={`flex items-center justify-between gap-2.5 rounded-2xl border border-ledger-glassBorder bg-ledger-surface px-3 py-2.5 shadow-ledger ${className}`}
    >
      <Link
        href="/download"
        onClick={() => void triggerHaptic("light")}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-ringFocus"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ledger-glassBorder bg-ledger-forest/10 text-ledger-accentInk">
          <Smartphone size={17} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-bold text-ledger-ink">
            {title}
          </span>
          <span className="block truncate text-[11px] text-ledger-secondary">
            {subtitle}
          </span>
        </span>
      </Link>

      <div className="flex shrink-0 items-center gap-1">
        <a
          href="/api/download/apk"
          download={apkFileName ?? undefined}
          onClick={notifyDownloadStart}
          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-ledger-forest px-3 text-xs font-bold text-ledger-forestInk shadow-xs transition hover:bg-ledger-forestHover active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-ringFocus"
        >
          <Download size={13} aria-hidden="true" />
          <span>{t.download.getApk}</span>
        </a>

        {dismissible ? (
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t.download.dismissBanner}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-ledger-muted transition hover:bg-ledger-recessed hover:text-ledger-ink active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-ringFocus"
          >
            <X size={15} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </aside>
  );
}

export function ProfileApkCard() {
  const { t } = useLanguage();
  const show = useWebOnlyApkPrompt();

  if (!show) return null;

  return (
    <section
      aria-label={t.download.mobileCardTitle}
      className="rounded-3xl border border-ledger-glassBorder bg-ledger-surface p-4 shadow-ledger"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-ledger-glassBorder bg-ledger-forest/10 text-ledger-accentInk">
          <Smartphone size={19} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-ledger-ink">
            {t.download.mobileCardTitle}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-ledger-secondary">
            {t.download.profileCardDesc}
          </p>
        </div>
      </div>

      <ApkActionButtons apkAvailable />
    </section>
  );
}
