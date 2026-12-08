"use client";

import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type {
  AdminCleaningReportRecord,
  AdminStaffRecord,
  AdminZoneRecord,
  PaginationMeta,
} from "@/components/admin/admin-types";
import { StatusBadge, UrgencyBadge } from "@/components/mobile/shared-ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ImageLightbox } from "@/components/ui/image-lightbox";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { getCategoryMeta } from "@/lib/i18n";
import { getResponsiveImageProps, optimizeImageUrl } from "@/lib/image-url";
import type { ReportStatus, UrgencyLevel } from "@/types/campus";

export function CleaningReportsSection({
  zones,
  staff,
  refreshKey,
  onMutated,
}: {
  zones: AdminZoneRecord[];
  staff: AdminStaffRecord[];
  refreshKey: number;
  onMutated: () => void;
}) {
  const { showToast } = useToast();
  const [reports, setReports] = useState<AdminCleaningReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<ReportStatus | "ALL">("ALL");
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyLevel | "ALL">(
    "ALL",
  );
  const [zoneFilter, setZoneFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1,
  });

  const [lightboxData, setLightboxData] = useState<{
    images: string[];
    index: number;
    title: string;
  } | null>(null);

  const approvedStaff = staff.filter(
    (s) => s.verificationStatus === "APPROVED" && !s.user.isSuspended,
  );

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "15",
      });
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (urgencyFilter !== "ALL") params.set("urgency", urgencyFilter);
      if (zoneFilter !== "ALL") params.set("zoneId", zoneFilter);
      if (query.trim()) params.set("q", query.trim());

      const { response, result } = await apiFetch<{
        reports: AdminCleaningReportRecord[];
        pagination: PaginationMeta;
      }>(`/api/admin/cleaning-reports?${params.toString()}`);

      if (response.ok && result.success && result.data) {
        setReports(result.data.reports);
        setPagination(result.data.pagination);
      }
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, urgencyFilter, zoneFilter, query]);

  useEffect(() => {
    void loadReports();
  }, [loadReports, refreshKey]);

  const handlePatch = async (
    id: string,
    payload: {
      isHidden?: boolean;
      assignedStaffId?: string | null;
      status?: "OPEN" | "IN_PROGRESS" | "REOPENED" | "CANCELLED";
    },
    successMsg: string,
  ) => {
    setBusyId(id);
    try {
      const { response, result } = await apiFetch(
        `/api/admin/cleaning-reports/${id}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        },
      );
      if (!response.ok || !result.success) {
        showToast({
          title: result.error?.message ?? "Unable to update report.",
          tone: "danger",
        });
        return;
      }
      showToast({ title: successMsg, tone: "success" });
      await loadReports();
      onMutated();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const { response, result } = await apiFetch(
        `/api/admin/cleaning-reports/${id}`,
        { method: "DELETE" },
      );
      if (response.ok && result.success) {
        showToast({ title: "Report deleted", tone: "ochre" });
        await loadReports();
        onMutated();
      } else {
        showToast({
          title: result.error?.message ?? "Unable to delete report.",
          tone: "danger",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="grid grid-cols-1 gap-2.5 p-4 md:grid-cols-4">
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ledger-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search spot, title, reporter..."
            className="h-9 w-full rounded-xl border border-ledger-border bg-ledger-canvas pl-8 pr-3 text-xs text-ledger-ink"
          />
        </div>

        <select
          value={zoneFilter}
          onChange={(e) => {
            setZoneFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-xs font-semibold text-ledger-ink"
        >
          <option value="ALL">All Campus Zones</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.code} · {z.nameEn}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as ReportStatus | "ALL");
            setPage(1);
          }}
          className="h-9 rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-xs font-semibold text-ledger-ink"
        >
          <option value="ALL">All Statuses</option>
          <option value="OPEN">OPEN</option>
          <option value="IN_PROGRESS">IN_PROGRESS</option>
          <option value="COMPLETED">COMPLETED</option>
          <option value="REOPENED">REOPENED</option>
          <option value="CANCELLED">CANCELLED</option>
        </select>

        <select
          value={urgencyFilter}
          onChange={(e) => {
            setUrgencyFilter(e.target.value as UrgencyLevel | "ALL");
            setPage(1);
          }}
          className="h-9 rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-xs font-semibold text-ledger-ink"
        >
          <option value="ALL">All Urgencies</option>
          <option value="URGENT">URGENT</option>
          <option value="NORMAL">NORMAL</option>
          <option value="LOW">LOW</option>
        </select>
      </Card>

      {loading ? (
        <div className="h-72 rounded-2xl bg-ledger-recessed" />
      ) : reports.length === 0 ? (
        <EmptyState
          title="No cleaning reports found"
          description="Try clearing filters or wait for campus members to submit reports."
        />
      ) : (
        <div className="space-y-3">
          {reports.map((r) => {
            const catMeta = getCategoryMeta(r.category, "en");
            return (
              <Card key={r.id} className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={r.status} />
                      <UrgencyBadge urgency={r.urgency} />
                      <span className="rounded-full bg-ledger-forest/10 px-2 py-0.5 font-mono text-[11px] font-bold text-ledger-accentInk">
                        {r.zone.code} · {r.floor}
                      </span>
                      {r.isHidden ? (
                        <span className="rounded-full bg-ledger-crimson/15 px-2 py-0.5 text-[10px] font-bold text-ledger-crimson">
                          HIDDEN
                        </span>
                      ) : null}
                    </div>
                    <h3 className="mt-1.5 text-sm font-bold text-ledger-ink">
                      {r.title}
                    </h3>
                    <p className="text-xs text-ledger-secondary">
                      {r.spotDetail} · {catMeta.label} · Reported by{" "}
                      {r.reporter.fullName} ({r.reporter.departmentOrHall})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={r.assignedStaff?.id ?? ""}
                      disabled={busyId === r.id || r.status === "COMPLETED"}
                      onChange={(e) =>
                        void handlePatch(
                          r.id,
                          {
                            assignedStaffId: e.target.value || null,
                            ...(e.target.value && r.status === "OPEN"
                              ? { status: "IN_PROGRESS" }
                              : {}),
                          },
                          e.target.value
                            ? "Staff assigned to cleanup report"
                            : "Staff unassigned",
                        )
                      }
                      className="h-8 rounded-lg border border-ledger-border bg-ledger-canvas px-2 text-xs font-semibold text-ledger-ink"
                    >
                      <option value="">Unassigned</option>
                      {approvedStaff.map((s) => (
                        <option key={s.userId} value={s.userId}>
                          {s.user.fullName}
                          {s.employeeCode ? ` (${s.employeeCode})` : ""}
                        </option>
                      ))}
                    </select>

                    <Button
                      size="small"
                      variant="secondary"
                      disabled={busyId === r.id}
                      onClick={() =>
                        void handlePatch(
                          r.id,
                          { isHidden: !r.isHidden },
                          r.isHidden ? "Report visible in feed" : "Report hidden",
                        )
                      }
                    >
                      {r.isHidden ? <Eye size={13} /> : <EyeOff size={13} />}
                      {r.isHidden ? "Unhide" : "Hide"}
                    </Button>

                    <Button
                      size="small"
                      variant="danger"
                      disabled={busyId === r.id}
                      onClick={() => void handleDelete(r.id)}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </div>

                {/* Before / After thumbnails */}
                <div className="flex flex-wrap items-center gap-3">
                  {r.beforePhotos.length > 0 ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-ledger-muted">
                        Before:
                      </span>
                      {r.beforePhotos.map((src, idx) => (
                        <button
                          key={`ab-${idx}`}
                          type="button"
                          onClick={() =>
                            setLightboxData({
                              images: r.beforePhotos.map((photo) =>
                                optimizeImageUrl(photo, "lightbox"),
                              ),
                              index: idx,
                              title: `${r.title} (Before)`,
                            })
                          }
                          className="h-12 w-12 overflow-hidden rounded-xl border border-ledger-border"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            {...getResponsiveImageProps(src, "thumb")}
                            alt="Before"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {r.afterPhotos.length > 0 ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-ledger-accentInk">
                        After:
                      </span>
                      {r.afterPhotos.map((src, idx) => (
                        <button
                          key={`aa-${idx}`}
                          type="button"
                          onClick={() =>
                            setLightboxData({
                              images: r.afterPhotos.map((photo) =>
                                optimizeImageUrl(photo, "lightbox"),
                              ),
                              index: idx,
                              title: `${r.title} (After)`,
                            })
                          }
                          className="h-12 w-12 overflow-hidden rounded-xl border-2 border-ledger-forest/40"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            {...getResponsiveImageProps(src, "thumb")}
                            alt="After"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </Card>
            );
          })}

          {pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-ledger-muted">
                Page {pagination.page} of {pagination.totalPages} (
                {pagination.total} reports)
              </span>
              <div className="flex gap-2">
                <Button
                  size="small"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft size={14} />
                  Prev
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      <ImageLightbox
        images={lightboxData?.images ?? []}
        initialIndex={lightboxData ? lightboxData.index : null}
        altPrefix={lightboxData?.title ?? "Report photo"}
        onClose={() => setLightboxData(null)}
      />
    </div>
  );
}
