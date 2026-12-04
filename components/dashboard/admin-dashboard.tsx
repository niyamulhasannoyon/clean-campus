"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import type {
  AdminOverviewResponse,
  AdminSection,
  AdminStats,
} from "@/components/admin/admin-types";
import { AuditLogsSection } from "@/components/admin/audit-logs-section";
import { CleaningReportsSection } from "@/components/admin/cleaning-reports-section";
import { CommunitySection } from "@/components/admin/community-section";
import { PasswordResetsSection } from "@/components/admin/moderation-sections";
import { OverviewSection } from "@/components/admin/overview-section";
import { ReportsSection } from "@/components/admin/reports-section";
import { StaffSection } from "@/components/admin/staff-section";
import { UsersSection } from "@/components/admin/users-section";
import { ZonesSection } from "@/components/admin/zones-section";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { useForegroundPolling } from "@/lib/use-polling";
import { isSignalOnlyEvent, useRealtimeEvents } from "@/lib/use-realtime";

const INITIAL_STATS: AdminStats = {
  totalReports: 0,
  openReports: 0,
  inProgressReports: 0,
  reopenedReports: 0,
  completedReports: 0,
  completedToday: 0,
  cancelledReports: 0,
  hiddenReports: 0,
  avgCleanupMinutes: 0,
  totalZones: 0,
  activeZones: 0,
  totalUsers: 0,
  memberCount: 0,
  staffCount: 0,
  activeStaff: 0,
  pendingStaff: 0,
  suspendedUsers: 0,
  mutedUsers: 0,
  pendingResets: 0,
  openContentReports: 0,
  totalComments: 0,
  hiddenComments: 0,
  totalPostLikes: 0,
  totalCommentLikes: 0,
};

export function AdminDashboard() {
  const { showToast } = useToast();
  const [section, setSection] = useState<AdminSection>("overview");
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [resetBusyId, setResetBusyId] = useState<string | null>(null);

  const loadOverview = useCallback(async (withSpinner = false) => {
    if (withSpinner) setLoading(true);
    else setRefreshing(true);
    try {
      const { response, result } = await apiFetch<AdminOverviewResponse>(
        "/api/admin/overview",
      );
      if (response.ok && result.success && result.data) {
        setOverview(result.data);
        setLastSyncedAt(new Date());
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview(true);
  }, [loadOverview]);

  const sseConnected = useRealtimeEvents((event) => {
    if (
      isSignalOnlyEvent(event) ||
      event.type === "admin:updated" ||
      event.type === "cleaning:report_accepted" ||
      event.type === "cleaning:report_completed" ||
      event.type === "cleaning:report_reopened" ||
      event.type === "community:post_created" ||
      event.type === "community:post_updated"
    ) {
      void loadOverview(false);
      setRefreshKey((k) => k + 1);
    }
  }, true);

  useForegroundPolling(
    () => loadOverview(false),
    sseConnected ? 30_000 : 8_000,
    true,
  );

  const handleRefresh = () => {
    void loadOverview(false);
    setRefreshKey((k) => k + 1);
  };

  const handleResetStatus = async (
    id: string,
    status: "PENDING" | "HANDLED",
  ) => {
    setResetBusyId(id);
    try {
      const { response, result } = await apiFetch(
        `/api/admin/password-resets/${id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        },
      );
      if (!response.ok || !result.success) {
        showToast({
          title: result.error?.message ?? "Unable to update reset request.",
          tone: "danger",
        });
        return;
      }
      showToast({
        title:
          status === "HANDLED"
            ? "Reset request marked handled"
            : "Reset request reopened",
        tone: "success",
      });
      handleRefresh();
    } finally {
      setResetBusyId(null);
    }
  };

  const stats = overview?.stats ?? INITIAL_STATS;

  return (
    <AdminShell
      activeSection={section}
      onSectionChange={setSection}
      stats={stats}
      refreshing={refreshing}
      lastSyncedAt={lastSyncedAt}
      onRefresh={handleRefresh}
    >
      {section === "overview" ? (
        <OverviewSection
          stats={stats}
          zoneBreakdown={overview?.zoneBreakdown ?? []}
          recentCleanups={overview?.recentCleanups ?? []}
          loading={loading}
          onNavigate={setSection}
        />
      ) : null}

      {section === "staff" ? (
        <StaffSection
          staff={overview?.staff ?? []}
          zones={overview?.zones ?? []}
          loading={loading}
          onMutated={handleRefresh}
        />
      ) : null}

      {section === "zones" ? (
        <ZonesSection
          zones={overview?.zones ?? []}
          loading={loading}
          onMutated={handleRefresh}
        />
      ) : null}

      {section === "cleaningReports" ? (
        <CleaningReportsSection
          zones={overview?.zones ?? []}
          staff={overview?.staff ?? []}
          refreshKey={refreshKey}
          onMutated={handleRefresh}
        />
      ) : null}

      {section === "community" ? (
        <CommunitySection refreshKey={refreshKey} onMutated={handleRefresh} />
      ) : null}

      {section === "reports" ? (
        <ReportsSection refreshKey={refreshKey} onModerated={handleRefresh} />
      ) : null}

      {section === "resets" ? (
        <PasswordResetsSection
          resets={overview?.passwordResets ?? []}
          loading={loading}
          busyId={resetBusyId}
          onUpdateStatus={(id, st) => void handleResetStatus(id, st)}
        />
      ) : null}

      {section === "users" ? (
        <UsersSection refreshKey={refreshKey} onUserMutated={handleRefresh} />
      ) : null}

      {section === "audit" ? <AuditLogsSection refreshKey={refreshKey} /> : null}
    </AdminShell>
  );
}
