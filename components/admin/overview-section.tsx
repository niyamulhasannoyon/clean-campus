"use client";

import { ArrowUpRight } from "lucide-react";
import type {
  AdminSection,
  AdminStats,
  RecentCleanupItem,
  ZoneBreakdownItem,
} from "@/components/admin/admin-types";
import { useLanguage } from "@/components/i18n/language-provider";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getCategoryMeta } from "@/lib/i18n";

export function OverviewSection({
  stats,
  zoneBreakdown,
  recentCleanups,
  loading,
  onNavigate,
}: {
  stats: AdminStats;
  zoneBreakdown: ZoneBreakdownItem[];
  recentCleanups: RecentCleanupItem[];
  loading: boolean;
  onNavigate: (section: AdminSection) => void;
}) {
  const { lang, t } = useLanguage();
  const maxZoneTotal = Math.max(
    1,
    ...zoneBreakdown.map(
      (z) => z.openCount + z.inProgressCount + z.completedCount,
    ),
  );

  const attentionItems = [
    {
      count: stats.pendingStaff,
      label: t.admin.overview.pendingStaff,
      section: "staff" as AdminSection,
    },
    {
      count: stats.openReports,
      label: t.admin.overview.openReports,
      section: "cleaningReports" as AdminSection,
    },
    {
      count: stats.openContentReports,
      label: t.admin.overview.openContentReports,
      section: "reports" as AdminSection,
    },
    {
      count: stats.pendingResets,
      label: t.admin.overview.pendingResets,
      section: "resets" as AdminSection,
    },
  ].filter((item) => item.count > 0);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-ledger-recessed p-5" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="h-72 rounded-xl bg-ledger-recessed p-5 lg:col-span-2" />
          <div className="h-72 rounded-xl bg-ledger-recessed p-5 lg:col-span-3" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl bg-ledger-recessed p-5">
          <p className="text-xs text-ledger-secondary">
            {t.admin.overview.openReports}
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ledger-crimson">
            {stats.openReports}
          </p>
          <p className="mt-1 font-mono text-xs tabular-nums text-ledger-muted">
            {stats.inProgressReports} {t.statuses.IN_PROGRESS} ·{" "}
            {stats.reopenedReports} {t.statuses.REOPENED}
          </p>
        </div>

        <div className="rounded-xl bg-ledger-recessed p-5">
          <p className="text-xs text-ledger-secondary">
            {t.admin.overview.cleanedToday}
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ledger-forest">
            {stats.completedToday}
          </p>
          <p className="mt-1 font-mono text-xs tabular-nums text-ledger-muted">
            {stats.completedReports} total completed ({stats.totalReports} reports)
          </p>
        </div>

        <div className="rounded-xl bg-ledger-recessed p-5">
          <p className="text-xs text-ledger-secondary">
            {t.admin.overview.avgCleanupTime}
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ledger-ink">
            {stats.avgCleanupMinutes > 0 ? `${stats.avgCleanupMinutes}m` : "—"}
          </p>
          <p className="mt-1 text-xs text-ledger-muted">
            {stats.activeZones}/{stats.totalZones} active campus zones
          </p>
        </div>

        <div className="rounded-xl bg-ledger-recessed p-5">
          <p className="text-xs text-ledger-secondary">
            {t.admin.overview.activeStaff}
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ledger-ink">
            {stats.activeStaff}
          </p>
          <p className="mt-1 text-xs text-ledger-muted">
            {stats.pendingStaff} pending · {stats.memberCount} members
          </p>
        </div>
      </div>

      {/* Attention Strip */}
      {attentionItems.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-ledger-border bg-ledger-surface px-4 py-3">
          <span className="text-xs font-bold uppercase tracking-wider text-ledger-muted">
            {lang === "bn" ? "মনোযোগ প্রয়োজন" : "Attention Needed"}:
          </span>
          {attentionItems.map((item) => (
            <button
              key={item.section}
              type="button"
              onClick={() => onNavigate(item.section)}
              className="inline-flex items-center gap-1.5 rounded-full bg-ledger-amber/15 px-3 py-1 text-xs font-bold text-ledger-amber transition hover:bg-ledger-amber/25"
            >
              <span className="font-mono">{item.count}</span>
              <span>{item.label}</span>
              <ArrowUpRight size={13} />
            </button>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Building / Zone Breakdown */}
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ledger-ink">
                {lang === "bn" ? "জোন অনুযায়ী অবস্থা" : "Zone Cleanliness Breakdown"}
              </h2>
              <p className="text-xs text-ledger-muted">
                Open vs cleaning vs completed by building
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("zones")}
              className="text-xs font-semibold text-ledger-forest hover:underline"
            >
              Manage
            </button>
          </div>

          {zoneBreakdown.length === 0 ? (
            <EmptyState
              title="No zones configured"
              description="Add campus buildings in Zones."
            />
          ) : (
            <div className="mt-4 space-y-3">
              {zoneBreakdown.map((zone) => {
                const total =
                  zone.openCount + zone.inProgressCount + zone.completedCount;
                const widthPct = Math.round((total / maxZoneTotal) * 100);
                return (
                  <div key={zone.zoneId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ledger-ink">
                        <span className="font-mono font-bold text-ledger-accentInk">
                          {zone.code}
                        </span>{" "}
                        {lang === "bn" ? zone.nameBn : zone.nameEn}
                      </span>
                      <span className="font-mono text-[11px] text-ledger-muted">
                        {zone.openCount} open · {zone.completedCount} done
                        {zone.avgCleanupMinutes > 0
                          ? ` · ${zone.avgCleanupMinutes}m`
                          : ""}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-ledger-recessed">
                      <div
                        className="h-full rounded-full bg-ledger-forest transition-all"
                        style={{ width: `${Math.max(4, widthPct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Recent Completed Cleanups */}
        <Card className="p-5 lg:col-span-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-ledger-ink">
                {lang === "bn" ? "সাম্প্রতিক পরিচ্ছন্নতা" : "Recent Completed Cleanups"}
              </h2>
              <p className="text-xs text-ledger-muted">
                Latest completed campus tasks with turnaround time
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("cleaningReports")}
              className="text-xs font-semibold text-ledger-forest hover:underline"
            >
              View all
            </button>
          </div>

          {recentCleanups.length === 0 ? (
            <EmptyState
              title="No completed cleanups yet"
              description="Completed staff cleanups will appear here."
            />
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-xs">
                <thead>
                  <tr className="border-b border-ledger-border text-[11px] text-ledger-muted">
                    <th className="pb-2 font-semibold">Location</th>
                    <th className="pb-2 font-semibold">Issue</th>
                    <th className="pb-2 font-semibold">Staff</th>
                    <th className="pb-2 text-right font-semibold">Turnaround</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ledger-border/60">
                  {recentCleanups.map((item) => {
                    const meta = getCategoryMeta(item.category, lang);
                    return (
                      <tr key={item.id}>
                        <td className="py-2.5 pr-2">
                          <span className="font-mono font-bold text-ledger-accentInk">
                            {item.zoneCode}
                          </span>
                          <p className="text-[11px] text-ledger-muted">
                            {item.floor}
                          </p>
                        </td>
                        <td className="py-2.5 pr-2">
                          <p className="max-w-[200px] truncate font-semibold text-ledger-ink">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-ledger-muted">
                            {meta.label}
                          </p>
                        </td>
                        <td className="py-2.5 pr-2 text-ledger-secondary">
                          {item.staffName}
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold text-ledger-ink">
                          {item.cleanupMinutes !== null
                            ? `${item.cleanupMinutes}m`
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
