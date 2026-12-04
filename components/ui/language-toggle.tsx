"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { triggerHaptic } from "@/lib/native";

export function LanguageToggle({
  className = "",
  size = "sm",
}: {
  className?: string;
  size?: "sm" | "md";
}) {
  const { lang, setLang, t } = useLanguage();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeLang = mounted ? lang : "en";
  const heightClass = size === "md" ? "min-h-[44px]" : "min-h-[36px]";

  return (
    <div
      role="group"
      aria-label={t.common.switchLanguage}
      className={`inline-flex ${heightClass} items-center rounded-xl border border-ledger-border bg-ledger-surface p-0.5 shadow-sm ${className}`}
    >
      <button
        type="button"
        onClick={() => {
          if (activeLang !== "en") {
            void triggerHaptic("light");
            setLang("en");
          }
        }}
        aria-pressed={activeLang === "en"}
        aria-label="English"
        className={`inline-flex h-full min-w-[38px] items-center justify-center rounded-[10px] px-2.5 text-xs font-bold tracking-tight transition-[background-color,color,transform] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-ringFocus ${
          activeLang === "en"
            ? "bg-ledger-forest text-ledger-forestInk shadow-sm"
            : "text-ledger-secondary hover:text-ledger-ink"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => {
          if (activeLang !== "bn") {
            void triggerHaptic("light");
            setLang("bn");
          }
        }}
        aria-pressed={activeLang === "bn"}
        aria-label="বাংলা"
        className={`inline-flex h-full min-w-[38px] items-center justify-center rounded-[10px] px-2.5 text-xs font-bold transition-[background-color,color,transform] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-ringFocus ${
          activeLang === "bn"
            ? "bg-ledger-forest text-ledger-forestInk shadow-sm"
            : "text-ledger-secondary hover:text-ledger-ink"
        }`}
      >
        বাং
      </button>
    </div>
  );
}
