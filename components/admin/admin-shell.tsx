"use client";

import {
  Building2,
  ClipboardList,
  FileClock,
  Flag,
  KeyRound,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { AdminSection, AdminStats } from "@/components/admin/admin-types";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import { Brand } from "@/components/site/brand";
import { useTheme } from "@/components/theme/theme-provider";
import { Button } from "@/components/ui/button";
import { LanguageToggle } from "@/components/ui/language-toggle";

interface NavItem {
  id: AdminSection;
  label: string;
  icon: typeof LayoutDashboard;
  group: "operations" | "moderation" | "config";
  badge?: number;
}

export function AdminShell({
  activeSection,
  onSectionChange,
  stats,
  refreshing,
  lastSyncedAt,
  onRefresh,
  children,
}: {
  activeSection: AdminSection;
  onSectionChange: (section: AdminSection) => void;
  stats: AdminStats;
  refreshing: boolean;
  lastSyncedAt: Date | null;
  onRefresh: () => void;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { lang, t } = useLanguage();
  const router = useRouter();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const drawerId = useId();
  const confirmTitleId = useId();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const confirmDialogRef = useRef<HTMLDialogElement>(null);
  const isOpeningRef = useRef(false);
  const hasOpenedFullyRef = useRef(false);

  const sectionTitles: Record<AdminSection, string> = {
    overview: t.admin.sections.overview,
    staff: t.admin.sections.staff,
    zones: t.admin.sections.zones,
    cleaningReports: t.admin.sections.cleaningReports,
    community: t.admin.sections.community,
    reports: t.admin.sections.reports,
    resets: t.admin.sections.resets,
    users: t.admin.sections.users,
    audit: t.admin.sections.audit,
  };

  const navItems: NavItem[] = [
    {
      id: "overview",
      label: t.admin.sections.overview,
      icon: LayoutDashboard,
      group: "operations",
    },
    {
      id: "staff",
      label: t.admin.sections.staff,
      icon: ShieldCheck,
      group: "operations",
      badge: stats.pendingStaff,
    },
    {
      id: "zones",
      label: t.admin.sections.zones,
      icon: Building2,
      group: "operations",
    },
    {
      id: "cleaningReports",
      label: t.admin.sections.cleaningReports,
      icon: ClipboardList,
      group: "operations",
      badge: stats.openReports,
    },
    {
      id: "community",
      label: t.admin.sections.community,
      icon: MessageSquare,
      group: "moderation",
    },
    {
      id: "reports",
      label: t.admin.sections.reports,
      icon: Flag,
      group: "moderation",
      badge: stats.openContentReports,
    },
    {
      id: "resets",
      label: t.admin.sections.resets,
      icon: KeyRound,
      group: "moderation",
      badge: stats.pendingResets,
    },
    {
      id: "users",
      label: t.admin.sections.users,
      icon: Users,
      group: "config",
    },
    {
      id: "audit",
      label: t.admin.sections.audit,
      icon: FileClock,
      group: "config",
    },
  ];

  const closeDrawerImmediate = useCallback(() => {
    const drawer = drawerRef.current;
    isOpeningRef.current = false;
    hasOpenedFullyRef.current = false;
    if (drawer?.open) {
      drawer.close();
    }
    setMobileNavOpen(false);
  }, []);

  const closeDrawer = useCallback(() => {
    const drawer = drawerRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!drawer || !drawer.open) return;

    isOpeningRef.current = false;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!scroller || !sheet || prefersReduced) {
      drawer.close();
      return;
    }

    hasOpenedFullyRef.current = true;
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: "auto" });
    window.setTimeout(() => {
      if (drawer.open && scroller.scrollLeft >= sheet.offsetWidth * 0.95) {
        drawer.close();
      }
    }, 380);
  }, []);

  const openDrawer = useCallback(async () => {
    const drawer = drawerRef.current;
    const scroller = scrollerRef.current;
    if (!drawer || !scroller || drawer.open) return;

    isOpeningRef.current = true;
    hasOpenedFullyRef.current = false;
    setMobileNavOpen(true);
    drawer.showModal();

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const supportsScrollTimeline =
      typeof CSS !== "undefined" && CSS.supports("animation-timeline: scroll()");

    if (!supportsScrollTimeline) {
      drawer.style.setProperty("--drawer-backdrop", prefersReduced ? "1" : "0");
    }

    const supportsInitialTarget =
      typeof CSS !== "undefined" &&
      CSS.supports("scroll-initial-target", "nearest");

    if (!supportsInitialTarget && !prefersReduced) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: "instant" });
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    }

    if (!drawer.open) {
      isOpeningRef.current = false;
      return;
    }

    scroller.scrollTo({
      left: 0,
      behavior: prefersReduced ? "instant" : "auto",
    });

    if (prefersReduced) {
      isOpeningRef.current = false;
      hasOpenedFullyRef.current = true;
      if (!supportsScrollTimeline) {
        drawer.style.setProperty("--drawer-backdrop", "1");
      }
    }
  }, []);

  useEffect(() => {
    const drawer = drawerRef.current;
    const sheet = sheetRef.current;
    const scroller = scrollerRef.current;
    if (!drawer || !sheet || !scroller) return;

    const visibleThreshold = 0.02;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!drawer.open) return;
        const entry = entries.at(-1);
        if (!entry) return;
        if (entry.intersectionRatio >= 0.95) {
          isOpeningRef.current = false;
          hasOpenedFullyRef.current = true;
          return;
        }
        if (
          !isOpeningRef.current &&
          hasOpenedFullyRef.current &&
          entry.intersectionRatio < visibleThreshold
        ) {
          drawer.close();
        }
      },
      { root: drawer, threshold: [visibleThreshold, 0.95, 1] },
    );
    observer.observe(sheet);

    let cleanupScrollListener: (() => void) | undefined;
    if (
      typeof CSS === "undefined" ||
      !CSS.supports("animation-timeline: scroll()")
    ) {
      const onScroll = () => {
        const width = sheet.offsetWidth;
        if (width <= 0) return;
        const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / width));
        drawer.style.setProperty("--drawer-backdrop", String(ratio));
      };
      scroller.addEventListener("scroll", onScroll, { passive: true });
      cleanupScrollListener = () =>
        scroller.removeEventListener("scroll", onScroll);
    }

    const onClose = () => {
      drawer.returnValue = "";
      isOpeningRef.current = false;
      hasOpenedFullyRef.current = false;
      setMobileNavOpen(false);
    };

    const onCancel = (e: Event) => {
      if (e.cancelable) {
        e.preventDefault();
        closeDrawer();
      }
    };

    const desktopMedia = window.matchMedia("(min-width: 1024px)");
    const onDesktopChange = (e: MediaQueryListEvent) => {
      if (e.matches) closeDrawerImmediate();
    };

    drawer.addEventListener("close", onClose);
    drawer.addEventListener("cancel", onCancel);
    desktopMedia.addEventListener("change", onDesktopChange);

    return () => {
      observer.disconnect();
      cleanupScrollListener?.();
      drawer.removeEventListener("close", onClose);
      drawer.removeEventListener("cancel", onCancel);
      desktopMedia.removeEventListener("change", onDesktopChange);
    };
  }, [closeDrawer, closeDrawerImmediate]);

  useEffect(() => {
    const dialog = confirmDialogRef.current;
    if (!dialog) return;

    if (confirmLogoutOpen && !dialog.open) {
      dialog.showModal();
    } else if (!confirmLogoutOpen && dialog.open) {
      dialog.close();
    }
  }, [confirmLogoutOpen]);

  useEffect(() => {
    const dialog = confirmDialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      setConfirmLogoutOpen(false);
    };

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && !logoutBusy) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [logoutBusy]);

  const handleSelectSection = (section: AdminSection) => {
    onSectionChange(section);
    closeDrawer();
  };

  const handleLogout = async () => {
    if (logoutBusy) return;
    setLogoutBusy(true);
    setConfirmLogoutOpen(false);
    closeDrawerImmediate();
    try {
      await logout();
      router.replace("/login?admin=1");
      router.refresh();
    } finally {
      setLogoutBusy(false);
    }
  };

  const renderNavGroup = (title: string, group: NavItem["group"]) => {
    const items = navItems.filter((item) => item.group === group);
    return (
      <div className="space-y-1">
        <p className="px-3 pb-1 text-xs font-medium text-ledger-muted">
          {title}
        </p>
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectSection(item.id)}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-forest ${
                active
                  ? "bg-ledger-forest text-ledger-forestInk"
                  : "text-ledger-secondary hover:bg-ledger-recessed hover:text-ledger-ink"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon size={17} strokeWidth={active ? 2.1 : 1.75} />
                <span>{item.label}</span>
              </span>
              {item.badge && item.badge > 0 ? (
                <span
                  className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-ledger-recessed text-ledger-ink"
                  }`}
                >
                  {item.badge > 99 ? "99+" : item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    );
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => (
    <div className="flex h-full min-h-0 flex-col bg-ledger-surface">
      <div className="shrink-0 border-b border-ledger-border px-4 pt-[env(safe-area-inset-top,0px)]">
        <div className="flex h-16 items-center justify-between">
          <Brand compact href="/admin" />
          {isMobileDrawer ? (
            <button
              type="button"
              autoFocus
              onClick={closeDrawer}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ledger-muted transition hover:bg-ledger-recessed hover:text-ledger-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-forest"
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
          ) : null}
        </div>
      </div>

      <nav
        aria-label={isMobileDrawer ? "Mobile admin navigation" : "Admin navigation"}
        className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-3"
      >
        {renderNavGroup(
          lang === "bn" ? "অপারেশনস" : "Operations",
          "operations",
        )}
        {renderNavGroup(
          lang === "bn" ? "মডারেশন" : "Moderation",
          "moderation",
        )}
        {renderNavGroup(
          lang === "bn" ? "সেটিংস" : "Settings",
          "config",
        )}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-ledger-border bg-ledger-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
        <div className="flex items-center justify-between gap-2 px-1">
          <LanguageToggle />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? t.common.switchToLight : t.common.switchToDark
            }
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-ledger-border bg-ledger-canvas px-2.5 text-xs font-medium text-ledger-secondary transition hover:bg-ledger-recessed hover:text-ledger-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-forest"
          >
            {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            <span>
              {theme === "dark" ? t.common.lightMode : t.common.darkMode}
            </span>
          </button>
        </div>

        <div className="rounded-xl bg-ledger-recessed px-3 py-2">
          <p className="truncate text-xs font-semibold text-ledger-ink">
            {user?.fullName ?? t.roles.ADMIN}
          </p>
          <p className="truncate font-mono text-[11px] text-ledger-muted">
            {user?.email ?? user?.phone}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={logoutBusy}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-ledger-crimson/25 bg-ledger-crimson/5 px-3 py-2 text-xs font-semibold text-ledger-crimson transition hover:bg-ledger-crimson/10 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-crimson disabled:cursor-not-allowed disabled:opacity-60"
        >
          {logoutBusy ? (
            <LoaderCircle size={15} className="animate-spin" />
          ) : (
            <LogOut size={15} />
          )}
          <span>{logoutBusy ? t.common.signingOut : t.common.signOut}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-ledger-canvas text-ledger-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-ledger-border bg-ledger-surface lg:block">
        {renderSidebarBody(false)}
      </aside>

      <dialog
        ref={drawerRef}
        id={drawerId}
        aria-label="Admin navigation drawer"
        onClick={(e) => {
          if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
            closeDrawer();
          }
        }}
        className="eco-admin-drawer lg:hidden"
      >
        <div ref={scrollerRef} className="eco-admin-drawer-scroller">
          <div
            ref={sheetRef}
            className="eco-admin-drawer-sheet border-r border-ledger-border bg-ledger-surface shadow-elevated"
          >
            {renderSidebarBody(true)}
          </div>
        </div>
      </dialog>

      <dialog
        ref={confirmDialogRef}
        aria-labelledby={confirmTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        className="eco-lightbox fixed inset-0 m-auto w-[min(92vw,380px)] rounded-2xl border border-ledger-border bg-ledger-surface p-5 text-ledger-ink shadow-elevated"
      >
        <h1
          id={confirmTitleId}
          className="text-base font-bold tracking-tight text-ledger-ink"
        >
          {t.common.signOutConfirmTitle}
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-ledger-secondary">
          {t.common.signOutConfirmDesc}
        </p>
        <div className="mt-5 flex items-center justify-end gap-2.5">
          <Button
            variant="secondary"
            size="small"
            autoFocus
            disabled={logoutBusy}
            onClick={() => setConfirmLogoutOpen(false)}
          >
            {t.common.cancel}
          </Button>
          <Button
            variant="danger"
            size="small"
            disabled={logoutBusy}
            onClick={() => void handleLogout()}
          >
            {logoutBusy ? (
              <LoaderCircle size={14} className="animate-spin" />
            ) : (
              <LogOut size={14} />
            )}
            <span>{logoutBusy ? t.common.signingOut : t.common.signOut}</span>
          </Button>
        </div>
      </dialog>

      <div className="flex min-h-[100dvh] flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-2 border-b border-ledger-border bg-ledger-canvas px-4 pt-[env(safe-area-inset-top,0px)] sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => void openDrawer()}
              aria-expanded={mobileNavOpen}
              aria-controls={drawerId}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-ledger-border bg-ledger-surface text-ledger-ink hover:bg-ledger-recessed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-forest lg:hidden"
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <h1 className="truncate text-base font-bold tracking-tight text-ledger-ink sm:text-lg">
              {sectionTitles[activeSection]}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {lastSyncedAt ? (
              <span className="hidden font-mono text-[11px] tabular-nums text-ledger-muted md:inline">
                {lang === "bn" ? "সিঙ্কড" : "Synced"}{" "}
                {lastSyncedAt.toLocaleTimeString(lang === "bn" ? "bn-BD" : "en-BD", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            ) : null}
            <LanguageToggle />
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label={t.common.refresh}
              className="inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl border border-ledger-border bg-ledger-surface text-xs font-semibold text-ledger-ink transition hover:bg-ledger-recessed disabled:opacity-60 sm:w-auto sm:px-3"
            >
              <RefreshCw
                size={14}
                className={refreshing ? "animate-spin" : ""}
              />
              <span className="hidden sm:inline">{t.common.refresh}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(true)}
              disabled={logoutBusy}
              aria-label={t.common.signOut}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-ledger-crimson/25 bg-ledger-surface text-ledger-crimson transition hover:bg-ledger-crimson/10 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-crimson disabled:opacity-60 lg:hidden"
            >
              {logoutBusy ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <LogOut size={16} />
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:p-6">
          <div key={activeSection} className="eco-fade-in">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
