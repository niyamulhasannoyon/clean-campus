"use client";

import {
  ArrowRight,
  BellRing,
  Building2,
  Camera,
  CheckCircle2,
  Download,
  GraduationCap,
  Heart,
  MessageCircle,
  ShieldCheck,
  Sparkles,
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
import { NativeWelcome } from "@/components/mobile/native-welcome";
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

function NativeWelcomeSkeleton() {
  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-ledger-canvas text-ledger-ink">
      <header className="border-b border-ledger-border/80 bg-ledger-canvas pt-[env(safe-area-inset-top,0px)]">
        <div className="flex h-14 items-center justify-between gap-2 px-4">
          <div className="flex items-center gap-2.5">
            <BrandMark size={32} />
            <div className="space-y-1">
              <SkeletonBlock className="h-3.5 w-20 rounded-md" />
              <SkeletonBlock className="h-2.5 w-24 rounded-md" />
            </div>
          </div>
          <div className="flex items-center gap-1">
            <SkeletonBlock className="h-7 w-11 rounded-full" />
            <SkeletonBlock className="h-9 w-9 rounded-full" />
          </div>
        </div>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-10">
        <div className="flex w-full max-w-[340px] flex-col items-center gap-3">
          <SkeletonBlock className="h-10 w-56 rounded-2xl" />
          <SkeletonBlock className="h-10 w-64 rounded-2xl" />
          <SkeletonBlock className="mt-2 h-1 w-14 rounded-full" />
        </div>
      </main>
      <footer className="border-t border-ledger-border bg-ledger-surface/95 px-4 pt-3.5 pb-[max(1.1rem,env(safe-area-inset-bottom,0px))]">
        <div className="mx-auto max-w-md space-y-2.5">
          <SkeletonBlock className="h-[52px] w-full rounded-2xl" />
          <SkeletonBlock className="h-12 w-full rounded-2xl" />
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <SkeletonBlock className="h-10 w-full rounded-xl" />
            <SkeletonBlock className="h-10 w-full rounded-xl" />
          </div>
        </div>
      </footer>
    </div>
  );
}

