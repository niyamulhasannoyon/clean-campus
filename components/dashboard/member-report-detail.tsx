"use client";

import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  RotateCcw,
  Star,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import { SmartMinimalHeader } from "@/components/mobile/minimal-header";
import {
  RatingBottomSheet,
  ReopenReportBottomSheet,
  StatusBadge,
  UrgencyBadge,
} from "@/components/mobile/shared-ui";
import { Button } from "@/components/ui/button";
import { ImageLightbox } from "@/components/ui/image-lightbox";
import { SkeletonBlock } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/community-config";
import { getCategoryMeta } from "@/lib/i18n";
import { useForegroundPolling } from "@/lib/use-polling";
import { isSignalOnlyEvent, useRealtimeEvents } from "@/lib/use-realtime";
import type { CleaningReportItem } from "@/types/campus";

export function MemberReportDetail({ reportId }: { reportId: string }) {
  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const router = useRouter();

  const [report, setReport] = useState<CleaningReportItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);

  const [ratingOpen, setRatingOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [lightboxData, setLightboxData] = useState<{
    images: string[];
    index: number;
    title: string;
  } | null>(null);

  const loadReport = useCallback(
    async (withSpinner = false) => {
      if (withSpinner) setLoading(true);
      try {
        const { response, result } = await apiFetch<{
          report: CleaningReportItem;
        }>(`/api/reports/${reportId}`);
        if (!response.ok || !result.success || !result.data?.report) {
          if (withSpinner) {
            setError(result.error?.message ?? t.member.reportNotFound);
          }
          return;
        }
        setReport(result.data.report);
        setError("");
      } catch {
        if (withSpinner) {
          setError("Connection error. Please try again.");
        }
      } finally {
        if (withSpinner) setLoading(false);
      }
    },
    [reportId, t.member.reportNotFound],
  );

  useEffect(() => {
    void loadReport(true);
  }, [loadReport]);

  const sseConnected = useRealtimeEvents((event) => {
    if (isSignalOnlyEvent(event)) {
      if (event.payload.postId === reportId) {
        void loadReport(false);
      }
      return;
    }
    if (
      "postId" in event.payload &&
      event.payload.postId === reportId &&
      (event.type === "cleaning:report_accepted" ||
        event.type === "cleaning:report_completed" ||
        event.type === "cleaning:report_reopened" ||
        event.type === "community:post_updated")
    ) {
      void loadReport(false);
    }
  }, true);

  useForegroundPolling(
    () => loadReport(false),
    sseConnected ? 20_000 : 4_000,
    true,
  );

  const handleCancel = async () => {
    if (!report || report.status !== "OPEN") return;
    setCancelBusy(true);
    try {
      const { response, result } = await apiFetch(`/api/reports/${report.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "CANCELLED" }),
      });
      if (!response.ok || !result.success) {
        showToast({
          title: result.error?.message ?? "Unable to cancel report.",
          tone: "danger",
        });
        return;
      }
      showToast({
        title: lang === "bn" ? "রিপোর্ট বাতিল করা হয়েছে" : "Report cancelled",
        tone: "ochre",
      });
      router.replace("/dashboard/member?tab=my_reports");
    } finally {
      setCancelBusy(false);
    }
  };

  const myRating = report?.ratings.find((r) => r.fromUserId === user?.id);
  const categoryMeta = report ? getCategoryMeta(report.category, lang) : null;
  const zoneName = report
    ? lang === "bn"
      ? report.zone.nameBn
      : report.zone.nameEn
    : "";

  const isStep2Done = Boolean(
    report &&
      (report.status === "IN_PROGRESS" || report.status === "COMPLETED") &&
      report.acceptedAt,
  );
  const isStep3Done = Boolean(
    report && report.status === "COMPLETED" && report.completedAt,
  );

  return (
    <div className="min-h-[100dvh] bg-ledger-canvas md:flex md:items-center md:justify-center md:bg-ledger-recessed md:px-4 md:py-6">
      <div className="mx-auto flex min-h-[100dvh] w-full flex-col bg-ledger-canvas max-md:max-w-none md:h-[min(860px,calc(100dvh-3rem))] md:min-h-0 md:max-w-[430px] md:overflow-y-auto md:rounded-3xl md:border md:border-ledger-border md:shadow-elevated">
        <SmartMinimalHeader
          title={lang === "bn" ? "রিপোর্টের বিবরণ" : "Report Detail"}
          subtitle={report ? `${report.zone.code} · ${report.floor}` : ""}
          backHref="/dashboard/member?tab=my_reports"
          backLabel={t.nav.myReports}
          showNotifications
        />

        <main className="flex-1 space-y-4 px-4 py-4 pb-8">
          {loading ? (
            <div className="space-y-3">
              <SkeletonBlock className="h-32 w-full rounded-3xl" />
              <SkeletonBlock className="h-44 w-full rounded-3xl" />
              <SkeletonBlock className="h-48 w-full rounded-3xl" />
            </div>
          ) : error || !report ? (
            <div className="rounded-3xl border border-ledger-border bg-ledger-surface p-6 text-center shadow-ledger">
              <p className="text-sm font-bold text-ledger-crimson">
                {error || t.member.reportNotFound}
              </p>
              <Link
                href="/dashboard/member"
                className="mt-4 inline-flex min-h-[42px] items-center justify-center rounded-2xl bg-ledger-forest px-4 text-xs font-bold text-ledger-forestInk"
              >
                {t.nav.feed}
              </Link>
            </div>
          ) : (
            <>
              {/* Header Card */}
              <section className="space-y-2.5 rounded-3xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={report.status} />
                  <UrgencyBadge urgency={report.urgency} />
                  {categoryMeta ? (
                    <span className="rounded-full bg-ledger-recessed px-2.5 py-0.5 text-[11px] font-semibold text-ledger-ink">
                      {categoryMeta.label}
                    </span>
                  ) : null}
                </div>

                <h1 className="text-base font-bold leading-snug text-ledger-ink">
                  {report.title}
                </h1>
                <p className="whitespace-pre-line text-xs leading-relaxed text-ledger-secondary">
                  {report.description}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-xl bg-ledger-forest/10 px-2.5 py-1 font-bold text-ledger-accentInk">
                    <Building2 size={13} />
                    <span className="font-mono">{report.zone.code}</span> ·{" "}
                    {zoneName}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-xl bg-ledger-recessed px-2.5 py-1 font-semibold text-ledger-secondary">
                    <MapPin size={13} />
                    {report.floor} · {report.spotDetail}
                  </span>
                </div>
              </section>

              {/* Reopened alert if reopened */}
              {report.status === "REOPENED" && report.reopenReason ? (
                <section className="rounded-3xl border border-ledger-crimson/35 bg-ledger-crimson/10 p-3.5 text-xs">
                  <p className="flex items-center gap-1.5 font-bold text-ledger-crimson">
                    <AlertTriangle size={14} />
                    {lang === "bn"
                      ? "পুনরায় পরিষ্কারের জন্য খোলা হয়েছে"
                      : "Reopened for re-cleaning"}
                  </p>
                  <p className="mt-1 text-ledger-ink">{report.reopenReason}</p>
                </section>
              ) : null}

              {/* Live 3-step Cleanup Timeline */}
              <section className="rounded-3xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger">
                <h2 className="text-xs font-bold uppercase tracking-wider text-ledger-muted">
                  {lang === "bn" ? "পরিষ্কারের অগ্রগতি" : "Cleanup Progress"}
                </h2>
                <ol className="mt-3 space-y-3">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ledger-forest text-white">
                      <CheckCircle2 size={13} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-ledger-ink">
                        {lang === "bn" ? "রিপোর্ট জমা হয়েছে" : "Reported"}
                      </p>
                      <p className="text-[11px] text-ledger-muted">
                        {formatRelativeTime(report.createdAt, lang)}
                      </p>
                    </div>
                  </li>

                  <li className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                        isStep2Done
                          ? "bg-ledger-forest text-white"
                          : "border border-ledger-border bg-ledger-recessed text-ledger-muted"
                      }`}
                    >
                      <Clock size={13} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-ledger-ink">
                        {lang === "bn"
                          ? "পরিচ্ছন্নতা কর্মী আসছেন"
                          : "Cleaner On the Way"}
                      </p>
                      {report.assignedStaff ? (
                        <p className="text-[11px] text-ledger-secondary">
                          {report.assignedStaff.fullName}
                          {report.assignedStaff.employeeCode
                            ? ` (${report.assignedStaff.employeeCode})`
                            : ""}
                          {report.acceptedAt
                            ? ` · ${formatRelativeTime(report.acceptedAt, lang)}`
                            : ""}
                        </p>
                      ) : (
                        <p className="text-[11px] text-ledger-muted">
                          {lang === "bn"
                            ? "ক্যাম্পাস পরিচ্ছন্নতা দলের অনুমোদনের অপেক্ষায়"
                            : "Waiting for a zone cleaner to accept"}
                        </p>
                      )}
                    </div>
                  </li>

                  <li className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                        isStep3Done
                          ? "bg-ledger-forest text-white"
                          : "border border-ledger-border bg-ledger-recessed text-ledger-muted"
                      }`}
                    >
                      <CheckCircle2 size={13} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-ledger-ink">
                        {lang === "bn" ? "পরিষ্কার সম্পন্ন" : "Cleaned"}
                      </p>
                      {report.completedAt ? (
                        <p className="text-[11px] text-ledger-secondary">
                          {formatRelativeTime(report.completedAt, lang)}
                          {report.completionNote
                            ? ` · ${report.completionNote}`
                            : ""}
                        </p>
                      ) : (
                        <p className="text-[11px] text-ledger-muted">
                          {lang === "bn"
                            ? "পরিষ্কারের পরের ছবি আপলোড হলে সম্পন্ন হবে"
                            : "Completed once after-cleanup photo is uploaded"}
                        </p>
                      )}
                    </div>
                  </li>
                </ol>

                {report.assignedStaff?.phone ? (
                  <a
                    href={`tel:${report.assignedStaff.phone}`}
                    className="mt-4 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl border border-ledger-forest/35 bg-ledger-forest/10 px-4 text-xs font-bold text-ledger-accentInk transition hover:bg-ledger-forest/15"
                  >
                    <Phone size={14} />
                    {t.member.callStaff}: {report.assignedStaff.fullName}
                  </a>
                ) : null}
              </section>

              {/* Before vs After Photos */}
              <section className="space-y-3 rounded-3xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-ledger-muted">
                    {lang === "bn" ? "আগের ছবি" : "Before Photos"} ({report.beforePhotos.length})
                  </h2>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {report.beforePhotos.map((src, idx) => (
                      <button
                        key={`before-${src}-${idx}`}
                        type="button"
                        onClick={() =>
                          setLightboxData({
                            images: report.beforePhotos,
                            index: idx,
                            title: lang === "bn" ? "আগের ছবি" : "Before Photos",
                          })
                        }
                        className="aspect-square overflow-hidden rounded-2xl border border-ledger-border bg-ledger-recessed"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src}
                          alt={`Before cleanup ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                {report.afterPhotos.length > 0 ? (
                  <div className="border-t border-ledger-border/70 pt-3">
                    <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ledger-accentInk">
                      <CheckCircle2 size={13} />
                      {lang === "bn" ? "পরিষ্কারের পরের ছবি" : "After-Cleanup Proof"} ({report.afterPhotos.length})
                    </h2>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {report.afterPhotos.map((src, idx) => (
                        <button
                          key={`after-${src}-${idx}`}
                          type="button"
                          onClick={() =>
                            setLightboxData({
                              images: report.afterPhotos,
                              index: idx,
                              title:
                                lang === "bn"
                                  ? "পরিষ্কারের পরের ছবি"
                                  : "After-Cleanup Proof",
                            })
                          }
                          className="aspect-square overflow-hidden rounded-2xl border-2 border-ledger-forest/40 bg-ledger-recessed"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={src}
                            alt={`After cleanup ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>

              {/* Completion Rating / Reopen OR Cancel Actions */}
              {report.status === "COMPLETED" &&
              user?.id === report.reporterId ? (
                <section className="space-y-2.5 rounded-3xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger">
                  {myRating ? (
                    <div className="flex items-center justify-between gap-2 rounded-2xl bg-ledger-forest/10 px-3.5 py-3">
                      <div>
                        <p className="text-xs font-bold text-ledger-accentInk">
                          {lang === "bn"
                            ? "আপনার দেওয়া রেটিং"
                            : "Your cleanliness rating"}
                        </p>
                        {myRating.comment ? (
                          <p className="mt-0.5 text-xs text-ledger-secondary">
                            “{myRating.comment}”
                          </p>
                        ) : null}
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-ledger-amber">
                        <Star size={14} className="fill-current" />
                        {myRating.score}/5
                      </span>
                    </div>
                  ) : (
                    <Button
                      className="w-full"
                      onClick={() => setRatingOpen(true)}
                    >
                      <Star size={15} />
                      {lang === "bn"
                        ? "পরিচ্ছন্নতা রেটিং দিন (১-৫★)"
                        : "Rate Cleanup Quality (1–5★)"}
                    </Button>
                  )}

                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => setReopenOpen(true)}
                  >
                    <RotateCcw size={14} />
                    {lang === "bn"
                      ? "এখনো পরিষ্কার হয়নি (পুনরায় খুলুন)"
                      : "Not Cleaned Yet (Reopen)"}
                  </Button>
                </section>
              ) : null}

              {report.status === "OPEN" && user?.id === report.reporterId ? (
                <Button
                  variant="danger"
                  disabled={cancelBusy}
                  onClick={() => void handleCancel()}
                  className="w-full"
                >
                  <Trash2 size={15} />
                  {t.member.cancelReport}
                </Button>
              ) : null}
            </>
          )}
        </main>
      </div>

      <ImageLightbox
        images={lightboxData?.images ?? []}
        initialIndex={lightboxData ? lightboxData.index : null}
        altPrefix={lightboxData?.title ?? "Report photo"}
        onClose={() => setLightboxData(null)}
      />

      {report ? (
        <>
          <RatingBottomSheet
            open={ratingOpen}
            postId={report.id}
            targetName={report.assignedStaff?.fullName ?? "Cleaning Staff"}
            onClose={() => setRatingOpen(false)}
            onSubmitted={() => void loadReport(false)}
          />
          <ReopenReportBottomSheet
            open={reopenOpen}
            reportId={report.id}
            reportTitle={report.title}
            onClose={() => setReopenOpen(false)}
            onSubmitted={() => void loadReport(false)}
          />
        </>
      ) : null}
    </div>
  );
}
