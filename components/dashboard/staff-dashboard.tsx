"use client";

import {
  AlertTriangle,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Phone,
  Search,
  ShieldAlert,
  Star,
  User as UserIcon,
  Wrench,
  X,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import { MobileAppShell } from "@/components/mobile/app-shell";
import {
  ProfileTab,
  StatusBadge,
  UrgencyBadge,
  useProfileTabReturnEffect,
} from "@/components/mobile/shared-ui";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { ImageLightbox } from "@/components/ui/image-lightbox";
import { SkeletonBlock } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/community-config";
import { formatNumber, getCategoryMeta } from "@/lib/i18n";
import {
  captureCompressedPhotoFiles,
  compressImageFileToBlob,
  isNativePlatform,
  triggerHaptic,
} from "@/lib/native";
import { useForegroundPolling } from "@/lib/use-polling";
import { useRealtimeEvents } from "@/lib/use-realtime";
import type { CampusZoneItem, CleaningReportItem } from "@/types/campus";

type StaffTab = "queue" | "tasks" | "cleaned" | "profile";

interface StaffStats {
  cleanedToday: number;
  cleanedThisWeek: number;
  totalCleaned: number;
  ratingAvg: number;
  ratingCount: number;
}

interface AfterPhotoSlot {
  id: string;
  previewUrl: string;
  uploadedUrl: string | null;
  uploading: boolean;
}

export function StaffDashboard() {
  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const searchParams = useSearchParams();

  const initialTabParam = searchParams.get("tab");
  const resolvedInitialTab: StaffTab =
    initialTabParam === "tasks" ||
    initialTabParam === "cleaned" ||
    initialTabParam === "profile"
      ? initialTabParam
      : "queue";

  const [activeTab, setActiveTab] = useState<StaffTab>(resolvedInitialTab);
  const [zones, setZones] = useState<CampusZoneItem[]>([]);
  const [queueReports, setQueueReports] = useState<CleaningReportItem[]>([]);
  const [myTasks, setMyTasks] = useState<CleaningReportItem[]>([]);
  const [completedTasks, setCompletedTasks] = useState<CleaningReportItem[]>(
    [],
  );
  const [stats, setStats] = useState<StaffStats>({
    cleanedToday: 0,
    cleanedThisWeek: 0,
    totalCleaned: 0,
    ratingAvg: 0,
    ratingCount: 0,
  });

  const [myZonesOnly, setMyZonesOnly] = useState(true);
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [zoneFilter, setZoneFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [acceptBusyId, setAcceptBusyId] = useState<string | null>(null);

  const [completingTask, setCompletingTask] =
    useState<CleaningReportItem | null>(null);
  const [afterPhotos, setAfterPhotos] = useState<AfterPhotoSlot[]>([]);
  const [completionNote, setCompletionNote] = useState("");
  const [completeBusy, setCompleteBusy] = useState(false);

  const [lightboxData, setLightboxData] = useState<{
    images: string[];
    index: number;
    title: string;
  } | null>(null);

  const afterFileRef = useRef<HTMLInputElement | null>(null);
  const afterCameraRef = useRef<HTMLInputElement | null>(null);
  const afterPreviewUrlsRef = useRef<Set<string>>(new Set());

  const revokeAfterPreviewUrl = useCallback((url: string) => {
    afterPreviewUrlsRef.current.delete(url);
    if (url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  }, []);

  const clearAfterPhotos = useCallback(() => {
    afterPreviewUrlsRef.current.forEach((url) => {
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    });
    afterPreviewUrlsRef.current.clear();
    setAfterPhotos([]);
  }, []);

  useEffect(() => {
    const previewUrls = afterPreviewUrlsRef.current;
    return () => {
      previewUrls.forEach((url) => {
        if (url.startsWith("blob:")) URL.revokeObjectURL(url);
      });
      previewUrls.clear();
    };
  }, []);

  const loadStaffData = useCallback(
    async (withSpinner = false) => {
      if (withSpinner) setLoading(true);
      try {
        const params = new URLSearchParams({
          myZonesOnly: myZonesOnly ? "true" : "false",
        });
        if (urgentOnly) params.set("urgency", "URGENT");
        if (zoneFilter !== "ALL") params.set("zoneId", zoneFilter);
        if (query.trim()) params.set("q", query.trim());

        const [zonesRes, reportsRes] = await Promise.all([
          apiFetch<{ zones: CampusZoneItem[] }>("/api/zones"),
          apiFetch<{
            queueReports: CleaningReportItem[];
            myTasks: CleaningReportItem[];
            completedTasks: CleaningReportItem[];
            stats: StaffStats;
          }>(`/api/reports?${params.toString()}`),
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
          setQueueReports(reportsRes.result.data.queueReports ?? []);
          setMyTasks(reportsRes.result.data.myTasks ?? []);
          setCompletedTasks(reportsRes.result.data.completedTasks ?? []);
          if (reportsRes.result.data.stats) {
            setStats(reportsRes.result.data.stats);
          }
        }
      } finally {
        setLoading(false);
      }
    },
    [myZonesOnly, urgentOnly, zoneFilter, query],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadStaffData(false);
    }, 120);
    return () => clearTimeout(timer);
  }, [loadStaffData]);

  const handleOpenProfileTab = useCallback(() => {
    setActiveTab("profile");
    void loadStaffData(false);
  }, [loadStaffData]);

  useProfileTabReturnEffect(handleOpenProfileTab);

  const sseConnected = useRealtimeEvents(() => {
    void loadStaffData(false);
  }, true);

  useForegroundPolling(
    () => loadStaffData(false),
    sseConnected ? 20_000 : 5_000,
    true,
  );

  const handleAcceptTask = async (reportId: string) => {
    setAcceptBusyId(reportId);
    try {
      const { response, result } = await apiFetch(
        `/api/reports/${reportId}/accept`,
        { method: "POST" },
      );
      if (!response.ok || !result.success) {
        showToast({
          title: result.error?.message ?? "Unable to accept task.",
          tone: "danger",
        });
        void triggerHaptic("error");
        return;
      }
      void triggerHaptic("success");
      showToast({
        title:
          lang === "bn"
            ? "কাজ গ্রহণ করা হয়েছে — আপনার টাস্ক লিস্টে যোগ হয়েছে"
            : "Task accepted — moved to My Tasks",
        tone: "success",
      });
      await loadStaffData(false);
      setActiveTab("tasks");
    } finally {
      setAcceptBusyId(null);
    }
  };

  const handleUploadAfterPhotos = async (files: File[]) => {
    const remaining = 3 - afterPhotos.length;
    if (remaining <= 0) return;

    for (const file of files.slice(0, remaining)) {
      const slotId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const previewUrl = URL.createObjectURL(file);
      setAfterPhotos((prev) => [
        ...prev,
        { id: slotId, previewUrl, uploadedUrl: null, uploading: true },
      ]);
      afterPreviewUrlsRef.current.add(previewUrl);

      try {
        const compressed = await compressImageFileToBlob(file);
        const fd = new FormData();
        fd.append("file", compressed.file);
        fd.append("thumb", compressed.thumb);
        fd.append("purpose", "after");

        const { response: res, result: json } = await apiFetch<{
          url: string;
          thumbUrl: string;
        }>("/api/uploads/image", {
          method: "POST",
          body: fd,
        });
        if (!res.ok || !json.success || !json.data?.url) {
          throw new Error(json.error?.message ?? "Upload failed");
        }
        const uploadedUrl = json.data.url;
        setAfterPhotos((prev) =>
          prev.map((slot) =>
            slot.id === slotId
              ? { ...slot, uploadedUrl, uploading: false }
              : slot,
          ),
        );
      } catch (err) {
        revokeAfterPreviewUrl(previewUrl);
        setAfterPhotos((prev) => prev.filter((slot) => slot.id !== slotId));
        showToast({
          title:
            err instanceof Error ? err.message : "Failed to upload proof photo.",
          tone: "danger",
        });
      }
    }
  };

  const handleAfterFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length > 0) void handleUploadAfterPhotos(files);
  };

  const handleNativeAfterPicker = async (source: "CAMERA" | "PHOTOS") => {
    if (!isNativePlatform()) {
      if (source === "CAMERA") afterCameraRef.current?.click();
      else afterFileRef.current?.click();
      return;
    }
    try {
      const captured = await captureCompressedPhotoFiles(
        source === "CAMERA" ? "camera" : "gallery",
      );
      if (captured?.file) await handleUploadAfterPhotos([captured.file]);
    } catch {
      if (source === "CAMERA") afterCameraRef.current?.click();
      else afterFileRef.current?.click();
    }
  };

  const handleCompleteSubmit = async () => {
    if (!completingTask) return;
    if (afterPhotos.some((p) => p.uploading)) {
      showToast({
        title:
          lang === "bn"
            ? "ছবি আপলোড শেষ হওয়া পর্যন্ত অপেক্ষা করুন"
            : "Please wait for uploads to finish",
        tone: "ochre",
      });
      return;
    }

    const urls = afterPhotos
      .map((p) => p.uploadedUrl)
      .filter((u): u is string => Boolean(u));

    if (urls.length === 0) {
      showToast({
        title:
          lang === "bn"
            ? "কমপক্ষে ১টি পরিষ্কারের পরের ছবি (After Photo) যুক্ত করুন"
            : "Please upload at least 1 after-cleanup proof photo",
        tone: "danger",
      });
      return;
    }

    setCompleteBusy(true);
    try {
      const { response, result } = await apiFetch(
        `/api/reports/${completingTask.id}/complete`,
        {
          method: "POST",
          body: JSON.stringify({
            afterPhotos: urls,
            completionNote: completionNote.trim() || undefined,
          }),
        },
      );

      if (!response.ok || !result.success) {
        showToast({
          title: result.error?.message ?? "Unable to mark task completed.",
          tone: "danger",
        });
        void triggerHaptic("error");
        return;
      }

      void triggerHaptic("success");
      showToast({
        title:
          lang === "bn"
            ? "পরিষ্কার সম্পন্ন হয়েছে!"
            : "Cleanup marked as completed!",
        tone: "success",
      });
      setCompletingTask(null);
      clearAfterPhotos();
      setCompletionNote("");
      await loadStaffData(false);
      setActiveTab("cleaned");
    } finally {
      setCompleteBusy(false);
    }
  };

  if (!user) return null;

  const staffStatus = user.staffProfile?.verificationStatus ?? "PENDING";
  const assignedZoneCount = user.staffProfile?.assignedZoneIds?.length ?? 0;

  const quickCompletionNotes =
    lang === "bn"
      ? [
          "সম্পূর্ণ পরিষ্কার ও জীবাণুমুক্ত করা হয়েছে",
          "ডাস্টবিন খালি করে নতুন ব্যাগ দেওয়া হয়েছে",
          "পানি/ময়লা মুছে শুকনো করা হয়েছে",
        ]
      : [
          "Area cleaned and sanitized",
          "Bin emptied and liner replaced",
          "Spill mopped and dried",
        ];

  return (
    <MobileAppShell<StaffTab>
      title={t.brand.name}
      subtitle={
        user.staffProfile?.employeeCode
          ? `${user.staffProfile.employeeCode} · ${t.staff.dashboardTitle}`
          : t.staff.dashboardTitle
      }
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onRefresh={() => loadStaffData(false)}
      tabs={[
        {
          id: "queue",
          label:
            queueReports.length > 0
              ? `${t.nav.queue} (${queueReports.length})`
              : t.nav.queue,
          icon: ClipboardCheck,
        },
        {
          id: "tasks",
          label:
            myTasks.length > 0
              ? `${t.nav.myTasks} (${myTasks.length})`
              : t.nav.myTasks,
          icon: Wrench,
        },
        { id: "cleaned", label: t.nav.cleaned, icon: CheckCircle2 },
        { id: "profile", label: t.nav.profile, icon: UserIcon },
      ]}
    >
      {staffStatus !== "APPROVED" && activeTab !== "profile" ? (
        <section className="rounded-3xl border border-ledger-amber/40 bg-ledger-amber/10 p-5 text-center shadow-ledger">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-ledger-amber/20 text-ledger-amber">
            <ShieldAlert size={24} />
          </div>
          <h2 className="text-base font-bold text-ledger-ink">
            {staffStatus === "SUSPENDED"
              ? t.staff.suspendedBadge
              : t.staff.pendingBadge}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-ledger-secondary">
            {staffStatus === "SUSPENDED"
              ? t.staff.suspendedNotice
              : t.staff.pendingNotice}
          </p>
        </section>
      ) : null}

      {staffStatus === "APPROVED" && activeTab === "queue" ? (
        <div className="space-y-3.5">
          {/* Toggle Controls */}
          <div className="space-y-2 rounded-3xl border border-ledger-border bg-ledger-surface p-3 shadow-ledger">
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-ledger-recessed p-1">
              <button
                type="button"
                onClick={() => setMyZonesOnly(true)}
                className={`min-h-[38px] rounded-xl px-2 text-xs font-bold transition ${
                  myZonesOnly
                    ? "bg-ledger-forest text-ledger-forestInk shadow-sm"
                    : "text-ledger-secondary"
                }`}
              >
                {lang === "bn" ? "আমার নির্ধারিত জোন" : "My Assigned Zones"} (
                {assignedZoneCount})
              </button>
              <button
                type="button"
                onClick={() => setMyZonesOnly(false)}
                className={`min-h-[38px] rounded-xl px-2 text-xs font-bold transition ${
                  !myZonesOnly
                    ? "bg-ledger-forest text-ledger-forestInk shadow-sm"
                    : "text-ledger-secondary"
                }`}
              >
                {lang === "bn" ? "সকল জোন" : "All Campus"}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ledger-muted"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.staff.searchPlaceholder}
                  className="h-9 w-full rounded-xl border border-ledger-border bg-ledger-canvas pl-8 pr-3 text-xs text-ledger-ink focus:border-ledger-forest focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setUrgentOnly((v) => !v)}
                aria-pressed={urgentOnly}
                className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border px-3 text-xs font-bold transition ${
                  urgentOnly
                    ? "border-ledger-crimson bg-ledger-crimson text-white"
                    : "border-ledger-border bg-ledger-canvas text-ledger-secondary"
                }`}
              >
                <AlertTriangle size={13} />
                {lang === "bn" ? "শুধু জরুরি" : "Urgent Only"}
              </button>
            </div>

            {!myZonesOnly && zones.length > 0 ? (
              <div className="flex gap-1.5 overflow-x-auto pt-0.5 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setZoneFilter("ALL")}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    zoneFilter === "ALL"
                      ? "bg-ledger-ink text-ledger-canvas"
                      : "bg-ledger-recessed text-ledger-secondary"
                  }`}
                >
                  {t.staff.allZones}
                </button>
                {zones.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setZoneFilter(z.id)}
                    className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${
                      zoneFilter === z.id
                        ? "bg-ledger-ink text-ledger-canvas"
                        : "bg-ledger-recessed text-ledger-secondary"
                    }`}
                  >
                    {z.code}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Queue List */}
          {loading ? (
            <div className="space-y-3">
              <SkeletonBlock className="h-44 w-full rounded-3xl" />
              <SkeletonBlock className="h-44 w-full rounded-3xl" />
            </div>
          ) : queueReports.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-ledger-border bg-ledger-surface px-4 py-10 text-center">
              <CheckCircle2
                size={24}
                className="mx-auto mb-2 text-ledger-forest"
                aria-hidden="true"
              />
              <p className="text-sm font-bold text-ledger-ink">
                {t.staff.noQueueTitle}
              </p>
              <p className="mt-1 text-xs text-ledger-secondary">
                {lang === "bn"
                  ? "এই জোনে কোনো অপেক্ষমাণ কাজ নেই অথবা সকল জোন দেখুন।"
                  : "All caught up in your zones, or switch to All Campus."}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {queueReports.map((item) => {
                const catMeta = getCategoryMeta(item.category, lang);
                return (
                  <article
                    key={item.id}
                    className="space-y-3 rounded-3xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <UrgencyBadge urgency={item.urgency} />
                        <StatusBadge status={item.status} />
                      </div>
                      <span className="text-[11px] text-ledger-muted">
                        {formatRelativeTime(item.createdAt, lang)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-xl bg-ledger-forest/12 px-2.5 py-1 font-bold text-ledger-accentInk">
                          <Building2 size={13} />
                          <span className="font-mono">{item.zone.code}</span> ·{" "}
                          {lang === "bn"
                            ? item.zone.nameBn
                            : item.zone.nameEn}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-xl bg-ledger-recessed px-2.5 py-1 font-semibold text-ledger-ink">
                          <MapPin size={13} />
                          {item.floor}
                        </span>
                      </div>
                      <p className="pt-1 text-base font-bold leading-snug text-ledger-ink">
                        {item.title}
                      </p>
                      <p className="text-xs font-semibold text-ledger-secondary">
                        {item.spotDetail} · {catMeta.label}
                      </p>
                    </div>

                    {item.beforePhotos.length > 0 ? (
                      <div className="grid grid-cols-3 gap-2">
                        {item.beforePhotos.slice(0, 3).map((src, idx) => (
                          <button
                            key={`${item.id}-q-${idx}`}
                            type="button"
                            onClick={() =>
                              setLightboxData({
                                images: item.beforePhotos,
                                index: idx,
                                title: item.title,
                              })
                            }
                            className="aspect-[16/10] overflow-hidden rounded-2xl border border-ledger-border bg-ledger-recessed"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={src}
                              alt={`${item.title} ${idx + 1}`}
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {item.status === "REOPENED" && item.reopenReason ? (
                      <p className="rounded-2xl bg-ledger-crimson/10 px-3 py-2 text-xs font-semibold text-ledger-crimson">
                        {lang === "bn" ? "পুনরায় খোলা হয়েছে:" : "Reopened:"}{" "}
                        {item.reopenReason}
                      </p>
                    ) : null}

                    <Button
                      disabled={acceptBusyId === item.id}
                      onClick={() => void handleAcceptTask(item.id)}
                      className="min-h-[48px] w-full text-sm"
                    >
                      {acceptBusyId === item.id ? (
                        <LoaderCircle size={16} className="animate-spin" />
                      ) : (
                        <CheckCircle2 size={16} />
                      )}
                      {lang === "bn"
                        ? "কাজ গ্রহণ ও পরিষ্কার শুরু করুন"
                        : "Accept & Start Cleanup"}
                    </Button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {staffStatus === "APPROVED" && activeTab === "tasks" ? (
        <div className="space-y-3">
          <h1 className="text-base font-bold text-ledger-ink">
            {t.nav.myTasks} ({myTasks.length})
          </h1>

          {myTasks.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-ledger-border bg-ledger-surface px-4 py-10 text-center">
              <p className="text-sm font-bold text-ledger-ink">
                {t.staff.noMyTasksTitle}
              </p>
              <Button
                size="small"
                variant="secondary"
                className="mt-3"
                onClick={() => setActiveTab("queue")}
              >
                {t.nav.queue}
              </Button>
            </div>
          ) : (
            myTasks.map((task) => {
              const catMeta = getCategoryMeta(task.category, lang);
              return (
                <article
                  key={task.id}
                  className="space-y-3 rounded-3xl border border-ledger-forest/30 bg-ledger-surface p-4 shadow-ledger"
                >
                  <div className="flex items-center justify-between gap-2">
                    <UrgencyBadge urgency={task.urgency} />
                    <span className="rounded-full bg-ledger-forest/12 px-2.5 py-0.5 font-mono text-[11px] font-bold text-ledger-accentInk">
                      {task.zone.code} · {task.floor}
                    </span>
                  </div>

                  <div>
                    <p className="text-base font-bold text-ledger-ink">
                      {task.title}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-ledger-secondary">
                      {task.spotDetail} · {catMeta.label}
                    </p>
                    <p className="mt-1 text-xs text-ledger-secondary">
                      {task.description}
                    </p>
                  </div>

                  {task.beforePhotos.length > 0 ? (
                    <div className="grid grid-cols-3 gap-2">
                      {task.beforePhotos.map((src, idx) => (
                        <button
                          key={`${task.id}-t-${idx}`}
                          type="button"
                          onClick={() =>
                            setLightboxData({
                              images: task.beforePhotos,
                              index: idx,
                              title: task.title,
                            })
                          }
                          className="aspect-[16/10] overflow-hidden rounded-2xl border border-ledger-border"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={src}
                            alt={task.title}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex gap-2">
                    {task.reporter?.phone ? (
                      <a
                        href={`tel:${task.reporter.phone}`}
                        className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-ledger-border bg-ledger-recessed px-3.5 text-xs font-bold text-ledger-ink"
                      >
                        <Phone size={14} />
                        {t.staff.callReporter}
                      </a>
                    ) : null}

                    <Button
                      className="min-h-[46px] flex-1"
                      onClick={() => {
                        setCompletingTask(task);
                        setAfterPhotos([]);
                        setCompletionNote("");
                      }}
                    >
                      <Camera size={15} />
                      {lang === "bn"
                        ? "পরিষ্কার সম্পন্ন (ছবি দিন)"
                        : "Mark Cleaned & Proof"}
                    </Button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      ) : null}

      {staffStatus === "APPROVED" && activeTab === "cleaned" ? (
        <div className="space-y-3.5">
          {/* Stats Summary */}
          <section className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-ledger-border bg-ledger-surface p-3.5 shadow-ledger">
              <p className="text-[11px] font-semibold text-ledger-muted">
                {lang === "bn" ? "আজ পরিষ্কার হয়েছে" : "Cleaned Today"}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-ledger-forest">
                {formatNumber(stats.cleanedToday, lang)}
              </p>
            </div>
            <div className="rounded-2xl border border-ledger-border bg-ledger-surface p-3.5 shadow-ledger">
              <p className="text-[11px] font-semibold text-ledger-muted">
                {lang === "bn" ? "এই সপ্তাহে" : "This Week"}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-ledger-ink">
                {formatNumber(stats.cleanedThisWeek, lang)}
              </p>
            </div>
            <div className="rounded-2xl border border-ledger-border bg-ledger-surface p-3.5 shadow-ledger">
              <p className="text-[11px] font-semibold text-ledger-muted">
                {lang === "bn" ? "মোট পরিচ্ছন্নতা" : "Total Cleaned"}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-ledger-ink">
                {formatNumber(stats.totalCleaned, lang)}
              </p>
            </div>
            <div className="rounded-2xl border border-ledger-border bg-ledger-surface p-3.5 shadow-ledger">
              <p className="text-[11px] font-semibold text-ledger-muted">
                {t.staff.ratingLabel}
              </p>
              <p className="mt-1 flex items-center gap-1 font-mono text-xl font-bold text-ledger-amber">
                <Star size={16} className="fill-current" />
                {stats.ratingCount > 0 ? stats.ratingAvg.toFixed(1) : "—"}
                <span className="text-xs font-normal text-ledger-muted">
                  ({stats.ratingCount})
                </span>
              </p>
            </div>
          </section>

          <h2 className="text-sm font-bold text-ledger-ink">
            {lang === "bn" ? "সম্পন্ন কাজের ইতিহাস" : "Completed Cleanup History"}
          </h2>

          {completedTasks.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-ledger-border bg-ledger-surface px-4 py-8 text-center text-xs text-ledger-secondary">
              {lang === "bn"
                ? "এখনো কোনো পরিচ্ছন্নতা সম্পন্ন হয়নি।"
                : "No completed cleanups yet."}
            </p>
          ) : (
            <div className="space-y-2.5">
              {completedTasks.map((item) => (
                <article
                  key={item.id}
                  className="rounded-3xl border border-ledger-border bg-ledger-surface p-3.5 shadow-ledger"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ledger-ink">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-ledger-secondary">
                        <span className="font-mono font-bold text-ledger-accentInk">
                          {item.zone.code}
                        </span>{" "}
                        · {item.floor} · {item.spotDetail}
                      </p>
                    </div>
                    {item.ratings[0] ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-ledger-amber/15 px-2 py-0.5 font-mono text-xs font-bold text-ledger-amber">
                        <Star size={11} className="fill-current" />
                        {item.ratings[0].score}
                      </span>
                    ) : null}
                  </div>
                  {item.completionNote ? (
                    <p className="mt-1.5 text-xs text-ledger-secondary">
                      {item.completionNote}
                    </p>
                  ) : null}
                  {item.afterPhotos.length > 0 ? (
                    <div className="mt-2.5 flex gap-2">
                      {item.afterPhotos.slice(0, 3).map((src, idx) => (
                        <button
                          key={`${item.id}-after-${idx}`}
                          type="button"
                          onClick={() =>
                            setLightboxData({
                              images: item.afterPhotos,
                              index: idx,
                              title: item.title,
                            })
                          }
                          className="h-14 w-14 overflow-hidden rounded-xl border border-ledger-forest/40"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={src}
                            alt="After proof"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {activeTab === "profile" ? (
        <ProfileTab onRefresh={() => void loadStaffData(false)} />
      ) : null}

      {/* Complete Task Sheet */}
      <BottomSheet
        open={Boolean(completingTask)}
        onClose={() => {
          if (!completeBusy) {
            setCompletingTask(null);
            clearAfterPhotos();
          }
        }}
        title={t.staff.completeSheetTitle}
        subtitle={
          completingTask
            ? `${completingTask.zone.code} · ${completingTask.floor}`
            : undefined
        }
      >
        <div className="space-y-4">
          <div>
            <p className="text-xs font-bold text-ledger-ink">
              {lang === "bn"
                ? "পরিষ্কারের পরের ছবি (কমপক্ষে ১টি আবশ্যক)"
                : "After-Cleanup Proof Photo (min 1 required)"}
            </p>
            <input
              ref={afterFileRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleAfterFileInput}
              className="hidden"
            />
            <input
              ref={afterCameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleAfterFileInput}
              className="hidden"
            />

            <div className="mt-2 grid grid-cols-3 gap-2">
              {afterPhotos.map((slot) => (
                <div
                  key={slot.id}
                  className="relative aspect-square overflow-hidden rounded-2xl border border-ledger-border bg-ledger-recessed"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={slot.previewUrl}
                    alt="After cleanup preview"
                    className="h-full w-full object-cover"
                  />
                  {slot.uploading ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
                      <LoaderCircle size={18} className="animate-spin" />
                    </div>
                  ) : (
                    <span className="absolute bottom-1 left-1 flex h-5 w-5 items-center justify-center rounded-full bg-ledger-forest text-white">
                      <Check size={11} />
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      revokeAfterPreviewUrl(slot.previewUrl);
                      setAfterPhotos((prev) =>
                        prev.filter((p) => p.id !== slot.id),
                      );
                    }}
                    className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}

              {afterPhotos.length < 3 ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleNativeAfterPicker("CAMERA")}
                    className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-ledger-forest/45 bg-ledger-forest/8 text-ledger-accentInk"
                  >
                    <Camera size={20} />
                    <span className="text-[11px] font-bold">
                      {lang === "bn" ? "ছবি তুলুন" : "Camera"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleNativeAfterPicker("PHOTOS")}
                    className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-ledger-border bg-ledger-recessed/60 text-ledger-secondary"
                  >
                    <ImagePlus size={20} />
                    <span className="text-[11px] font-bold">
                      {lang === "bn" ? "গ্যালারি" : "Gallery"}
                    </span>
                  </button>
                </>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-ledger-ink">
              {t.staff.completionNoteLabel}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {quickCompletionNotes.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCompletionNote(preset)}
                  className="rounded-lg border border-ledger-border bg-ledger-recessed px-2.5 py-1 text-[11px] font-semibold text-ledger-secondary hover:text-ledger-ink"
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={completionNote}
              onChange={(e) => setCompletionNote(e.target.value)}
              maxLength={300}
              placeholder={
                lang === "bn"
                  ? "ঐচ্ছিক মন্তব্য লিখুন..."
                  : "Optional completion note..."
              }
              className="w-full rounded-xl border border-ledger-border bg-ledger-canvas p-2.5 text-xs text-ledger-ink focus:border-ledger-forest focus:outline-none"
            />
          </div>

          <Button
            disabled={completeBusy}
            onClick={() => void handleCompleteSubmit()}
            className="min-h-[48px] w-full"
          >
            {completeBusy ? (
              <LoaderCircle size={16} className="animate-spin" />
            ) : (
              <CheckCircle2 size={16} />
            )}
            {t.staff.confirmCompletion}
          </Button>
        </div>
      </BottomSheet>

      <ImageLightbox
        images={lightboxData?.images ?? []}
        initialIndex={lightboxData ? lightboxData.index : null}
        altPrefix={lightboxData?.title ?? "Task photo"}
        onClose={() => setLightboxData(null)}
      />
    </MobileAppShell>
  );
}
