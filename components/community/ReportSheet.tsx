"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { SelectField, TextareaField } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { triggerHaptic } from "@/lib/native";
import type { ReportReason, ReportTargetType } from "@/types/community";

const REPORT_REASON_OPTIONS: Array<{ value: ReportReason; label: string }> = [
  { value: "SPAM", label: "Spam or duplicate report" },
  { value: "INAPPROPRIATE", label: "Inappropriate or abusive content" },
  { value: "HARASSMENT", label: "Harassment or threats" },
  { value: "MISLEADING", label: "Misleading location or photo" },
  { value: "FRAUD_OR_SCAM", label: "Fake report or prank" },
  { value: "CONTACT_LEAK", label: "Exposed private contact info" },
  { value: "OTHER", label: "Other issue" },
];

export function ReportSheet({
  open,
  target,
  onClose,
}: {
  open: boolean;
  target: {
    targetType: ReportTargetType;
    targetId: string;
    label: string;
  } | null;
  onClose: () => void;
}) {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const [reason, setReason] = useState<ReportReason>("SPAM");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    setError("");
    try {
      const { response, result } = await apiFetch("/api/community/report", {
        method: "POST",
        body: JSON.stringify({
          targetType: target.targetType,
          targetId: target.targetId,
          reason,
          note: note.trim() || undefined,
        }),
      });

      if (!response.ok || !result.success) {
        setError(result.error?.message ?? "Unable to submit report.");
        void triggerHaptic("error");
        return;
      }

      void triggerHaptic("success");
      showToast({
        title: "Report submitted",
        description: "Moderators will review this shortly.",
        tone: "ochre",
      });
      setNote("");
      onClose();
    } catch {
      setError("Connection error. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t.community.reportTitle}
      subtitle={target?.label}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <SelectField
          label={lang === "bn" ? "রিপোর্টের কারণ" : "Reason"}
          value={reason}
          onChange={(e) => setReason(e.target.value as ReportReason)}
        >
          {REPORT_REASON_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </SelectField>

        <TextareaField
          label={lang === "bn" ? "বিস্তারিত বিবরণ (ঐচ্ছিক)" : "Additional details (optional)"}
          placeholder={t.community.reportReasonPlaceholder}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-ledger-crimson/35 bg-ledger-crimson/10 px-3 py-2.5 text-xs font-medium text-ledger-crimson"
          >
            {error}
          </p>
        ) : null}

        <Button type="submit" variant="danger" disabled={busy} className="w-full">
          {busy ? (
            <>
              <LoaderCircle size={16} className="animate-spin" />{" "}
              {t.common.loading}
            </>
          ) : (
            lang === "bn" ? "রিপোর্ট পাঠান" : "Submit report"
          )}
        </Button>
      </form>
    </BottomSheet>
  );
}
