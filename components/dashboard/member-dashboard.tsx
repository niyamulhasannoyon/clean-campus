"use client";

import {
  CheckCircle2,
  ClipboardList,
  PlusCircle,
  User as UserIcon,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { CommunityFeed } from "@/components/community/CommunityFeed";
import { CreateCleaningReportForm } from "@/components/dashboard/create-cleaning-report-form";
import { useLanguage } from "@/components/i18n/language-provider";
import { MobileAppShell } from "@/components/mobile/app-shell";
import {
  ProfileTab,
  StatusBadge,
  UrgencyBadge,
  useProfileTabReturnEffect,
} from "@/components/mobile/shared-ui";
import { SkeletonBlock } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import { formatNumber, getCategoryMeta } from "@/lib/i18n";
import { useForegroundPolling } from "@/lib/use-polling";
import { useRealtimeEvents } from "@/lib/use-realtime";
import type { CampusZoneItem, CleaningReportItem } from "@/types/campus";

type MemberTab = "feed" | "report" | "my_reports" | "profile";

interface MemberStats {
  campusOpenCount: number;
  campusCleanedTodayCount: number;
  myOpenCount: number;
  myCleanedCount: number;
}

export function MemberDashboard() {
  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialTabParam = searchParams.get("tab");
  const resolvedInitialTab: MemberTab =
    initialTabParam === "report" ||
    initialTabParam === "my_reports" ||
    initialTabParam === "profile"
      ? initialTabParam
      : "feed";

  const [activeTab, setActiveTab] = useState<MemberTab>(resolvedInitialTab);
  const [zones, setZones] = useState<CampusZoneItem[]>([]);
  const [myReports, setMyReports] = useState<CleaningReportItem[]>([]);
  const [stats, setStats] = useState<MemberStats>({
    campusOpenCount: 0,
    campusCleanedTodayCount: 0,
    myOpenCount: 0,
    myCleanedCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshSignal, setRefreshSignal] = useState(0);

  useProfileTabReturnEffect(() => {
    void loadData(false);
  });

  const loadData = useCallback(async (withSpinner = false) => {
    if (withSpinner) setLoading(true);
    try {
      const [zonesRes, reportsRes] = await Promise.all([
        apiFetch<{ zones: CampusZoneItem[] }>("/api/zones"),
        apiFetch<{ reports: CleaningReportItem[]; stats: MemberStats }>(
          "/api/reports",
        ),
      ]);
      if (
        zonesRes.response.ok &&
        zonesRes.result.success &&
        zonesRes.result.data
      ) {
        setZones(zonesRes.result.data.zones.filter((z) => z.isActive));
      }
      if (
        reportsRes.response.ok &&
        reportsRes.result.success &&
        reportsRes.result.data
      ) {
        setMyReports(reportsRes.result.data.reports);
        if (reportsRes.result.data.stats) {
          setStats(reportsRes.result.data.stats);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(true);
  }, [loadData]);

  const sseConnected = useRealtimeEvents(() => {
    void loadData(false);
  }, true);

  useForegroundPolling(
    () => loadData(false),
    sseConnected ? 25_000 : 6_000,
    true,
  );

  const handleRefresh = async () => {
    await loadData(false);
    setRefreshSignal((s) => s + 1);
  };

  if (!user) return null;

  return (
    <MobileAppShell<MemberTab>
      title={t.brand.name}
      subtitle={user.departmentOrHall}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onRefresh={handleRefresh}
      tabs={[
        { id: "feed", label: t.nav.feed, icon: Users },
        { id: "report", label: t.nav.report, icon: PlusCircle },
        { id: "my_reports", label: t.nav.myReports, icon: ClipboardList },
        { id: "profile", label: t.nav.profile, icon: UserIcon },
      ]}
    >
      {activeTab === "feed" ? (
        <div className="space-y-4">
          {/* Campus Status Banner + Report CTA */}
          <section className="rounded-3xl border border-ledger-border bg-gradient-to-br from-ledger-forest to-ledger-forest/85 p-4 text-ledger-forestInk shadow-elevated">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-emerald-300"
                  />
                  {lang === "bn" ? "আজকের ক্যাম্পাস অবস্থা" : "Today's Campus Status"}
                </p>
                <div className="mt-2.5 flex items-baseline gap-4">
                  <div>
                    <p className="font-mono text-2xl font-bold tabular-nums">
                      {formatNumber(stats.campusOpenCount, lang)}
                    </p>
                    <p className="text-[11px] opacity-85">
                      {t.member.statsOpen}
                    </p>
                  </div>
                  <div className="h-8 w-px bg-white/25" aria-hidden="true" />
                  <div>
                    <p className="font-mono text-2xl font-bold tabular-nums">
                      {formatNumber(stats.campusCleanedTodayCount, lang)}
                    </p>
                    <p className="text-[11px] opacity-85">
                      {t.member.statsCleanedToday}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab("report")}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl bg-white px-3.5 text-xs font-bold text-ledger-forest shadow-sm transition hover:opacity-95 active:scale-95"
              >
                <PlusCircle size={15} />
                {t.member.newReportBtn}
              </button>
            </div>
          </section>

          <CommunityFeed
            zones={zones}
            viewerId={user.id}
            viewerRole={user.role}
            isApprovedStaff={false}
            isSuspended={Boolean(user.isSuspended)}
            commentBannedUntil={user.commentBannedUntil ?? null}
            refreshSignal={refreshSignal}
            onReportUpdated={() => void loadData(false)}
          />
        </div>
      ) : null}

      {activeTab === "report" ? (
        <div className="space-y-3">
          <div>
            <h1 className="text-lg font-bold text-ledger-ink">
              {t.member.createReportTitle}
            </h1>
            <p className="text-xs text-ledger-secondary">
              {t.member.createReportSubtitle}
            </p>
          </div>
          <CreateCleaningReportForm
            initialZones={zones}
            onCreated={(report) => {
              void loadData(false);
              setRefreshSignal((s) => s + 1);
              router.push(`/dashboard/member/reports/${report.id}`);
            }}
          />
        </div>
      ) : null}

      {activeTab === "my_reports" ? (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-bold text-ledger-ink">
                {t.member.myReportsTitle}
              </h1>
              <p className="text-xs text-ledger-secondary">
                {lang === "bn"
                  ? "আপনার পাঠানো রিপোর্টের অবস্থা দেখুন"
                  : "Track cleanup progress on your reports"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("report")}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-ledger-forest px-3 text-xs font-bold text-ledger-forestInk"
            >
              <PlusCircle size={14} />
              {t.nav.report}
            </button>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              <SkeletonBlock className="h-24 w-full rounded-3xl" />
              <SkeletonBlock className="h-24 w-full rounded-3xl" />
            </div>
          ) : myReports.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-ledger-border bg-ledger-surface px-4 py-10 text-center">
              <p className="text-sm font-bold text-ledger-ink">
                {t.member.emptyReportsTitle}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("report")}
                className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-ledger-forest px-4 text-xs font-bold text-ledger-forestInk"
              >
                <PlusCircle size={14} />
                {t.member.newReportBtn}
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {myReports.map((item) => {
                const catMeta = getCategoryMeta(item.category, lang);
                const thumb =
                  item.status === "COMPLETED" && item.afterPhotos[0]
                    ? item.afterPhotos[0]
                    : item.beforePhotos[0];
                return (
                  <Link
                    key={item.id}
                    href={`/dashboard/member/reports/${item.id}`}
                    className="flex items-center gap-3 rounded-3xl border border-ledger-border bg-ledger-surface p-3 shadow-ledger transition hover:border-ledger-forest/35 active:scale-[0.99]"
                  >
                    {thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumb}
                        alt={item.title}
                        className="h-16 w-16 shrink-0 rounded-2xl border border-ledger-border object-cover"
                      />
                    ) : null}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={item.status} />
                        <UrgencyBadge urgency={item.urgency} />
                      </div>
                      <p className="mt-1 truncate text-sm font-bold text-ledger-ink">
                        {item.title}
                      </p>
                      <p className="truncate text-[11px] text-ledger-secondary">
                        <span className="font-mono font-bold text-ledger-accentInk">
                          {item.zone.code}
                        </span>{" "}
                        · {item.floor} · {catMeta.label}
                      </p>
                      {item.status === "COMPLETED" &&
                      item.afterPhotos.length > 0 ? (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-ledger-accentInk">
                          <CheckCircle2 size={11} />
                          {lang === "bn"
                            ? "পরিষ্কারের প্রমাণ ছবি যুক্ত আছে"
                            : "After-cleanup proof attached"}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {activeTab === "profile" ? <ProfileTab onRefresh={handleRefresh} /> : null}
    </MobileAppShell>
  );
}