export function WelcomeScreen({
  zones,
  teasers = [],
  apkVersion = null,
}: {
  zones: CampusZoneItem[];
  teasers?: AnonymizedTeaserItem[];
  apkVersion?: string | null;
}) {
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
      return <NativeWelcomeSkeleton />;
    }
    return (
      <>
        <div className="md:hidden">
          <NativeWelcomeSkeleton />
        </div>
        <div className="hidden min-h-[100dvh] bg-ledger-canvas md:block">
          <div className="mx-auto flex min-h-[100dvh] w-full max-w-6xl flex-col px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] sm:px-6 lg:px-8">
            <header className="flex items-center justify-between py-2">
              <Brand />
              <SkeletonBlock className="h-9 w-28 rounded-full" />
            </header>
            <div className="my-auto grid grid-cols-1 gap-8 py-10 lg:grid-cols-12 lg:items-center">
              <div className="space-y-4 lg:col-span-7">
                <SkeletonBlock className="h-6 w-48 rounded-full" />
                <SkeletonBlock className="h-12 w-full max-w-lg" />
                <SkeletonBlock className="h-5 w-4/5 max-w-md" />
                <div className="flex gap-3 pt-2">
                  <SkeletonBlock className="h-12 w-40 rounded-2xl" />
                  <SkeletonBlock className="h-12 w-32 rounded-2xl" />
                </div>
              </div>
              <div className="space-y-4 lg:col-span-5">
                <HeroLedgerSkeleton />
                <ListingCardSkeleton />
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (isNative) {
    return <NativeWelcome />;
  }

  return (
    <>
      <TabVisibilityWatcher />
      <div className="md:hidden">
        <NativeWelcome />
      </div>
      <div className="relative hidden min-h-[100dvh] overflow-x-clip bg-ledger-canvas text-ledger-ink md:block">
        <GradientBlob variant="hero" />

        {/* Top Navigation Bar */}
        <SmartMinimalHeader
          title={t.brand.name}
          subtitle={
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500"
              />
              {t.brand.cityLabel}
            </span>
          }
          brandHref="/"
          maxWidthClass="max-w-6xl"
        />

        <main className="relative z-10">
          {/* Hero Section */}
          <section className="mx-auto max-w-6xl px-4 pb-12 pt-8 sm:px-6 sm:pt-12 lg:px-8 lg:pb-20 lg:pt-16">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-6">
                <div
                  style={{ animationDelay: "0ms" }}
                  className="eco-fade-up inline-flex items-center gap-2 rounded-full border border-ledger-glassBorder bg-ledger-surface px-3.5 py-1.5 text-xs font-semibold text-ledger-accentInk shadow-ledger"
                >
                  <Sparkles size={13} aria-hidden="true" />
                  <span>{t.welcome.badge}</span>
                </div>

                <h1
                  style={{ animationDelay: "70ms" }}
                  className="eco-fade-up mt-5 text-[30px] font-extrabold leading-[1.08] tracking-[-0.035em] text-ledger-ink sm:text-[40px] lg:text-[48px]"
                >
                  {lang === "bn" ? (
                    <>
                      আমাদের ক্যাম্পাস{" "}
                      <span className="eco-hero-gradient-text">
                        পরিচ্ছন্ন রাখুন।
                      </span>
                    </>
                  ) : (
                    <>
                      Keep every corner of{" "}
                      <span className="eco-hero-gradient-text">
                        our campus clean.
                      </span>
                    </>
                  )}
                </h1>

                <p
                  style={{ animationDelay: "140ms" }}
                  className="eco-fade-up mt-4 max-w-xl text-sm leading-relaxed text-ledger-secondary sm:text-base"
                >
                  {t.welcome.heroSubtitle}
                </p>

                <div
                  style={{ animationDelay: "210ms" }}
                  className="eco-fade-up mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center"
                >
                  <Link
                    href="/register"
                    className="eco-btn-shimmer group inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-ledger-forest px-6 text-[15px] font-semibold text-ledger-forestInk shadow-soft transition-[transform,background-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:bg-ledger-forestHover hover:shadow-glow active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
                  >
                    <span>{t.common.createAccount}</span>
                    <ArrowRight
                      size={17}
                      aria-hidden="true"
                      className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                    />
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex min-h-[52px] shrink-0 items-center justify-center whitespace-nowrap rounded-2xl border border-ledger-border bg-ledger-surface px-6 text-[15px] font-semibold text-ledger-ink shadow-ledger transition-[transform,background-color,border-color] duration-150 hover:border-ledger-forest/35 hover:bg-ledger-recessed active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
                  >
                    {t.common.signIn}
                  </Link>
                  <Link
                    href="/download"
                    className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-ledger-glassBorder bg-ledger-recessed/70 px-5 text-[15px] font-semibold text-ledger-accentInk transition hover:bg-ledger-recessed active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
                  >
                    <Download size={16} aria-hidden="true" className="shrink-0" />
                    <span>{t.welcome.downloadApk}</span>
                    {apkVersion ? (
                      <span className="shrink-0 rounded-lg bg-ledger-forest/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-ledger-accentInk">
                        {apkVersion}
                      </span>
                    ) : null}
                  </Link>
                </div>

                <ul
                  style={{ animationDelay: "280ms" }}
                  className="eco-fade-up mt-7 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs font-medium text-ledger-secondary"
                >
                  <li className="flex items-center gap-1.5">
                    <BellRing
                      size={15}
                      className="text-ledger-accentInk"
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
                      size={15}
                      className="text-ledger-accentInk"
                      aria-hidden="true"
                    />
                    <span>
                      {lang === "bn"
                        ? "আগে ও পরের প্রমাণ ছবি"
                        : "Before & after proof photos"}
                    </span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <ShieldCheck
                      size={15}
                      className="text-ledger-accentInk"
                      aria-hidden="true"
                    />
                    <span>
                      {lang === "bn"
                        ? "অনুমোদিত পরিচ্ছন্নতাকর্মী"
                        : "Admin-approved cleaning staff"}
                    </span>
                  </li>
                </ul>
              </div>

              <div
                style={{ animationDelay: "180ms" }}
                className="eco-fade-up lg:col-span-6"
              >
                <HeroOfferStack />
              </div>
            </div>
          </section>

          {/* Campus Zones Board */}
          {zones.length > 0 ? (
            <section
              id="zones"
              aria-labelledby="zones-heading"
              className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14"
            >
              <Reveal>
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-ledger-accentInk">
                      {lang === "bn" ? "ক্যাম্পাস নেটওয়ার্ক" : "Campus coverage"}
                    </p>
                    <h2
                      id="zones-heading"
                      className="mt-1 text-2xl font-extrabold tracking-tight text-ledger-ink sm:text-3xl"
                    >
                      {t.welcome.liveZonesTitle}
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-ledger-border bg-ledger-surface px-3 py-1.5 font-mono text-xs font-semibold text-ledger-secondary shadow-ledger">
                    <span
                      className="h-2 w-2 rounded-full bg-emerald-500"
                      aria-hidden="true"
                    />
                    {zones.length}{" "}
                    {lang === "bn" ? "সক্রিয় ভবন ও জোন" : "active buildings & zones"}
                  </span>
                </div>
              </Reveal>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
                {zones.slice(0, 10).map((zone, index) => (
                  <Reveal key={zone.id} delayMs={index * 35}>
                    <article className="flex h-full flex-col justify-between rounded-2xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger transition hover:-translate-y-0.5 hover:border-ledger-forest/30 hover:shadow-soft">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-lg bg-ledger-forest/10 px-2 py-0.5 font-mono text-xs font-bold text-ledger-accentInk">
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
              className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8"
            >
              <Reveal>
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-ledger-accentInk">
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
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-ledger-border bg-ledger-surface px-4 text-xs font-bold text-ledger-accentInk shadow-ledger transition hover:bg-ledger-recessed"
                  >
                    {lang === "bn"
                      ? "রিপোর্ট ও সাপোর্ট করতে লগইন করুন"
                      : "Sign in to report & upvote"}{" "}
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </Reveal>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {teasers.map((item) => {
                  const meta = ISSUE_CATEGORY_META[item.category];
                  const locMeta = getCategoryMeta(item.category, lang);
                  return (
                    <Link
                      key={item.id}
                      href={`/community/posts/${item.id}`}
                      className="group flex flex-col justify-between rounded-2xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger transition hover:-translate-y-0.5 hover:border-ledger-forest/35 hover:shadow-soft"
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
                          <span className="font-mono text-xs font-bold text-ledger-accentInk">
                            {item.zoneCode}
                          </span>
                        </div>
                        <h3 className="mt-2.5 line-clamp-1 text-sm font-bold text-ledger-ink group-hover:text-ledger-accentInk">
                          {item.title}
                        </h3>
                        <p className="mt-1 flex items-center gap-1 text-xs text-ledger-secondary">
                          <Building2 size={12} className="text-ledger-accentInk" />
                          {lang === "bn" ? item.zoneNameBn : item.zoneNameEn} ·{" "}
                          {item.floor}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-ledger-border/70 pt-3 text-xs">
                        <span className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-ledger-muted">
                          <span className="inline-flex items-center gap-1">
                            <Heart size={12} /> {item.likeCount}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle size={12} /> {item.commentCount}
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

          {/* How It Works */}
          <section
            id="how-it-works"
            aria-labelledby="how-heading"
            className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-16"
          >
            <Reveal>
              <div className="mb-8 max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-wider text-ledger-accentInk">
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
          </section>

          {/* Two Audience Cards */}
          <section
            id="get-started"
            aria-labelledby="audience-heading"
            className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14"
          >
            <Reveal>
              <div className="mb-6">
                <p className="text-xs font-bold uppercase tracking-wider text-ledger-accentInk">
                  {lang === "bn" ? "আপনার ভূমিকা" : "Choose your role"}
                </p>
                <h2
                  id="audience-heading"
                  className="mt-1 text-2xl font-extrabold tracking-tight text-ledger-ink sm:text-3xl"
                >
                  {lang === "bn"
                    ? "ক্যাম্পাসের সবার জন্য তৈরি"
                    : "Built for everyone on campus"}
                </h2>
              </div>
            </Reveal>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <Reveal delayMs={40}>
                <Link
                  href="/register?role=MEMBER"
                  className="group flex h-full flex-col justify-between rounded-3xl border border-ledger-border bg-ledger-surface p-6 shadow-soft transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-ledger-forest/40 hover:shadow-elevated focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus sm:p-7"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ledger-forest/10 text-ledger-accentInk">
                        <GraduationCap size={22} aria-hidden="true" />
                      </span>
                      <span className="rounded-full border border-ledger-border bg-ledger-recessed px-3 py-1 text-[11px] font-semibold text-ledger-secondary">
                        {t.roles.MEMBER}
                      </span>
                    </div>
                    <h3 className="mt-5 text-xl font-extrabold tracking-tight text-ledger-ink">
                      {t.welcome.memberCardTitle}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ledger-secondary">
                      {t.welcome.memberCardDesc}
                    </p>
                    <ul className="mt-4 space-y-2 text-xs font-medium text-ledger-secondary">
                      <li className="flex items-center gap-2">
                        <CheckCircle2
                          size={15}
                          className="shrink-0 text-ledger-accentInk"
                          aria-hidden="true"
                        />
                        <span>
                          {lang === "bn"
                            ? "ছবি বা বাংলা ভয়েসে ২০ সেকেন্ডেই রিপোর্ট"
                            : "Photo AI & Bangla voice auto-fill reporting"}
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2
                          size={15}
                          className="shrink-0 text-ledger-accentInk"
                          aria-hidden="true"
                        />
                        <span>
                          {lang === "bn"
                            ? "পরিষ্কার শেষে আগে/পরের ছবি যাচাই ও রেটিং"
                            : "Inspect before/after proof & reopen if not cleaned"}
                        </span>
                      </li>
                    </ul>
                  </div>

                  <div className="mt-6 flex items-center gap-2 text-sm font-bold text-ledger-accentInk">
                    <span>
                      {lang === "bn"
                        ? "সদস্য হিসেবে যোগ দিন"
                        : "Join as Campus Member"}
                    </span>
                    <ArrowRight
                      size={16}
                      aria-hidden="true"
                      className="transition-transform duration-150 group-hover:translate-x-1"
                    />
                  </div>
                </Link>
              </Reveal>

              <Reveal delayMs={110}>
                <Link
                  href="/register?role=STAFF"
                  className="group flex h-full flex-col justify-between rounded-3xl border border-ledger-glassBorder bg-hero-gradient p-6 text-white shadow-elevated transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-glow focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus sm:p-7"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-white">
                        <Sparkles size={22} aria-hidden="true" />
                      </span>
                      <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/90">
                        {t.roles.STAFF}
                      </span>
                    </div>
                    <h3 className="mt-5 text-xl font-extrabold tracking-tight text-white">
                      {t.welcome.staffCardTitle}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-white/85">
                      {t.welcome.staffCardDesc}
                    </p>
                    <ul className="mt-4 space-y-2 text-xs font-medium text-white/90">
                      <li className="flex items-center gap-2">
                        <CheckCircle2
                          size={15}
                          className="shrink-0 text-emerald-300"
                          aria-hidden="true"
                        />
                        <span>
                          {lang === "bn"
                            ? "শুধু নিজের নির্ধারিত ভবনের কাজগুলো দেখুন"
                            : "Filter tasks by your assigned campus buildings"}
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2
                          size={15}
                          className="shrink-0 text-emerald-300"
                          aria-hidden="true"
                        />
                        <span>
                          {lang === "bn"
                            ? "সহজ বাংলায় বড় কার্ড ও এক ট্যাপে কাজ গ্রহণ"
                            : "One-tap task acceptance & after-cleanup photo proof"}
                        </span>
                      </li>
                    </ul>
                  </div>

                  <div className="mt-6 flex items-center gap-2 text-sm font-bold text-white">
                    <span>
                      {lang === "bn"
                        ? "পরিচ্ছন্নতাকর্মী হিসেবে নিবন্ধন"
                        : "Join as Cleaning Staff"}
                    </span>
                    <ArrowRight
                      size={16}
                      aria-hidden="true"
                      className="transition-transform duration-150 group-hover:translate-x-1"
                    />
                  </div>
                </Link>
              </Reveal>
            </div>
          </section>
        </main>

        {/* Footer */}
        <footer className="border-t border-ledger-border bg-ledger-surface/60">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom,0px))] sm:flex-row sm:items-center sm:px-6 lg:px-8">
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
                Need help with a campus cleanliness report or staff account approval? Contact the Campus Sanitation Office at{" "}
                <span className="font-mono font-semibold text-ledger-ink">
                  support@cleancampus.bd
                </span>
                .
              </p>
            ) : infoModal === "terms" ? (
              <p>
                Clean Campus helps students, faculty, and cleaning staff keep campus buildings, halls, and common areas clean. Submit accurate locations and respectful community feedback.
              </p>
            ) : (
              <p>
                Your phone number is only shared between the reporter and the assigned cleaning staff member for active cleanup coordination.
              </p>
            )}
          </div>
        </BottomSheet>
      </div>
    </>
  );
}
