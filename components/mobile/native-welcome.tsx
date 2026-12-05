"use client";

import { Download, GraduationCap } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "@/components/i18n/language-provider";
import { triggerHaptic } from "@/lib/native";

function BroomIcon({ className = "" }: { className?: string }) {
  return (
    <svg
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

export function NativeWelcome({
  isNative = false,
  apkVersion = null,
}: {
  isNative?: boolean;
  apkVersion?: string | null;
}) {
  const { lang, toggleLang, t } = useLanguage();

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-ledger-surface text-ledger-ink">
      <header className="pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 pb-3 pt-5 sm:px-8 sm:pt-7">
          <span className="text-[1.1875rem] font-extrabold tracking-[-0.025em] text-ledger-ink">
            Clean Campus
          </span>

          <button
            type="button"
            onClick={() => {
              void triggerHaptic("light");
              toggleLang();
            }}
            aria-label={
              lang === "bn" ? "Switch to English" : "বাংলায় পরিবর্তন করুন"
            }
            className="-mr-3 inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-[0.9375rem] font-medium text-ledger-ink transition-[background-color,transform] duration-150 hover:bg-ledger-recessed active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--teal-link)]"
          >
            {lang === "bn" ? "English" : "বাংলা"}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[29rem] flex-1 flex-col justify-center px-6 py-8">
        <h1 className="mb-7 text-[2.25rem] font-extrabold leading-[1.18] tracking-[-0.025em] text-ledger-ink text-balance sm:text-[2.5rem]">
          {t.welcome.whoAreYou}
        </h1>

        <div className="flex flex-col gap-4">
          <Link
            href="/register?role=MEMBER"
            onClick={() => void triggerHaptic("light")}
            className="group flex min-h-[7.5rem] w-full items-center gap-5 rounded-[1.375rem] bg-[var(--teal-card)] px-6 py-5 text-[var(--teal-card-fg)] shadow-soft transition-[transform,background-color,box-shadow] duration-150 hover:bg-[var(--teal-card-hover)] hover:shadow-elevated active:scale-[0.985] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--teal-card)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-ledger-surface"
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
          </Link>

          <Link
            href="/register?role=STAFF"
            onClick={() => void triggerHaptic("light")}
            className="group flex min-h-[7.5rem] w-full items-center gap-5 rounded-[1.375rem] border border-[var(--role-card-border)] bg-ledger-surface px-6 py-5 text-ledger-ink shadow-ledger transition-[transform,border-color,background-color,box-shadow] duration-150 hover:border-[var(--teal-link)]/50 hover:bg-ledger-recessed/40 hover:shadow-soft active:scale-[0.985] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--teal-link)]/30 focus-visible:ring-offset-2 focus-visible:ring-offset-ledger-surface"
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
          </Link>
        </div>
      </main>

      <footer className="px-6 pb-[max(2.25rem,env(safe-area-inset-bottom,0px))] pt-3 text-center">
        <p className="text-[0.9375rem] font-medium text-ledger-secondary">
          {t.welcome.haveAccountQuestion}{" "}
          <Link
            href="/login"
            onClick={() => void triggerHaptic("light")}
            className="inline-flex min-h-[44px] items-center rounded-lg px-1 font-bold text-[var(--teal-link)] underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--teal-link)]"
          >
            {t.welcome.signInAction}
          </Link>
        </p>

        {!isNative ? (
          <div className="mt-0.5">
            <Link
              href="/download"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ledger-muted transition hover:text-ledger-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--teal-link)]"
            >
              <Download size={13} aria-hidden="true" />
              <span>
                {t.welcome.downloadApk}
                {apkVersion ? ` (${apkVersion})` : ""}
              </span>
            </Link>
          </div>
        ) : null}
      </footer>
    </div>
  );
}
