"use client";

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type {
  AdminAuditLogRecord,
  PaginationMeta,
} from "@/components/admin/admin-types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { apiFetch } from "@/lib/api-client";

const TARGET_TYPES = [
  "ALL",
  "USER",
  "CLEANING_REPORT",
  "CAMPUS_ZONE",
  "STAFF_PROFILE",
  "COMMENT",
  "LIKE",
  "REPORT",
] as const;

export function AuditLogsSection({ refreshKey }: { refreshKey: number }) {
  const [logs, setLogs] = useState<AdminAuditLogRecord[]>([]);
  const [targetType, setTargetType] = useState<string>("ALL");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "25",
      });
      if (targetType !== "ALL") params.set("targetType", targetType);
      if (query.trim()) params.set("q", query.trim());

      const { response, result } = await apiFetch<{
        logs: AdminAuditLogRecord[];
        pagination: PaginationMeta;
      }>(`/api/admin/audit-logs?${params.toString()}`);

      if (response.ok && result.success && result.data) {
        setLogs(result.data.logs);
        setPagination(result.data.pagination);
      }
    } finally {
      setLoading(false);
    }
  }, [page, targetType, query]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs, refreshKey]);

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {TARGET_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTargetType(t);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                targetType === t
                  ? "bg-ledger-forest text-ledger-forestInk"
                  : "bg-ledger-recessed text-ledger-secondary hover:text-ledger-ink"
              }`}
            >
              {t === "ALL" ? "All Targets" : t}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-80">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ledger-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search action, target ID, or admin..."
            aria-label="Search audit logs"
            className="h-9 w-full rounded-xl border border-ledger-border bg-ledger-canvas pl-9 pr-3 text-xs text-ledger-ink placeholder:text-ledger-muted focus:border-ledger-forest focus:outline-none"
          />
        </div>
      </Card>

      {loading ? (
        <div className="h-72 rounded-xl bg-ledger-recessed" />
      ) : logs.length === 0 ? (
        <EmptyState
          title="No audit logs yet"
          description="Admin moderation and control actions will be recorded here."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-ledger-border bg-ledger-recessed text-xs font-medium text-ledger-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Time
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Admin
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Action
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Target
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ledger-border">
                {logs.map((log) => (
                  <tr
                    key={log.id}
                    className="transition hover:bg-ledger-recessed/40"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ledger-muted">
                      {new Date(log.createdAt).toLocaleString("en-BD", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ledger-ink">
                        {log.admin.fullName}
                      </p>
                      <p className="text-[11px] text-ledger-muted">
                        {log.admin.email}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-ledger-recessed px-2 py-0.5 font-mono text-[10px] font-bold text-ledger-ink">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-ledger-secondary">
                      {log.targetType} · {log.targetId.slice(0, 12)}…
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 font-mono text-[11px] text-ledger-muted">
                      {log.meta ? JSON.stringify(log.meta) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-ledger-border px-4 py-3 text-xs text-ledger-muted">
              <span className="font-mono tabular-nums">
                Page {pagination.page} of {pagination.totalPages} (
                {pagination.total} entries)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="small"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} />
                  Prev
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  disabled={page >= pagination.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.totalPages, p + 1))
                  }
                >
                  Next
                  <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
      )}
    </div>
  );
}
