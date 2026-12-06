"use client";

import { LoaderCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { MobileApkCompactStrip } from "@/components/download/mobile-apk-card";
import { useLanguage } from "@/components/i18n/language-provider";
import { SmartMinimalHeader } from "@/components/mobile/minimal-header";
import { triggerHaptic } from "@/lib/native";

export interface MobileTabItem<T extends string> {
  id: T;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

interface MobileAppShellProps<T extends string> {
  title?: string;
  subtitle?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  showNotifications?: boolean;
  tabs: MobileTabItem<T>[];
  activeTab: T;
  onTabChange: (tab: T) => void;
  children: ReactNode;
}

const PULL_MAX_PX = 68;
const PULL_TRIGGER_PX = 50;
const PULL_RESISTANCE = 0.45;

export function MobileAppShell<T extends string>({
  title,
  subtitle,
  onRefresh,
  refreshing = false,
  showNotifications = true,
  tabs,
  activeTab,
  onTabChange,
  children,
}: MobileAppShellProps<T>) {
  const { t } = useLanguage();
  const visibleTabs = tabs.slice(0, 4);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pullStartYRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const hapticFiredRef = useRef(false);

  const [pullDistance, setPullDistance] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!onRefresh) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (refreshing) return;
      if (e.altKey && e.key.toLowerCase() === "r") {
        e.preventDefault();
        onRefresh();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onRefresh, refreshing]);

  const isScrollAtTop = () => {
    const containerTop = scrollContainerRef.current
      ? scrollContainerRef.current.scrollTop <= 0
      : true;
    const windowTop =
      typeof window !== "undefined" ? window.scrollY <= 0 : true;
    return containerTop && windowTop;
  };

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    if (!onRefresh || refreshing) return;
    if (!isScrollAtTop()) return;
    pullStartYRef.current = e.touches[0]?.clientY ?? null;
    pullingRef.current = false;
    hapticFiredRef.current = false;
  };

  const handleTouchMove = (e: TouchEvent<HTMLElement>) => {
    if (!onRefresh || refreshing || pullStartYRef.current === null) return;
    if (!pullingRef.current && !isScrollAtTop()) {
      pullStartYRef.current = null;
      return;
    }

    const currentY = e.touches[0]?.clientY;
    if (currentY === undefined) return;

    const deltaY = currentY - pullStartYRef.current;
    if (deltaY <= 0) {
      if (pullingRef.current) {
        setPullDistance(0);
      }
      return;
    }

    pullingRef.current = true;
    setIsDragging(true);

    const nextDistance = Math.min(PULL_MAX_PX, deltaY * PULL_RESISTANCE);
    setPullDistance(nextDistance);

    if (nextDistance >= PULL_TRIGGER_PX && !hapticFiredRef.current) {
      hapticFiredRef.current = true;
      void triggerHaptic("light");
    }
  };

  const handleTouchEnd = () => {
    if (pullStartYRef.current === null && !pullingRef.current) return;
    const shouldRefresh =
      pullingRef.current &&
      pullDistance >= PULL_TRIGGER_PX &&
      Boolean(onRefresh) &&
      !refreshing;

    pullStartYRef.current = null;
    pullingRef.current = false;
    hapticFiredRef.current = false;
    setIsDragging(false);
    setPullDistance(0);

    if (shouldRefresh && onRefresh) {
      onRefresh();
    }
  };

  const showSpinner = refreshing || pullDistance > 0;
  const spinnerTranslateY = refreshing
    ? 12
    : pullDistance > 0
      ? pullDistance - 36
      : -40;
  const spinnerOpacity = refreshing
    ? 1
    : pullDistance > 0
      ? Math.min(1, pullDistance / 36)
      : 0;

  return (
    <div className="min-h-[100dvh] bg-ledger-canvas md:flex md:items-center md:justify-center md:bg-ledger-recessed md:px-4 md:py-6">
      <div
        ref={scrollContainerRef}
        className="mx-auto flex min-h-[100dvh] w-full max-md:max-w-none max-md:rounded-none max-md:border-0 md:h-[min(860px,calc(100dvh-3rem))] md:min-h-0 md:max-w-[430px] md:overflow-y-auto md:overscroll-y-contain md:rounded-3xl md:border md:border-ledger-border md:shadow-elevated flex-col bg-ledger-canvas"
      >
        {/* Smart Minimal Header */}
        <SmartMinimalHeader
          title={title || "Clean Campus"}
          subtitle={subtitle}
          showNotifications={showNotifications}
        />

        {/* Scrollable App Content with Native Pull-to-Refresh */}
        <main
          className="relative flex-1 px-4 pt-3.5 pb-6"
          aria-label={title || undefined}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        >
          {onRefresh ? (
            <div
              aria-hidden={!showSpinner}
              className="pointer-events-none absolute left-0 right-0 top-0 z-30 flex justify-center will-change-transform"
              style={{
                transform: `translate3d(0, ${spinnerTranslateY}px, 0)`,
                opacity: spinnerOpacity,
                transition: isDragging
                  ? "none"
                  : "transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full border border-ledger-border bg-ledger-surface shadow-soft">
                <LoaderCircle
                  size={16}
                  className={
                    refreshing
                      ? "animate-spin text-ledger-accentInk"
                      : pullDistance >= PULL_TRIGGER_PX
                        ? "text-ledger-accentInk"
                        : "text-ledger-muted"
                  }
                  style={
                    !refreshing
                      ? {
                          transform: `rotate(${Math.round(
                            (pullDistance / PULL_MAX_PX) * 240,
                          )}deg)`,
                        }
                      : undefined
                  }
                />
              </div>
            </div>
          ) : null}

          <MobileApkCompactStrip
            title={t.download.bannerTitle}
            subtitle={t.download.bannerSubtitle}
            dismissible
            className="mb-3.5 md:hidden"
          />

          {children}
        </main>

        {/* Native Bottom Tab Bar */}
        <nav
          aria-label="Primary navigation"
          className="sticky bottom-0 z-40 w-full border-t border-ledger-border bg-ledger-surface pb-[env(safe-area-inset-bottom,0px)] shadow-soft"
        >
          <div className="grid h-[66px] grid-flow-col auto-cols-fr px-1.5">
            {visibleTabs.map(({ id, label, icon: Icon, badge }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (!active) {
                      void triggerHaptic("light");
                    }
                    onTabChange(id);
                  }}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-2xl px-1 transition-[transform,color] duration-150 active:scale-95 ${
                    active
                      ? "text-ledger-accentInk"
                      : "text-ledger-muted hover:text-ledger-ink"
                  }`}
                >
                  <span
                    className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-[background-color,transform] duration-200 ${
                      active
                        ? "bg-ledger-forest/12 scale-100"
                        : "bg-transparent scale-95"
                    }`}
                  >
                    <Icon size={19} strokeWidth={active ? 2.3 : 1.8} />
                    {typeof badge === "number" && badge > 0 ? (
                      <span className="absolute -top-0.5 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-ledger-crimson px-1 font-mono text-[10px] font-bold tabular-nums text-white shadow-sm">
                        {badge > 9 ? "9+" : badge}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={`px-0.5 text-center text-[11px] leading-tight tracking-tight ${
                      active ? "font-bold" : "font-medium"
                    }`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
