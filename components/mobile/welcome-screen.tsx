"use client";

import {
  ArrowRight,
  BellRing,
  Building2,
  Camera,
  Download,
  Heart,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import {
  GradientBlob,
  TabVisibilityWatcher,
} from "@/components/marketing/gradient-blob";
import { HeroOfferStack } from "@/components/marketing/hero-offer-stack";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { IssueCategoryGlyph } from "@/components/marketing/issue-category-glyph";
import { SmartMinimalHeader } from "@/components/mobile/minimal-header";
import {
  NativeWelcome,
  RoleChoiceCards,
  SignInPrompt,
} from "@/components/mobile/native-welcome";
import { Brand, BrandMark } from "@/components/site/brand";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Reveal } from "@/components/ui/reveal";
import {
  HeroLedgerSkeleton,
  ListingCardSkeleton,
  SkeletonBlock,
} from "@/components/ui/skeleton";
import { ISSUE_CATEGORY_META } from "@/lib/constants";
import { getDashboardPathForRole } from "@/lib/geo";
import { getCategoryMeta, getZoneTypeLabel } from "@/lib/i18n";
import { isNativePlatform } from "@/lib/native";
import type { CampusZoneItem } from "@/types/campus";
import type { AnonymizedTeaserItem } from "@/types/community";

type InfoModalType = "support" | "terms" | "privacy" | null;

function MobileWelcomeSkeleton({
  showApkPlaceholder = false,
}: {
  showApkPlaceholder?: boolean;
}) {
  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-ledger-surface text-ledger-ink">
      <header className="sticky top-0 z-40 border-b border-ledger-border/80 bg-ledger-surface pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-2 px-4">
          <div className="flex items-center gap-2.5">
            <BrandMark size={32} />
            <div className="space-y-1">
              <SkeletonBlock className="h-3.5 w-24 rounded-md" />
              <SkeletonBlock className="h-2.5 w-20 rounded-md" />
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <SkeletonBlock className="h-7 w-11 rounded-full" />
            <SkeletonBlock className="h-9 w-9 rounded-full" />
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[29rem] flex-1 flex-col justify-center px-6 py-8">
        <SkeletonBlock className="mb-7 h-10 w-48 rounded-xl" />
        <div className="flex flex-col gap-4">
          <SkeletonBlock className="h-[7.5rem] w-full rounded-[1.375rem]" />
          <SkeletonBlock className="h-[7.5rem] w-full rounded-[1.375rem]" />
        </div>
        {showApkPlaceholder ? (
          <SkeletonBlock className="mt-5 h-[7.25rem] w-full rounded-[1.375rem]" />
        ) : null}
      </main>
      <footer className="px-6 pb-[max(2.25rem,env(safe-area-inset-bottom,0px))] pt-3 text-center">
        <SkeletonBlock className="mx-auto h-6 w-48 rounded-lg" />
      </footer>
    </div>
  );
}

function DesktopWelcomeSkeleton() {
  return (
    <div className="hidden min-h-[100dvh] bg-ledger-surface md:block">
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-6xl flex-col px-6 pt-3 lg:px-8">
        <header className="flex h-14 items-center justify-between border-b border-ledger-border/80">
          <Brand />
          <SkeletonBlock className="h-9 w-44 rounded-full" />
        </header>
        <div className="my-auto grid grid-cols-12 items-center gap-12 py-12">
          <div className="col-span-6 space-y-4">
            <SkeletonBlock className="h-6 w-48 rounded-full" />
            <SkeletonBlock className="h-12 w-64 rounded-xl" />
            <SkeletonBlock className="h-5 w-full max-w-md" />
            <SkeletonBlock className="h-[7.5rem] w-full rounded-[1.375rem]" />
            <SkeletonBlock className="h-[7.5rem] w-full rounded-[1.375rem]" />
          </div>
          <div className="col-span-6 space-y-4">
            <HeroLedgerSkeleton />
            <ListingCardSkeleton />
          </div>
        </div>
      </div>
    </div>
  );
}

