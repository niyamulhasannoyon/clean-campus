"use client";

import { ArrowRight, GraduationCap, Sparkles } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "@/components/i18n/language-provider";
import { SmartMinimalHeader } from "@/components/mobile/minimal-header";
import { triggerHaptic } from "@/lib/native";

export function NativeWelcome() {
  const { lang, t } = useLanguage();

  return (
    <div className="relative flex min-h-[100dvh] flex-col justify-between overflow-x-clip bg-ledger-canvas text-ledger-ink">
      <div
        aria-hidden="true"
        className="eco-blob-drift pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full opacity-35 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(16,185,129,0.28) 0%, transparent 70%)",
        }}
      />

      <SmartMinimalHeader
        title={t.brand.name}
        subtitle={
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500"
            />
            {lang === "bn" ? "ক্যাম্পাস · লাইভ" : "Campus · Live"}
          </span>
        }
      />

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        <div
          aria-hidden="true"
          className="eco-float pointer-events-none absolute h-48 w-48 rounded-full opacity-25 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(16,185,129,0.32) 0%, transparent 70%)",
          }}
        />
        <div className="relative mx-auto flex w-full max-w-[340px] flex-col items-center">
          <h1 className="text-[32px] font-extrabold leading-[1.15] tracking-[-0.035em] text-balance sm:text-[36px]">
            {lang === "bn" ? (
              <>
                <span
                  style={{ animationDelay: "60ms" }}
                  className="eco-fade-up block text-ledger-ink"
                >
                  আমাদের ক্যাম্পাস
                </span>
                <span
                  style={{ animationDelay: "180ms" }}
                  className="eco-fade-up eco-hero-gradient-text mt-1 block"
                >
                  পরিচ্ছন্ন রাখুন।
                </span>
              </>
            ) : (
              <>
                <span
                  style={{ animationDelay: "60ms" }}
                  className="eco-fade-up block text-ledger-ink"
                >
                  Keep every corner
                </span>
                <span
                  style={{ animationDelay: "180ms" }}
                  className="eco-fade-up eco-hero-gradient-text mt-1 block"
                >
                  of campus clean.
                </span>
              </>
            )}
          </h1>
          <span
            aria-hidden="true"
            style={{ animationDelay: "300ms" }}
            className="eco-line-expand mt-5 h-1 w-14 rounded-full bg-gradient-to-r from-emerald-700 via-emerald-500 to-emerald-400"
          />
        </div>
      </main>

      <footer
        style={{ animationDelay: "320ms" }}
        className="eco-fade-up relative z-10 border-t border-ledger-border bg-ledger-surface/95 px-4 pt-3.5 pb-[max(1.1rem,env(safe-area-inset-bottom,0px))] backdrop-blur-md"
      >
        <div className="mx-auto max-w-md space-y-2.5">
          <Link
            href="/register"
            onClick={() => void triggerHaptic("light")}
            className="eco-btn-shimmer flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-ledger-forest px-4 text-[15px] font-semibold text-ledger-forestInk shadow-soft transition active:scale-[0.98]"
          >
            {t.common.createAccount}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>

          <Link
            href="/login"
            onClick={() => void triggerHaptic("light")}
            className="flex h-12 w-full items-center justify-center rounded-2xl border border-ledger-border bg-ledger-canvas px-4 text-sm font-semibold text-ledger-ink transition active:scale-[0.98]"
          >
            {t.common.signIn}
          </Link>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <Link
              href="/register?role=MEMBER"
              onClick={() => void triggerHaptic("light")}
              className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-ledger-recessed px-3 text-xs font-semibold text-ledger-secondary transition active:scale-[0.98]"
            >
              <GraduationCap
                size={13}
                className="text-ledger-accentInk"
                aria-hidden="true"
              />
              {t.roles.MEMBER}
            </Link>
            <Link
              href="/register?role=STAFF"
              onClick={() => void triggerHaptic("light")}
              className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-ledger-recessed px-3 text-xs font-semibold text-ledger-secondary transition active:scale-[0.98]"
            >
              <Sparkles
                size={13}
                className="text-ledger-accentInk"
                aria-hidden="true"
              />
              {t.roles.STAFF}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
