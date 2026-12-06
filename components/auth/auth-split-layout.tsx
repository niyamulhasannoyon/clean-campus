"use client";

import { BellRing, Camera, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { MobileApkCompactStrip } from "@/components/download/mobile-apk-card";
import { useLanguage } from "@/components/i18n/language-provider";
import { GradientBlob, TabVisibilityWatcher } from "@/components/marketing/gradient-blob";
import { HeroOfferStack } from "@/components/marketing/hero-offer-stack";
import { SmartMinimalHeader } from "@/components/mobile/minimal-header";
import { Brand } from "@/components/site/brand";

interface AuthSplitLayoutProps {
  children: ReactNode;
  mode: "login" | "register";
  backHref?: string;
}

export function AuthSplitLayout({
  children,
  mode,
  backHref = "/",
}: AuthSplitLayoutProps) {
  const { lang, t } = useLanguage();

  return (
    <div className="min-h-[100dvh] bg-ledger-canvas text-ledger-ink lg:grid lg:grid-cols-12">
      <TabVisibilityWatcher />

      <div className="relative flex min-h-[100dvh] flex-col overflow-hidden lg:col-span-6">
        <GradientBlob variant="subtle" />
        <div className="relative z-10 flex flex-1 flex-col">
          <SmartMinimalHeader
            title={t.brand.name}
            subtitle={mode === "login" ? t.common.signIn : t.common.createAccount}
            backHref={backHref}
            backLabel={t.notFound.goHome}
          />

          <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center px-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] sm:px-8 sm:py-8">
            <div className="rounded-3xl border border-ledger-border bg-ledger-surface p-5 shadow-soft max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none sm:p-7">
              {children}
            </div>
            <MobileApkCompactStrip
              title={t.download.authCardTitle}
              subtitle={t.download.authCardSubtitle}
              className="mt-5 lg:hidden"
            />
          </main>
        </div>
      </div>

      <aside
        aria-label="Clean Campus highlights"
        className="relative hidden overflow-hidden bg-hero-gradient p-10 text-white lg:col-span-6 lg:flex lg:flex-col lg:justify-between xl:p-14"
      >
        <div
          aria-hidden="true"
          className="eco-blob-drift pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full will-change-transform"
          style={{
            background:
              "radial-gradient(circle, rgba(255,255,255,0.2) 0%, transparent 70%)",
          }}
        />
        <div
          aria-hidden="true"
          className="eco-blob-drift-alt pointer-events-none absolute -bottom-28 -left-20 h-96 w-96 rounded-full will-change-transform"
          style={{
            background:
              "radial-gradient(circle, rgba(52,211,153,0.28) 0%, transparent 70%)",
          }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <Brand inverted subtitle={t.brand.tagline} />
          <span className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white/95">
            {lang === "bn" ? "ক্যাম্পাস · লাইভ" : "Campus · Live"}
          </span>
        </div>

        <div className="relative z-10 my-auto py-8">
          <div className="mb-6 max-w-md">
            <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-white">
              {mode === "login"
                ? lang === "bn"
                  ? "ক্যাম্পাসের পরিচ্ছন্নতা, এক জায়গায় সব আপডেট।"
                  : "Keep every building and hall spotless."
                : lang === "bn"
                  ? "শিক্ষার্থী ও পরিচ্ছন্নতাকর্মীদের একত্রিত প্ল্যাটফর্ম।"
                  : "One platform for campus members and cleaning teams."}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-white/80">
              {mode === "login"
                ? lang === "bn"
                  ? "ভবন ও তলা অনুযায়ী ময়লার রিপোর্ট দেখুন, কর্মী ডিসপ্যাচ ট্র্যাক করুন এবং পরিষ্কার শেষে প্রমাণ ছবি দেখুন।"
                  : "Report overflowing bins or corridor messes in seconds, track staff response, and verify after-cleanup photos."
                : lang === "bn"
                  ? "শিক্ষার্থী, শিক্ষক ও পরিচ্ছন্নতাকর্মী মামা—সবাই মিলে আমাদের ক্যাম্পাস পরিচ্ছন্ন রাখি।"
                  : "Join students, faculty, and campus sanitation staff working together for a cleaner campus."}
            </p>
          </div>

          <div className="pointer-events-none select-none">
            <HeroOfferStack />
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-3 border-t border-white/15 pt-5 text-xs">
          <div className="flex items-center gap-2 text-white/90">
            <BellRing size={16} className="shrink-0 text-emerald-300" aria-hidden="true" />
            <span className="font-medium">
              {lang === "bn" ? "জোন পুশ অ্যালার্ট" : "Zone push alerts"}
            </span>
          </div>
          <div className="flex items-center gap-2 text-white/90">
            <Camera size={16} className="shrink-0 text-emerald-300" aria-hidden="true" />
            <span className="font-medium">
              {lang === "bn" ? "আগে/পরের ছবি" : "Before/after proof"}
            </span>
          </div>
          <div className="flex items-center gap-2 text-white/90">
            <ShieldCheck size={16} className="shrink-0 text-emerald-300" aria-hidden="true" />
            <span className="font-medium">
              {lang === "bn" ? "অনুমোদিত কর্মী" : "Approved staff"}
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
