"use client";

import {
  Ban,
  Check,
  EyeOff,
  LoaderCircle,
  MessageSquareWarning,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { PaginationMeta } from "@/components/admin/admin-types";
import { StatusBadge } from "@/components/mobile/shared-ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import type { ContentReportItem } from "@/types/community";

type ReportStatusFilter = "ALL" | "OPEN" | "ACTIONED" | "DISMISSED";

export function ReportsSection({
  refreshKey,
  onModerated,
}: {
  refreshKey: number;
  onModerated: () => void;
}) {
  const { showToast } = useToast();
  const [reports, setReports] = useState<ContentReportItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [statusFilter, setStatusFilter] = useState<ReportStatusFilter>("OPEN");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        status: statusFilter,
        page: String(pagination.page),
        limit: "20",
      });
      const { response, result } = await apiFetch<{
        reports: ContentReportItem[];
        pagination: PaginationMeta;
      }>(`/api/admin/reports?${params.toString()}`);

      if (response.ok && result.success && result.data) {
        setReports(result.data.reports);
        setPagination(result.data.pagination);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, pagination.page]);

  useEffect(() => {
    void loadReports();
  }, [loadReports, refreshKey]);

  const handleAction = async (
    reportId: string,
    action: "DISMISS" | "HIDE_CONTENT" | "WARN_USER" | "SUSPEND_USER",
    commentBanHours?: number,
  ) => {
    setBusyId(reportId);
    try {
      const { response, result } = await apiFetch(
        `/api/admin/reports/${reportId}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            action,
            ...(commentBanHours ? { commentBanHours } : {}),
          }),
        },
      );
      if (response.ok && result.success) {
        showToast({
          title:
            action === "DISMISS"
              ? "Report dismissed"
              : action === "HIDE_CONTENT"
                ? "Content hidden from feed"
                : action === "WARN_USER"
                  ? "User warned & comment-muted (24h)"
                  : "User suspended & content hidden",
          tone: action === "DISMISS" ? "success" : "ochre",
        });
        await loadReports();
        onModerated();
      } else {
        showToast({
          title: result.error?.message ?? "Unable to process report.",
          tone: "danger",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap gap-1.5 p-4">
        {(["OPEN", "ACTIONED", "DISMISSED", "ALL"] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => {
              setStatusFilter(status);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === status
                ? "bg-ledger-forest text-ledger-forestInk"
                : "bg-ledger-recessed text-ledger-secondary hover:text-ledger-ink"
            }`}
          >
            {status === "ALL"
              ? "All"
              : status.charAt(0) + status.slice(1).toLowerCase()}
          </button>
        ))}
      </Card>

      {loading ? (
        <div className="h-64 rounded-xl bg-ledger-recessed" />
      ) : reports.length === 0 ? (
        <EmptyState
          title="No reports in queue"
          description="Community reports for posts and comments will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {reports.map((r) => (
            <Card key={r.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-ledger-recessed px-2 py-0.5 font-mono text-[10px] font-bold text-ledger-ink">
                        {r.targetType}
                      </span>
                      <span className="text-xs font-bold text-ledger-ink">
                        {r.reason.replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-ledger-muted">
                      Reported by {r.reporter.fullName} ({r.reporter.role}) ·{" "}
                      {new Date(r.createdAt).toLocaleString("en-BD", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                  </div>
                  <StatusBadge
                    status={
                      r.status === "ACTIONED"
                        ? "RESOLVED"
                        : r.status === "DISMISSED"
                          ? "WITHDRAWN"
                          : "OPEN"
                    }
                  />
                </div>

                <div className="mt-3 rounded-xl border border-ledger-border bg-ledger-recessed/70 p-3 text-xs">
                  <p className="font-semibold text-ledger-ink">
                    {r.targetPreview.titleOrSnippet}
                  </p>
                  {r.targetPreview.authorName ? (
                    <p className="mt-1 text-[11px] text-ledger-secondary">
                      Author: {r.targetPreview.authorName}
                      {r.targetPreview.isHidden ? " · Hidden" : ""}
                      {r.targetPreview.authorSuspended ? " · Suspended" : ""}
                    </p>
                  ) : null}
                  {r.note ? (
                    <p className="mt-1.5 border-t border-ledger-border/70 pt-1.5 text-[11px] text-ledger-secondary">
                      Note: {r.note}
                    </p>
                  ) : null}
                </div>
              </div>

              {r.status === "OPEN" ? (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-ledger-border pt-3">
                  <Button
                    size="small"
                    variant="secondary"
                    className="min-h-[36px] px-2.5 text-xs"
                    disabled={busyId === r.id}
                    onClick={() => void handleAction(r.id, "DISMISS")}
                  >
                    {busyId === r.id ? (
                      <LoaderCircle size={13} className="animate-spin" />
                    ) : (
                      <Check size={13} />
                    )}
                    Dismiss
                  </Button>
                  <Button
                    size="small"
                    variant="secondary"
                    className="min-h-[36px] px-2.5 text-xs"
                    disabled={busyId === r.id}
                    onClick={() => void handleAction(r.id, "HIDE_CONTENT")}
                  >
                    <EyeOff size={13} />
                    Hide
                  </Button>
                  <Button
                    size="small"
                    variant="secondary"
                    className="min-h-[36px] px-2.5 text-xs"
                    disabled={busyId === r.id}
                    onClick={() => void handleAction(r.id, "WARN_USER", 24)}
                  >
                    <MessageSquareWarning size={13} />
                    Warn 24h
                  </Button>
                  <Button
                    size="small"
                    variant="danger"
                    className="min-h-[36px] px-2.5 text-xs"
                    disabled={busyId === r.id}
                    onClick={() => void handleAction(r.id, "SUSPEND_USER")}
                  >
                    <Ban size={13} />
                    Suspend
                  </Button>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
