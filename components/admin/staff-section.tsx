"use client";

import { Check, LoaderCircle, Search, ShieldAlert, Star } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  AdminStaffRecord,
  AdminZoneRecord,
} from "@/components/admin/admin-types";
import { useLanguage } from "@/components/i18n/language-provider";
import { StatusBadge } from "@/components/mobile/shared-ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import type { StaffShift, StaffVerificationStatus } from "@/types/auth";

export function StaffSection({
  staff,
  zones,
  loading,
  onMutated,
}: {
  staff: AdminStaffRecord[];
  zones: AdminZoneRecord[];
  loading: boolean;
  onMutated: () => void;
}) {
  const { lang } = useLanguage();
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState<
    "ALL" | StaffVerificationStatus
  >("ALL");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [zoneDrafts, setZoneDrafts] = useState<Record<string, string[]>>({});
  const [shiftDrafts, setShiftDrafts] = useState<Record<string, StaffShift>>(
    {},
  );
  const [codeDrafts, setCodeDrafts] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return staff.filter((item) => {
      if (
        statusFilter !== "ALL" &&
        item.verificationStatus !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.user.fullName.toLowerCase().includes(q) ||
        item.user.phone.toLowerCase().includes(q) ||
        (item.employeeCode?.toLowerCase().includes(q) ?? false) ||
        item.user.departmentOrHall.toLowerCase().includes(q)
      );
    });
  }, [staff, statusFilter, query]);

  const patchStaff = async (
    id: string,
    payload: {
      verificationStatus?: StaffVerificationStatus;
      assignedZoneIds?: string[];
      shift?: StaffShift;
      employeeCode?: string | null;
    },
    successTitle: string,
  ) => {
    setBusyId(id);
    try {
      const { response, result } = await apiFetch(`/api/admin/staff/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      if (!response.ok || !result.success) {
        showToast({
          title: result.error?.message ?? "Unable to update staff record.",
          tone: "danger",
        });
        return;
      }
      showToast({ title: successTitle, tone: "success" });
      onMutated();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "PENDING", "APPROVED", "SUSPENDED"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === st
                  ? "bg-ledger-forest text-ledger-forestInk"
                  : "bg-ledger-recessed text-ledger-secondary hover:text-ledger-ink"
              }`}
            >
              {st} (
              {st === "ALL"
                ? staff.length
                : staff.filter((s) => s.verificationStatus === st).length}
              )
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ledger-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search staff name, code, phone..."
            className="h-9 w-full rounded-xl border border-ledger-border bg-ledger-canvas pl-9 pr-3 text-xs text-ledger-ink placeholder:text-ledger-muted focus:border-ledger-forest focus:outline-none"
          />
        </div>
      </Card>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-56 rounded-2xl bg-ledger-recessed" />
          <div className="h-56 rounded-2xl bg-ledger-recessed" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No cleaning staff matched"
          description="Registered Cleaning Staff / মামা accounts appear here for approval & zone assignment."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((item) => {
            const selectedZones =
              zoneDrafts[item.id] ?? item.assignedZoneIds;
            const currentShift = shiftDrafts[item.id] ?? item.shift;
            const currentCode =
              codeDrafts[item.id] ?? item.employeeCode ?? "";

            return (
              <Card key={item.id} className="space-y-3.5 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-ledger-ink">
                      {item.user.fullName}
                    </h3>
                    <p className="text-xs text-ledger-secondary">
                      {item.user.phone} · {item.user.departmentOrHall}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-ledger-muted">
                      <Star size={11} className="fill-current text-ledger-amber" />
                      {item.user.ratingCount > 0
                        ? `${item.user.ratingAvg.toFixed(1)} (${item.user.ratingCount})`
                        : "No ratings yet"}
                    </p>
                  </div>
                  <StatusBadge status={item.verificationStatus} />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-semibold text-ledger-muted">
                      Employee Code
                    </label>
                    <input
                      type="text"
                      value={currentCode}
                      onChange={(e) =>
                        setCodeDrafts((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      placeholder="CLN-01"
                      className="mt-1 h-9 w-full rounded-xl border border-ledger-border bg-ledger-canvas px-2.5 font-mono text-xs text-ledger-ink focus:border-ledger-forest focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-ledger-muted">
                      Shift
                    </label>
                    <select
                      value={currentShift}
                      onChange={(e) =>
                        setShiftDrafts((prev) => ({
                          ...prev,
                          [item.id]: e.target.value as StaffShift,
                        }))
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-ledger-border bg-ledger-canvas px-2.5 text-xs font-semibold text-ledger-ink focus:border-ledger-forest focus:outline-none"
                    >
                      <option value="MORNING">MORNING</option>
                      <option value="AFTERNOON">AFTERNOON</option>
                      <option value="FULL_DAY">FULL_DAY</option>
                    </select>
                  </div>
                </div>

                {/* Assigned Campus Zones Multi-Select */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-ledger-muted">
                    Assigned Campus Zones ({selectedZones.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {zones.map((z) => {
                      const checked = selectedZones.includes(z.id);
                      return (
                        <button
                          key={z.id}
                          type="button"
                          onClick={() => {
                            setZoneDrafts((prev) => {
                              const base = prev[item.id] ?? item.assignedZoneIds;
                              const next = base.includes(z.id)
                                ? base.filter((id) => id !== z.id)
                                : [...base, z.id];
                              return { ...prev, [item.id]: next };
                            });
                          }}
                          className={`rounded-lg border px-2 py-1 font-mono text-[11px] font-bold transition ${
                            checked
                              ? "border-ledger-forest bg-ledger-forest text-ledger-forestInk"
                              : "border-ledger-border bg-ledger-recessed text-ledger-secondary"
                          }`}
                        >
                          {z.code}
                          {lang === "bn" ? "" : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 border-t border-ledger-border pt-3">
                  <Button
                    size="small"
                    variant="secondary"
                    disabled={busyId === item.id}
                    onClick={() =>
                      void patchStaff(
                        item.id,
                        {
                          assignedZoneIds: selectedZones,
                          shift: currentShift,
                          employeeCode: currentCode.trim() || null,
                        },
                        "Assigned zones & shift saved",
                      )
                    }
                  >
                    {busyId === item.id ? (
                      <LoaderCircle size={13} className="animate-spin" />
                    ) : (
                      <Check size={13} />
                    )}
                    Save Assignment
                  </Button>

                  {item.verificationStatus !== "APPROVED" ? (
                    <Button
                      size="small"
                      disabled={busyId === item.id}
                      onClick={() =>
                        void patchStaff(
                          item.id,
                          {
                            verificationStatus: "APPROVED",
                            assignedZoneIds: selectedZones,
                            shift: currentShift,
                            employeeCode: currentCode.trim() || null,
                          },
                          "Cleaning staff approved!",
                        )
                      }
                    >
                      Approve Staff
                    </Button>
                  ) : (
                    <Button
                      size="small"
                      variant="danger"
                      disabled={busyId === item.id}
                      onClick={() =>
                        void patchStaff(
                          item.id,
                          { verificationStatus: "SUSPENDED" },
                          "Cleaning staff suspended",
                        )
                      }
                    >
                      <ShieldAlert size={13} />
                      Suspend
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