export function WelcomeScreen({
  zones = [],
  teasers = [],
  apkVersion = null,
  apkSizeBytes = null,
  apkFileName = null,
  apkAvailable,
}: {
  zones?: CampusZoneItem[];
  teasers?: AnonymizedTeaserItem[];
  apkVersion?: string | null;
  apkSizeBytes?: number | null;
  apkFileName?: string | null;
  apkAvailable?: boolean;
}) {
  const resolvedApkAvailable = apkAvailable ?? Boolean(apkVersion);
  const { user, loading } = useAuth();
  const { lang, t } = useLanguage();
  const router = useRouter();
  const didRedirectRef = useRef(false);
  const [infoModal, setInfoModal] = useState<InfoModalType>(null);
  const [isNative, setIsNative] = useState(false);

  useEffect(() => {
    setIsNative(isNativePlatform());
  }, []);

  useEffect(() => {
    if (!loading && user && !didRedirectRef.current) {
      didRedirectRef.current = true;
      router.replace(getDashboardPathForRole(user.role));
    }
  }, [loading, user, router]);

  if (loading || user) {
    if (isNative) {
      return <MobileWelcomeSkeleton />;
    }
    return (
      <>
        <div className="md:hidden">
          <MobileWelcomeSkeleton showApkPlaceholder />
        </div>
        <DesktopWelcomeSkeleton />
      </>
    );
  }

  if (isNative) {
    return <NativeWelcome />;
  }

  const desktopMetrics =
    lang === "bn"
      ? [
          { value: "২০ সেকেন্ড", label: "ছবি বা ভয়েস AI রিপোর্ট" },
          { value: "তাৎক্ষণিক", label: "জোন-ভিত্তিক পুশ অ্যালার্ট" },
          { value: "আগে / পরে", label: "পরিষ্কারের প্রমাণ ছবি" },
        ]
      : [
          { value: "20s", label: "Photo & voice AI report" },
          { value: "Live", label: "Zone-based staff dispatch" },
          { value: "100%", label: "After-cleanup proof" },
        ];

  return (
    <>
      <TabVisibilityWatcher />
      <div className="md:hidden">
        <NativeWelcome
          showApkDownload
          apkVersion={apkVersion}
          apkSizeBytes={apkSizeBytes}
          apkFileName={apkFileName}
          apkAvailable={resolvedApkAvailable}
        />
      </div>

      <div className="relative hidden min-h-[100dvh] flex-col overflow-x-clip bg-ledger-surface text-ledger-ink md:flex">
        <GradientBlob variant="hero" />

        <SmartMinimalHeader
          title={t.brand.name}
          titleAs="span"
          subtitle={t.brand.cityLabel}
          brandHref="/"
          maxWidthClass="max-w-6xl"
          bgClassName="bg-ledger-surface/90 backdrop-blur-md"
          extraRight={
            <nav
              aria-label={lang === "bn" ? "প্রাথমিক নেভিগেশন" : "Primary"}
              className="mr-1.5 flex items-center gap-1.5"
            >
              <a
                href="#how-it-works"
                className="inline-flex min-h-[38px] items-center rounded-xl px-3 text-xs font-semibold text-ledger-secondary transition hover:bg-ledger-recessed hover:text-ledger-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--teal-link)]"
              >
                {lang === "bn" ? "কাজের ধাপ" : "How it works"}
              </a>
              {zones.length > 0 ? (
                <a
                  href="#zones"
                  className="inline-flex min-h-[38px] items-center rounded-xl px-3 text-xs font-semibold text-ledger-secondary transition hover:bg-ledger-recessed hover:text-ledger-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--teal-link)]"
                >
                  {lang === "bn" ? "ক্যাম্পাস জোন" : "Zones"}
                </a>
              ) : null}
              <Link
                href="/download"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-ledger-border bg-ledger-canvas/70 px-3 text-xs font-semibold text-ledger-ink transition hover:border-ledger-tealLink/40 hover:bg-ledger-recessed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-tealLink"
              >
                <Download size={13} aria-hidden="true" />
                <span>{t.nav.downloadApk}</span>
                {apkVersion ? (
                  <span className="rounded-md bg-ledger-teal/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-ledger-tealLink">
                    {apkVersion}
                  </span>
                ) : null}
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-[38px] items-center rounded-xl bg-[var(--teal-card)] px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--teal-card-hover)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--teal-link)]"
              >
                {t.welcome.signInAction}
              </Link>
            </nav>
          }
        />

        <main className="relative z-10 flex-1">
          {/* Desktop Split Onboarding Hero */}
          <section className="mx-auto max-w-6xl px-6 pb-14 pt-10 lg:px-8 lg:pb-20 lg:pt-14">
            <div className="grid grid-cols-12 items-center gap-10 xl:gap-14">
              <div className="col-span-6">
                <div className="eco-fade-up inline-flex items-center rounded-full border border-ledger-glassBorder bg-ledger-canvas/85 px-3.5 py-1.5 text-xs font-semibold text-[var(--teal-link)] shadow-ledger">
                  <span>{t.welcome.badge}</span>
                </div>

                <h1 className="eco-fade-up mt-4 text-[2.5rem] font-extrabold leading-[1.15] tracking-[-0.03em] text-ledger-ink text-balance lg:text-[2.875rem]">
                  {t.welcome.whoAreYou}
                </h1>

                <p className="eco-fade-up mt-2.5 max-w-lg text-[0.9375rem] leading-relaxed text-ledger-secondary">
                  {lang === "bn"
                    ? "আপনার ভূমিকা নির্বাচন করে শুরু করুন—ছবি বা বাংলা ভয়েসে ময়লার রিপোর্ট দিন অথবা নির্ধারিত ভবনের কাজ গ্রহণ করে প্রমাণ ছবি জমা দিন।"
                    : "Choose your role to begin—report waste with AI photo or voice in 20 seconds, or accept assigned building cleanups with proof."}
                </p>

                <div className="eco-fade-up mt-6 max-w-[29rem]">
                  <RoleChoiceCards showHoverArrow />
                </div>

                <div className="eco-fade-up mt-5 flex flex-wrap items-center justify-between gap-3 max-w-[29rem]">
                  <SignInPrompt />
                  <Link
                    href="/download"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-ledger-muted transition hover:bg-ledger-recessed hover:text-ledger-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--teal-link)]"
                  >
                    <Download size={13} aria-hidden="true" />
                    <span>{t.welcome.downloadApk}</span>
                  </Link>
                </div>

                <ul className="eco-fade-up mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-ledger-border/70 pt-5 text-xs font-medium text-ledger-secondary">
                  <li className="flex items-center gap-1.5">
                    <BellRing
                      size={14}
                      className="text-[var(--teal-link)]"
                      aria-hidden="true"
                    />
                    <span>
                      {lang === "bn"
                        ? "তাৎক্ষণিক জোন অ্যালার্ট"
                        : "Instant zone alerts"}
                    </span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Camera
                      size={14}
                      className="text-[var(--teal-link)]"
                      aria-hidden="true"
                    />
                    <span>
                      {lang === "bn"
                        ? "আগে ও পরের প্রমাণ ছবি"
                        : "Before & after proof"}
                    </span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <ShieldCheck
                      size={14}
                      className="text-[var(--teal-link)]"
                      aria-hidden="true"
                    />
                    <span>
                      {lang === "bn"
                        ? "অনুমোদিত পরিচ্ছন্নতাকর্মী"
                        : "Admin-approved staff"}
                    </span>
                  </li>
                </ul>
              </div>

              <div className="col-span-6 flex flex-col items-center">
                <HeroOfferStack />

                <div className="mt-4 grid w-full max-w-[460px] grid-cols-3 gap-2.5">
                  {desktopMetrics.map((metric) => (
                    <div
                      key={metric.label}
                      className="rounded-2xl border border-ledger-border bg-ledger-canvas/65 px-3.5 py-3 text-center shadow-ledger"
                    >
                      <p className="font-mono text-sm font-bold tracking-tight tabular-nums text-[var(--teal-link)]">
                        {metric.value}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium leading-snug text-ledger-secondary">
                        {metric.label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* How It Works */}
          <section
            id="how-it-works"
            aria-labelledby="how-heading"
            className="border-t border-ledger-border/70 bg-ledger-canvas/55 py-12 lg:py-16"
          >
            <div className="mx-auto max-w-6xl px-6 lg:px-8">
              <Reveal>
                <div className="mb-8 max-w-2xl">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--teal-link)]">
                    {lang === "bn" ? "সহজ ও দ্রুত" : "Fast & accountable"}
                  </p>
                  <h2
                    id="how-heading"
                    className="mt-1 text-2xl font-extrabold tracking-tight text-ledger-ink sm:text-3xl"
                  >
                    {t.welcome.howItWorksTitle}
                  </h2>
                  <p className="mt-2 text-sm text-ledger-secondary">
                    {lang === "bn"
                      ? "ময়লা দেখা থেকে পরিষ্কারের প্রমাণ—চারটি পরিষ্কার ধাপে।"
                      : "From spotting a mess to verified after-cleanup proof in four clear steps."}
                  </p>
                </div>
              </Reveal>

              <HowItWorks />
            </div>
          </section>

          {/* Campus Zones Board */}
          {zones.length > 0 ? (
            <section
              id="zones"
              aria-labelledby="zones-heading"
              className="mx-auto max-w-6xl px-6 py-12 lg:px-8 lg:py-14"
            >
              <Reveal>
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--teal-link)]">
                      {lang === "bn" ? "ক্যাম্পাস নেটওয়ার্ক" : "Campus coverage"}
                    </p>
                    <h2
                      id="zones-heading"
                      className="mt-1 text-2xl font-extrabold tracking-tight text-ledger-ink sm:text-3xl"
                    >
                      {t.welcome.liveZonesTitle}
                    </h2>
                  </div>
                  <span className="inline-flex items-center rounded-full border border-ledger-border bg-ledger-surface px-3 py-1.5 font-mono text-xs font-semibold text-ledger-secondary shadow-ledger">
                    {zones.length}{" "}
                    {lang === "bn"
                      ? "সক্রিয় ভবন ও জোন"
                      : "active buildings & zones"}
                  </span>
                </div>
              </Reveal>

              <div className="grid grid-cols-3 gap-3 lg:grid-cols-5">
                {zones.slice(0, 10).map((zone, index) => (
                  <Reveal key={zone.id} delayMs={index * 30}>
                    <article className="flex h-full flex-col justify-between rounded-2xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger transition hover:-translate-y-0.5 hover:border-ledger-tealLink/35 hover:shadow-soft">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-lg bg-ledger-teal/15 px-2 py-0.5 font-mono text-xs font-bold text-ledger-tealLink">
                            {zone.code}
                          </span>
                          <Building2
                            size={15}
                            className="text-ledger-muted"
                            aria-hidden="true"
                          />
                        </div>
                        <h3 className="mt-3 text-sm font-bold tracking-tight text-ledger-ink">
                          {lang === "bn" ? zone.nameBn : zone.nameEn}
                        </h3>
                      </div>
                      <p className="mt-2 text-[11px] font-medium text-ledger-muted">
                        {getZoneTypeLabel(zone.type, lang)}
                      </p>
                    </article>
                  </Reveal>
                ))}
              </div>
            </section>
          ) : null}

          {/* Anonymized Campus Feed Teaser */}
          {teasers.length > 0 ? (
            <section
              aria-labelledby="community-teaser-heading"
              className="mx-auto max-w-6xl px-6 pb-14 pt-6 lg:px-8"
            >
              <Reveal>
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--teal-link)]">
                      {t.community.title}
                    </p>
                    <h2
                      id="community-teaser-heading"
                      className="mt-1 text-2xl font-extrabold tracking-tight text-ledger-ink sm:text-3xl"
                    >
                      {lang === "bn"
                        ? "সাম্প্রতিক ক্যাম্পাস রিপোর্ট"
                        : "Recent campus reports"}
                    </h2>
                  </div>
                  <Link
                    href="/login"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-ledger-border bg-ledger-surface px-4 text-xs font-bold text-[var(--teal-link)] shadow-ledger transition hover:bg-ledger-recessed"
                  >
                    {lang === "bn"
                      ? "রিপোর্ট ও সাপোর্ট করতে লগইন করুন"
                      : "Sign in to report & upvote"}{" "}
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </Reveal>

              <div className="grid grid-cols-3 gap-4">
                {teasers.map((item) => {
                  const meta = ISSUE_CATEGORY_META[item.category];
                  const locMeta = getCategoryMeta(item.category, lang);
                  return (
                    <Link
                      key={item.id}
                      href={`/community/posts/${item.id}`}
                      className="group flex flex-col justify-between rounded-2xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger transition hover:-translate-y-0.5 hover:border-ledger-tealLink/35 hover:shadow-soft"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full border border-ledger-border/70 px-2.5 py-0.5 text-[11px] font-semibold text-ledger-ink"
                            style={{ backgroundColor: `${meta.swatchColor}14` }}
                          >
                            <IssueCategoryGlyph category={item.category} size={13} />
                            {locMeta.short}
                          </span>
                          <span className="font-mono text-xs font-bold text-[var(--teal-link)]">
                            {item.zoneCode}
                          </span>
                        </div>
                        <h3 className="mt-2.5 line-clamp-1 text-sm font-bold text-ledger-ink group-hover:text-[var(--teal-link)]">
                          {item.title}
                        </h3>
                        <p className="mt-1 flex items-center gap-1 text-xs text-ledger-secondary">
                          <Building2
                            size={12}
                            className="text-[var(--teal-link)]"
                            aria-hidden="true"
                          />
                          {lang === "bn" ? item.zoneNameBn : item.zoneNameEn} ·{" "}
                          {item.floor}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-ledger-border/70 pt-3 text-xs">
                        <span className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-ledger-muted">
                          <span className="inline-flex items-center gap-1">
                            <Heart size={12} aria-hidden="true" /> {item.likeCount}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle size={12} aria-hidden="true" />{" "}
                            {item.commentCount}
                          </span>
                        </span>
                        <span className="rounded-full bg-ledger-recessed px-2 py-0.5 text-[11px] font-semibold text-ledger-ink">
                          {t.statuses[item.status]}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          ) : null}
        </main>

        {/* Desktop Footer */}
        <footer className="relative z-10 border-t border-ledger-border bg-ledger-canvas/70">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-7 lg:px-8">
            <div className="space-y-1">
              <Brand compact subtitle={t.brand.tagline} />
              <p className="text-xs text-ledger-muted">
                {lang === "bn"
                  ? "ক্যাম্পাস পরিচ্ছন্নতা রিপোর্টিং ও ডিসপ্যাচ প্ল্যাটফর্ম।"
                  : "Campus waste reporting, cleaning dispatch, and cleanliness tracking platform."}
              </p>
            </div>

            <nav
              aria-label="Footer"
              className="flex flex-wrap items-center gap-1 text-xs font-medium text-ledger-secondary"
            >
              <Link
                href="/download"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 transition hover:bg-ledger-recessed hover:text-ledger-ink"
              >
                <Download size={13} aria-hidden="true" />
                <span>{t.nav.downloadApk}</span>
              </Link>
              <button
                type="button"
                onClick={() => setInfoModal("support")}
                className="min-h-[44px] rounded-xl px-3 transition hover:bg-ledger-recessed hover:text-ledger-ink"
              >
                {lang === "bn" ? "সাপোর্ট" : "Support"}
              </button>
              <button
                type="button"
                onClick={() => setInfoModal("terms")}
                className="min-h-[44px] rounded-xl px-3 transition hover:bg-ledger-recessed hover:text-ledger-ink"
              >
                {lang === "bn" ? "নিয়মাবলি" : "Terms"}
              </button>
              <button
                type="button"
                onClick={() => setInfoModal("privacy")}
                className="min-h-[44px] rounded-xl px-3 transition hover:bg-ledger-recessed hover:text-ledger-ink"
              >
                {lang === "bn" ? "গোপনীয়তা" : "Privacy"}
              </button>
            </nav>
          </div>
        </footer>

        <BottomSheet
          open={infoModal !== null}
          onClose={() => setInfoModal(null)}
          title={
            infoModal === "support"
              ? "Clean Campus Support"
              : infoModal === "terms"
                ? "Campus Guidelines"
                : "Privacy Notice"
          }
        >
          <div className="space-y-3 text-xs leading-relaxed text-ledger-secondary">
            {infoModal === "support" ? (
              <p>
                Need help with a campus cleanliness report or staff account approval?
                Contact the Campus Sanitation Office at{" "}
                <span className="font-mono font-semibold text-ledger-ink">
                  support@cleancampus.bd
                </span>
                .
              </p>
            ) : infoModal === "terms" ? (
              <p>
                Clean Campus helps students, faculty, and cleaning staff keep campus
                buildings, halls, and common areas clean. Submit accurate locations
                and respectful community feedback.
              </p>
            ) : (
              <p>
                Your phone number is only shared between the reporter and the
                assigned cleaning staff member for active cleanup coordination.
              </p>
            )}
          </div>
        </BottomSheet>
      </div>
    </>
  );
}
