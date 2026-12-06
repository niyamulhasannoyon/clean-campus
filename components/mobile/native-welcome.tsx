"use client";

import { ArrowRight, GraduationCap } from "lucide-react";
import Link from "next/link";
import {
  MobileApkWelcomeCard,
  MobileHeaderApkPill,
} from "@/components/download/mobile-apk-card";
import { useLanguage } from "@/components/i18n/language-provider";
import { GradientBlob, TabVisibilityWatcher } from "@/components/marketing/gradient-blob";
import { SmartMinimalHeader } from "@/components/mobile/minimal-header";
import { triggerHaptic } from "@/lib/native";

export function BroomIcon({
  size,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M20 4 12.5 11.5" />
      <path d="M11 10 14 13 9 20 4 15Z" />
      <path d="M5.6 16.6 7.4 14.8" />
      <path d="M7.4 18.4 9.2 16.6" />
    </svg>
  );
}

export function RoleChoiceCards({
  showHoverArrow = false,
}: {
  showHoverArrow?: boolean;
}) {
  const { t } = useLanguage();

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/register?role=MEMBER"
        onClick={() => void triggerHaptic("light")}
        className="group flex min-h-[7.5rem] w-full items-center gap-5 rounded-[1.375rem] bg-[var(--teal-card)] px-6 py-5 text-[var(--teal-card-fg)] shadow-soft transition-[transform,background-color,box-shadow] duration-150 hover:bg-[var(--teal-card-hover)] hover:shadow-elevated active:scale-[0.985] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-teal/35 focus-visible:ring-offset-2 focus-visible:ring-offset-ledger-surface"
      >
        <GraduationCap
          className="h-9 w-9 shrink-0 text-white transition-transform duration-150 group-hover:scale-105"
          strokeWidth={1.85}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-[1.375rem] font-bold leading-[1.28] tracking-[-0.015em] text-white">
            {t.welcome.memberRoleTitle}
          </span>
          <span className="mt-1 block text-[0.9375rem] font-bold leading-snug text-white/95">
            {t.welcome.memberRoleSubtitle}
          </span>
          <span className="mt-1 block text-[0.875rem] font-normal leading-relaxed text-[var(--teal-card-muted)]">
            {t.welcome.memberRoleActionDesc}
          </span>
        </span>
        {showHoverArrow ? (
          <ArrowRight
            size={18}
            aria-hidden="true"
            className="shrink-0 text-white/75 transition-transform duration-150 group-hover:translate-x-1 group-hover:text-white"
          />
        ) : null}
      </Link>

      <Link
        href="/register?role=STAFF"
        onClick={() => void triggerHaptic("light")}
        className="group flex min-h-[7.5rem] w-full items-center gap-5 rounded-[1.375rem] border border-[var(--role-card-border)] bg-ledger-surface px-6 py-5 text-ledger-ink shadow-ledger transition-[transform,border-color,background-color,box-shadow] duration-150 hover:border-ledger-tealLink/50 hover:bg-ledger-recessed/40 hover:shadow-soft active:scale-[0.985] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-tealLink/30 focus-visible:ring-offset-2 focus-visible:ring-offset-ledger-surface"
      >
        <BroomIcon className="h-9 w-9 shrink-0 text-ledger-ink transition-transform duration-150 group-hover:scale-105" />
        <span className="min-w-0 flex-1">
          <span className="block text-[1.375rem] font-bold leading-[1.28] tracking-[-0.015em] text-ledger-ink">
            {t.welcome.staffRoleTitle}
          </span>
          <span className="mt-1 block text-[0.9375rem] font-bold leading-snug text-ledger-ink">
            {t.welcome.staffRoleSubtitle}
          </span>
          <span className="mt-1 block text-[0.875rem] font-normal leading-relaxed text-ledger-secondary">
            {t.welcome.staffRoleActionDesc}
          </span>
        </span>
        {showHoverArrow ? (
          <ArrowRight
            size={18}
            aria-hidden="true"
            className="shrink-0 text-ledger-muted transition-transform duration-150 group-hover:translate-x-1 group-hover:text-ledger-ink"
          />
        ) : null}
      </Link>
    </div>
  );
}

export function SignInPrompt({ className = "" }: { className?: string }) {
  const { t } = useLanguage();

  return (
    <p className={`text-[0.9375rem] font-medium text-ledger-secondary ${className}`}>
      {t.welcome.haveAccountQuestion}{" "}
      <Link
        href="/login"
        onClick={() => void triggerHaptic("light")}
        className="inline-flex min-h-[44px] items-center rounded-lg px-1 font-bold text-[var(--teal-link)] underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--teal-link)]"
      >
        {t.welcome.signInAction}
      </Link>
    </p>
  );
}

export function NativeWelcome({
  showApkDownload = false,
  apkVersion = null,
  apkSizeBytes = null,
  apkFileName = null,
  apkAvailable = false,
}: {
  showApkDownload?: boolean;
  apkVersion?: string | null;
  apkSizeBytes?: number | null;
  apkFileName?: string | null;
  apkAvailable?: boolean;
} = {}) {
  const { lang, t } = useLanguage();

  return (
    <div className="relative flex min-h-[100dvh] flex-col justify-between overflow-x-clip bg-ledger-surface text-ledger-ink">
      <TabVisibilityWatcher />
      <GradientBlob variant="subtle" />

      <div className="relative z-10 flex flex-1 flex-col justify-between">
        <SmartMinimalHeader
          title={t.brand.name}
          titleAs="span"
          subtitle={lang === "bn" ? "ক্যাম্পাস · লাইভ" : "Campus · Live"}
          maxWidthClass="max-w-5xl"
          bgClassName="bg-ledger-surface/90 backdrop-blur-md"
          extraRight={showApkDownload ? <MobileHeaderApkPill /> : undefined}
        />

        <main
          className={`mx-auto flex w-full max-w-[29rem] flex-1 flex-col justify-center px-6 ${
            showApkDownload ? "py-5" : "py-8"
          }`}
        >
          <h1
            className={`${
              showApkDownload ? "mb-5" : "mb-7"
            } text-[2.25rem] font-extrabold leading-[1.18] tracking-[-0.025em] text-ledger-ink text-balance sm:text-[2.5rem]`}
          >
            {t.welcome.whoAreYou}
          </h1>

          <RoleChoiceCards />

          {showApkDownload ? (
            <div className="mt-5">
              <MobileApkWelcomeCard
                apkVersion={apkVersion}
                apkSizeBytes={apkSizeBytes}
                apkFileName={apkFileName}
                apkAvailable={apkAvailable}
              />
            </div>
          ) : null}
        </main>

        <footer
          className={`px-6 pt-3 text-center ${
            showApkDownload
              ? "pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]"
              : "pb-[max(2.25rem,env(safe-area-inset-bottom,0px))]"
          }`}
        >
          <SignInPrompt />
        </footer>
      </div>
    </div>
  );
}
