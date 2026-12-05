"use client";

import { ArrowLeft, Moon, Sun } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { NotificationBell } from "@/components/community/NotificationBell";
import { useLanguage } from "@/components/i18n/language-provider";
import { BrandMark } from "@/components/site/brand";
import { useTheme } from "@/components/theme/theme-provider";
import { triggerHaptic } from "@/lib/native";

interface MinimalHeaderActionsProps {
  showNotifications?: boolean;
  extra?: ReactNode;
}

export function MinimalHeaderActions({
  showNotifications = false,
  extra,
}: MinimalHeaderActionsProps) {
  const { lang, toggleLang, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        onClick={() => {
          void triggerHaptic("light");
          toggleLang();
        }}
        aria-label={lang === "en" ? "Switch to Bangla" : "Switch to English"}
        className="flex min-h-[40px] items-center justify-center px-1 transition active:scale-95"
      >
        <span className="inline-flex h-7 items-center justify-center rounded-full bg-ledger-recessed px-2.5 text-xs font-semibold text-ledger-ink">
          {lang === "en" ? "বাং" : "EN"}
        </span>
      </button>

      <button
        type="button"
        onClick={() => {
          void triggerHaptic("light");
          toggleTheme();
        }}
        aria-label={theme === "dark" ? t.common.lightMode : t.common.darkMode}
        className="flex h-10 w-10 items-center justify-center rounded-full text-ledger-secondary transition hover:bg-ledger-recessed hover:text-ledger-ink active:scale-95"
      >
        {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
      </button>

      {showNotifications ? <NotificationBell variant="ghost" /> : null}
      {extra}
    </div>
  );
}

interface SmartMinimalHeaderProps {
  title?: string;
  titleAs?: "h1" | "span";
  subtitle?: ReactNode;
  backHref?: string;
  backLabel?: string;
  brandHref?: string;
  showNotifications?: boolean;
  extraRight?: ReactNode;
  maxWidthClass?: string;
  bgClassName?: string;
}

export function SmartMinimalHeader({
  title = "Clean Campus",
  titleAs = "h1",
  subtitle,
  backHref,
  backLabel = "Back",
  brandHref,
  showNotifications = false,
  extraRight,
  maxWidthClass,
  bgClassName = "bg-ledger-canvas",
}: SmartMinimalHeaderProps) {
  const TitleTag = titleAs;
  const brandContent = (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <BrandMark size={32} />
      <div className="min-w-0 flex-1">
        <TitleTag className="block truncate text-[16px] font-bold leading-tight tracking-[-0.02em] text-ledger-ink">
          {title}
        </TitleTag>
        {subtitle ? (
          <p className="mt-0.5 truncate text-[11px] font-medium leading-none text-ledger-muted">
            {subtitle}
          </p>
        ) : null}
      </div>
    </div>
  );

  return (
    <header
      className={`sticky top-0 z-40 border-b border-ledger-border/80 ${bgClassName} pt-[env(safe-area-inset-top,0px)]`}
    >
      <div
        className={`flex h-14 items-center justify-between gap-2 px-4 ${
          maxWidthClass ? `mx-auto w-full ${maxWidthClass}` : ""
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {backHref ? (
            <Link
              href={backHref}
              aria-label={backLabel}
              onClick={() => void triggerHaptic("light")}
              className="-ml-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ledger-secondary transition hover:bg-ledger-recessed hover:text-ledger-ink active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
            >
              <ArrowLeft size={18} aria-hidden="true" />
            </Link>
          ) : null}

          {brandHref ? (
            <Link
              href={brandHref}
              className="flex min-w-0 flex-1 items-center rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
            >
              {brandContent}
            </Link>
          ) : (
            brandContent
          )}
        </div>

        <MinimalHeaderActions
          showNotifications={showNotifications}
          extra={extraRight}
        />
      </div>
    </header>
  );
}
