"use client";

import { Building2, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { AdminZoneRecord } from "@/components/admin/admin-types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { ZONE_TYPES } from "@/lib/constants";
import type { ZoneType } from "@/types/campus";

export function ZonesSection({
  zones,
  loading,
  onMutated,
}: {
  zones: AdminZoneRecord[];
  loading: boolean;
  onMutated: () => void;
}) {
  const { showToast } = useToast();
  const [code, setCode] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [nameBn, setNameBn] = useState("");
  const [type, setType] = useState<ZoneType>("ACADEMIC");
  const [sortOrder, setSortOrder] = useState(zones.length + 1);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const { response, result } = await apiFetch("/api/admin/zones", {
        method: "POST",
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          nameEn: nameEn.trim(),
          nameBn: nameBn.trim(),
          type,
          isActive: true,
          sortOrder: Number(sortOrder) || 0,
        }),
      });
      if (!response.ok || !result.success) {
        showToast({
          title: result.error?.message ?? "Unable to create campus zone.",
          tone: "danger",
        });
        return;
      }
      showToast({ title: "Campus zone added", tone: "success" });
      setCode("");
      setNameEn("");
      setNameBn("");
      setSortOrder(zones.length + 2);
      onMutated();
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (zone: AdminZoneRecord) => {
    setBusyId(zone.id);
    try {
      const { response, result } = await apiFetch(
        `/api/admin/zones/${zone.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ isActive: !zone.isActive }),
        },
      );
      if (response.ok && result.success) {
        showToast({
          title: zone.isActive ? "Zone deactivated" : "Zone activated",
          tone: "ochre",
        });
        onMutated();
      } else {
        showToast({
          title: result.error?.message ?? "Unable to update zone status.",
          tone: "danger",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (zone: AdminZoneRecord) => {
    setBusyId(zone.id);
    try {
      const { response, result } = await apiFetch(
        `/api/admin/zones/${zone.id}`,
        { method: "DELETE" },
      );
      if (!response.ok || !result.success) {
        showToast({
          title:
            result.error?.message ??
            "Cannot delete zone that already has cleaning reports.",
          tone: "danger",
        });
        return;
      }
      showToast({ title: "Zone deleted", tone: "ochre" });
      onMutated();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Add Zone Form */}
      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-ledger-ink">
          <Building2 size={16} className="text-ledger-forest" />
          Add Campus Building / Zone
        </h2>
        <form
          onSubmit={handleCreate}
          className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
        >
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Code (e.g. AC-4)"
            required
            className="h-10 rounded-xl border border-ledger-border bg-ledger-canvas px-3 font-mono text-xs uppercase text-ledger-ink"
          />
          <input
            type="text"
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
            placeholder="English Name"
            required
            className="h-10 rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-xs text-ledger-ink"
          />
          <input
            type="text"
            value={nameBn}
            onChange={(e) => setNameBn(e.target.value)}
            placeholder="বাংলা নাম"
            required
            className="h-10 rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-xs text-ledger-ink"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as ZoneType)}
            className="h-10 rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-xs font-semibold text-ledger-ink"
          >
            {ZONE_TYPES.map((zt) => (
              <option key={zt} value={zt}>
                {zt}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value))}
              className="h-10 w-16 rounded-xl border border-ledger-border bg-ledger-canvas px-2 text-center font-mono text-xs text-ledger-ink"
              title="Sort order"
            />
            <Button type="submit" disabled={creating} className="flex-1">
              {creating ? (
                <LoaderCircle size={14} className="animate-spin" />
              ) : (
                <Plus size={14} />
              )}
              Add
            </Button>
          </div>
        </form>
      </Card>

      {/* Zones List */}
      {loading ? (
        <div className="h-64 rounded-2xl bg-ledger-recessed" />
      ) : zones.length === 0 ? (
        <EmptyState
          title="No campus zones"
          description="Create at least one campus zone above."
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-ledger-border bg-ledger-recessed/50 text-[11px] text-ledger-muted">
                <th className="px-4 py-3 font-semibold">Order</th>
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Name (EN / BN)</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Reports</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ledger-border/60">
              {zones.map((z) => (
                <tr key={z.id}>
                  <td className="px-4 py-3 font-mono text-ledger-muted">
                    #{z.sortOrder}
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-ledger-accentInk">
                    {z.code}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ledger-ink">{z.nameEn}</p>
                    <p className="text-[11px] text-ledger-muted">{z.nameBn}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-ledger-recessed px-2.5 py-0.5 text-[10px] font-bold text-ledger-secondary">
                      {z.type}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-ledger-ink">
                    {z.reportCount}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button
                        size="small"
                        variant={z.isActive ? "secondary" : "primary"}
                        disabled={busyId === z.id}
                        onClick={() => void handleToggleActive(z)}
                      >
                        {z.isActive ? "Deactivate" : "Activate"}
                      </Button>
                      <Button
                        size="small"
                        variant="danger"
                        disabled={busyId === z.id || z.reportCount > 0}
                        onClick={() => void handleDelete(z)}
                        title={
                          z.reportCount > 0
                            ? "Cannot delete zone with existing reports"
                            : "Delete zone"
                        }
                      >
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
