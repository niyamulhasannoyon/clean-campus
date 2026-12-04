"use client";

import { Check, RotateCcw } from "lucide-react";
import { useState } from "react";
import type { PasswordResetRecord } from "@/components/admin/admin-types";
import { StatusBadge } from "@/components/mobile/shared-ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export function PasswordResetsSection({
  resets,
  loading,
  busyId,
  onUpdateStatus,
}: {
  resets: PasswordResetRecord[];
  loading: boolean;
  busyId: string | null;
  onUpdateStatus: (id: string, status: "PENDING" | "HANDLED") => void;
}) {
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "HANDLED">("ALL");

  const filtered = resets.filter(
    (req) => filter === "ALL" || req.status === filter,
  );

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap gap-1.5 p-4">
        {(["ALL", "PENDING", "HANDLED"] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilter(status)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filter === status
                ? "bg-ledger-forest text-ledger-forestInk"
                : "bg-ledger-recessed text-ledger-secondary hover:text-ledger-ink"
            }`}
          >
            {status === "ALL"
              ? `All (${resets.length})`
              : status === "PENDING"
                ? `Pending (${resets.filter((r) => r.status === "PENDING").length})`
                : `Handled (${resets.filter((r) => r.status === "HANDLED").length})`}
          </button>
        ))}
      </Card>

      {loading ? (
        <div className="h-56 rounded-xl bg-ledger-recessed" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No reset requests"
          description="Submitted reset requests will appear here."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-ledger-border bg-ledger-recessed text-xs font-medium text-ledger-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Account
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Submitted
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ledger-border">
                {filtered.map((req) => (
                  <tr
                    key={req.id}
                    className="transition hover:bg-ledger-recessed/40"
                  >
                    <td className="px-4 py-3.5 font-mono text-sm font-bold text-ledger-ink">
                      {req.identifier}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-ledger-muted">
                      {new Date(req.createdAt).toLocaleString("en-BD", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={req.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {req.status === "PENDING" ? (
                        <Button
                          size="small"
                          className="min-h-[36px] px-3 text-xs"
                          disabled={busyId === req.id}
                          onClick={() => onUpdateStatus(req.id, "HANDLED")}
                        >
                          <Check size={13} />
                          Mark Handled
                        </Button>
                      ) : (
                        <Button
                          size="small"
                          variant="secondary"
                          className="min-h-[36px] px-3 text-xs"
                          disabled={busyId === req.id}
                          onClick={() => onUpdateStatus(req.id, "PENDING")}
                        >
                          <RotateCcw size={13} />
                          Reopen
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
