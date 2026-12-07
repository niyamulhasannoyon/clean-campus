"use client";

import {
  Camera,
  Check,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Mic,
  RotateCcw,
  ScanLine,
  Square,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import {
  CAMPUS_FLOOR_PRESETS,
  ISSUE_CATEGORIES,
  URGENCY_LEVELS,
} from "@/lib/constants";
import { getCategoryMeta } from "@/lib/i18n";
import {
  captureCompressedPhotoFiles,
  compressImageFileToBlob,
  isNativePlatform,
  triggerHaptic,
} from "@/lib/native";
import type {
  CampusZoneItem,
  CleaningReportItem,
  IssueCategory,
  UrgencyLevel,
  ZoneType,
} from "@/types/campus";

type ReportInputMode = "photo" | "voice" | "manual";

interface PhotoSlot {
  id: string;
  previewUrl: string;
  uploadedUrl: string | null;
  uploading: boolean;
  progress: number;
}

interface AiNoticeState {
  kind: "success" | "warning" | "error";
  text: string;
}

interface CreateCleaningReportFormProps {
  initialZones?: CampusZoneItem[];
  onCreated?: (report: CleaningReportItem) => void;
}

const ZONE_GROUP_ORDER: ZoneType[] = [
  "HALL",
  "ACADEMIC",
  "ADMINISTRATION",
  "COMMON",
];

const ZONE_GROUP_LABELS: Record<ZoneType, { en: string; bn: string }> = {
  HALL: { en: "Student Halls", bn: "আবাসিক হল" },
  ACADEMIC: { en: "Academic Buildings", bn: "একাডেমিক ভবন" },
  ADMINISTRATION: { en: "Administration", bn: "প্রশাসনিক ভবন" },
  COMMON: { en: "Common Campus", bn: "কমন এলাকা" },
};

export function CreateCleaningReportForm({
  initialZones,
  onCreated,
}: CreateCleaningReportFormProps) {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const router = useRouter();
  const pf = t.member.reportFlow;

  const [mode, setMode] = useState<ReportInputMode>("photo");
  const [zones, setZones] = useState<CampusZoneItem[]>(initialZones ?? []);
  const [zonesLoading, setZonesLoading] = useState(!initialZones?.length);
  const [zonesError, setZonesError] = useState("");

  const [zoneId, setZoneId] = useState(initialZones?.[0]?.id ?? "");
  const [floor, setFloor] = useState<string>("Ground Floor");
  const [spotDetail, setSpotDetail] = useState("");
  const [category, setCategory] = useState<IssueCategory>("GENERAL_WASTE");
  const [urgency, setUrgency] = useState<UrgencyLevel>("NORMAL");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<PhotoSlot[]>([]);

  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<AiNoticeState | null>(null);

  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [transcribingVoice, setTranscribingVoice] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [voiceNotice, setVoiceNotice] = useState<AiNoticeState | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previewUrlsRef = useRef<Set<string>>(new Set());

  const revokePreviewUrl = useCallback((url: string) => {
    previewUrlsRef.current.delete(url);
    if (url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  }, []);

  const loadZones = useCallback(async () => {
    setZonesLoading(true);
    setZonesError("");
    try {
      const { response, result } = await apiFetch<{
        zones: CampusZoneItem[];
      }>("/api/zones");
      if (response.ok && result.success && result.data) {
        const active = result.data.zones.filter((z) => z.isActive);
        setZones(active);
        if (active[0]) {
          setZoneId((curr) => curr || active[0].id);
        }
      } else {
        setZonesError(
          result.error?.message ??
            (lang === "bn"
              ? "ক্যাম্পাস ভবন/জোন লোড করা যায়নি।"
              : "Unable to load campus buildings/zones."),
        );
      }
    } catch {
      setZonesError(
        lang === "bn"
          ? "ক্যাম্পাস ভবন/জোন লোড করার সময় সংযোগ ত্রুটি হয়েছে।"
          : "Connection error while loading campus buildings/zones.",
      );
    } finally {
      setZonesLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    if (initialZones?.length) {
      setZones(initialZones);
      setZonesLoading(false);
      setZonesError("");
      setZoneId((curr) => curr || initialZones[0].id);
      return;
    }
    void loadZones();
  }, [initialZones, loadZones]);

  useEffect(() => {
    const previewUrls = previewUrlsRef.current;
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
      previewUrls.forEach((url) => {
        if (url.startsWith("blob:")) URL.revokeObjectURL(url);
      });
      previewUrls.clear();
    };
  }, []);

  const analyzePhotoSource = useCallback(
    async (source: File | string) => {
      setAnalyzingPhoto(true);
      setPhotoNotice(null);
      try {
        let response: Response;
        let result: {
          success: boolean;
          data?: {
            isCampusIssue: boolean;
            rejectionReason: string | null;
            category: IssueCategory;
            urgency: UrgencyLevel;
            title: string;
            description: string;
            confidence: "HIGH" | "MEDIUM" | "LOW";
          };
          error?: { message: string };
        };

        if (typeof source === "string") {
          const res = await apiFetch<{
            isCampusIssue: boolean;
            rejectionReason: string | null;
            category: IssueCategory;
            urgency: UrgencyLevel;
            title: string;
            description: string;
            confidence: "HIGH" | "MEDIUM" | "LOW";
          }>("/api/ai/analyze-issue", {
            method: "POST",
            body: JSON.stringify({ imageUrl: source, lang }),
          });
          response = res.response;
          result = res.result;
        } else {
          const fd = new FormData();
          fd.append("file", source);
          fd.append("lang", lang);
          const res = await apiFetch<{
            isCampusIssue: boolean;
            rejectionReason: string | null;
            category: IssueCategory;
            urgency: UrgencyLevel;
            title: string;
            description: string;
            confidence: "HIGH" | "MEDIUM" | "LOW";
          }>("/api/ai/analyze-issue", {
            method: "POST",
            body: fd,
          });
          response = res.response;
          result = res.result;
        }

        if (!response.ok || !result.success || !result.data) {
          setPhotoNotice({
            kind: "warning",
            text:
              result.error?.message ??
              (lang === "bn"
                ? "AI বিশ্লেষণ করা যায়নি — অনুগ্রহ করে নিজে তথ্য লিখুন।"
                : "AI photo scan unavailable right now — fill details below."),
          });
          return;
        }

        const ai = result.data;
        if (!ai.isCampusIssue) {
          setPhotoNotice({
            kind: "warning",
            text:
              ai.rejectionReason ||
              (lang === "bn"
                ? "ছবিতে ক্যাম্পাসের পরিচ্ছন্নতা সমস্যা স্পষ্ট নয়। চাইলে নিজে তথ্য লিখতে পারেন।"
                : "Photo does not clearly show a campus waste or hygiene issue. You can still fill details manually."),
          });
          return;
        }

        setCategory(ai.category);
        setUrgency(ai.urgency);
        if (ai.title.trim()) setTitle(ai.title.trim());
        if (ai.description.trim()) setDescription(ai.description.trim());
        void triggerHaptic("success");
        setPhotoNotice({
          kind: "success",
          text:
            lang === "bn"
              ? "AI ছবি দেখে সমস্যার তথ্য পূরণ করেছে — প্রয়োজনে পরিবর্তন করুন।"
              : "AI auto-filled issue details from your photo — review below.",
        });
      } catch {
        setPhotoNotice({
          kind: "error",
          text:
            lang === "bn"
              ? "ছবি বিশ্লেষণে সংযোগ ত্রুটি হয়েছে।"
              : "Network error while scanning photo.",
        });
      } finally {
        setAnalyzingPhoto(false);
      }
    },
    [lang],
  );

  const handleUploadFiles = async (files: File[]) => {
    const remaining = 3 - photos.length;
    if (remaining <= 0) {
      showToast({
        title:
          lang === "bn"
            ? "সর্বোচ্চ ৩টি ছবি যোগ করা যাবে"
            : "Maximum 3 before-photos allowed",
        tone: "ochre",
      });
      return;
    }

    const picked = files.slice(0, remaining);
    for (let idx = 0; idx < picked.length; idx++) {
      const file = picked[idx];
      const slotId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const localPreview = URL.createObjectURL(file);
      previewUrlsRef.current.add(localPreview);

      setPhotos((prev) => [
        ...prev,
        {
          id: slotId,
          previewUrl: localPreview,
          uploadedUrl: null,
          uploading: true,
          progress: 25,
        },
      ]);

      try {
        const compressed = await compressImageFileToBlob(file);

        const fd = new FormData();
        fd.append("file", compressed.file);
        fd.append("thumb", compressed.thumb);
        fd.append("purpose", "report");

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
        setPhotos((prev) =>
          prev.map((slot) =>
            slot.id === slotId
              ? { ...slot, uploadedUrl, uploading: false, progress: 100 }
              : slot,
          ),
        );

        if (idx === 0 && mode === "photo" && !title.trim()) {
          void analyzePhotoSource(compressed.file);
        }
      } catch (err) {
        revokePreviewUrl(localPreview);
        setPhotos((prev) => prev.filter((slot) => slot.id !== slotId));
        showToast({
          title:
            err instanceof Error ? err.message : "Failed to upload photo.",
          tone: "danger",
        });
      }
    }
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length > 0) {
      void handleUploadFiles(files);
    }
  };

  const handleNativeCameraOrGallery = async (source: "CAMERA" | "PHOTOS") => {
    if (!isNativePlatform()) {
      if (source === "CAMERA") cameraInputRef.current?.click();
      else fileInputRef.current?.click();
      return;
    }
    try {
      const captured = await captureCompressedPhotoFiles(
        source === "CAMERA" ? "camera" : "gallery",
      );
      if (captured?.file) {
        await handleUploadFiles([captured.file]);
      }
    } catch {
      if (source === "CAMERA") cameraInputRef.current?.click();
      else fileInputRef.current?.click();
    }
  };

  const startVoiceRecording = async () => {
    if (recording || transcribingVoice) return;
    setVoiceNotice(null);
    setVoiceTranscript("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        void submitVoiceAudio(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 45) {
            stopVoiceRecording();
            return 45;
          }
          return s + 1;
        });
      }, 1000);
      void triggerHaptic("medium");
    } catch {
      setVoiceNotice({
        kind: "error",
        text:
          lang === "bn"
            ? "মাইক্রোফোন অনুমতি পাওয়া যায়নি। ম্যানুয়ালি ফর্ম পূরণ করুন।"
            : "Microphone permission denied. Please fill details manually.",
      });
    }
  };

  const stopVoiceRecording = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const submitVoiceAudio = async (blob: Blob) => {
    setTranscribingVoice(true);
    setVoiceNotice(null);
    try {
      const file = new File([blob], "voice-report.webm", {
        type: blob.type || "audio/webm",
      });
      const fd = new FormData();
      fd.append("audio", file);
      fd.append("lang", lang);

      const { response: res, result: json } = await apiFetch<{
        transcript: string;
        isRelevant: boolean;
        rejectionReason: string | null;
        category: IssueCategory;
        urgency: UrgencyLevel;
        title: string;
        description: string;
        zoneIdHint: string | null;
        floorHint: string | null;
        spotDetailHint: string | null;
      }>("/api/ai/voice-to-report", {
        method: "POST",
        body: fd,
      });

      if (!res.ok || !json.success || !json.data) {
        setVoiceNotice({
          kind: "error",
          text:
            json.error?.message ??
            (lang === "bn"
              ? "ভয়েস প্রক্রিয়াকরণ সম্ভব হয়নি।"
              : "Unable to process voice note."),
        });
        return;
      }

      const d = json.data;
      setVoiceTranscript(d.transcript);
      if (!d.isRelevant) {
        setVoiceNotice({
          kind: "warning",
          text:
            d.rejectionReason ||
            (lang === "bn"
              ? "অডিওতে পরিষ্কার পরিচ্ছন্নতার সমস্যা শনাক্ত হয়নি।"
              : "Audio did not describe a campus cleanliness issue."),
        });
        return;
      }

      if (d.zoneIdHint && zones.some((z) => z.id === d.zoneIdHint)) {
        setZoneId(d.zoneIdHint);
      }
      if (d.floorHint) setFloor(d.floorHint);
      if (d.spotDetailHint) setSpotDetail(d.spotDetailHint);
      setCategory(d.category);
      setUrgency(d.urgency);
      if (d.title) setTitle(d.title);
      if (d.description) setDescription(d.description);

      void triggerHaptic("success");
      setVoiceNotice({
        kind: "success",
        text:
          lang === "bn"
            ? "ভয়েস থেকে ভবন ও সমস্যার তথ্য পূরণ হয়েছে — নিচে যাচাই করুন।"
            : "AI auto-filled location & details from your voice note.",
      });
    } catch {
      setVoiceNotice({
        kind: "error",
        text:
          lang === "bn"
            ? "ভয়েস সার্ভারে সংযোগ ত্রুটি হয়েছে।"
            : "Connection error while transcribing voice note.",
      });
    } finally {
      setTranscribingVoice(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError("");

    const readyPhotos = photos
      .map((p) => p.uploadedUrl)
      .filter((u): u is string => Boolean(u));

    if (photos.some((p) => p.uploading)) {
      setFormError(
        lang === "bn"
          ? "ছবি আপলোড সম্পন্ন হওয়া পর্যন্ত অপেক্ষা করুন।"
          : "Wait for photo uploads to finish.",
      );
      return;
    }
    if (!zoneId) {
      setFormError(
        lang === "bn"
          ? "অনুগ্রহ করে ক্যাম্পাস ভবন বা জোন নির্বাচন করুন।"
          : "Please select a campus building/zone.",
      );
      return;
    }
    if (!floor.trim() || !spotDetail.trim()) {
      setFormError(
        lang === "bn"
          ? "তলা ও নির্দিষ্ট স্থানের বিবরণ দিন।"
          : "Enter the floor and exact spot detail.",
      );
      return;
    }
    if (title.trim().length < 4 || description.trim().length < 6) {
      setFormError(
        lang === "bn"
          ? "শিরোনাম ও সংক্ষিপ্ত বিবরণ সঠিকভাবে লিখুন।"
          : "Please enter a clear title and brief description.",
      );
      return;
    }
    if (readyPhotos.length === 0) {
      setFormError(
        lang === "bn"
          ? "কমপক্ষে ১টি পূর্বের ছবি (Before Photo) আপলোড করুন।"
          : "Upload at least 1 before-cleanup photo.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const { response, result } = await apiFetch<{
        report: CleaningReportItem;
      }>("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          zoneId,
          floor: floor.trim(),
          spotDetail: spotDetail.trim(),
          category,
          urgency,
          title: title.trim(),
          description: description.trim(),
          beforePhotos: readyPhotos,
        }),
      });

      if (!response.ok || !result.success || !result.data?.report) {
        setFormError(result.error?.message ?? "Unable to submit report.");
        void triggerHaptic("error");
        return;
      }

      void triggerHaptic("success");
      showToast({
        title:
          lang === "bn"
            ? "রিপোর্ট সফলভাবে জমা হয়েছে!"
            : "Cleaning report submitted!",
        description:
          lang === "bn"
            ? "ক্যাম্পাস পরিচ্ছন্নতা দলকে জানানো হয়েছে।"
            : "Campus cleaning staff in this zone have been notified.",
        tone: "success",
      });

      if (onCreated) {
        onCreated(result.data.report);
      } else {
        router.push(`/dashboard/member/reports/${result.data.report.id}`);
      }
    } catch {
      setFormError("Connection error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const firstUploadedUrl = photos.find((p) => p.uploadedUrl)?.uploadedUrl;

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pb-6">
      {/* Mode Switcher: Photo AI | Voice | Manual */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-ledger-border bg-ledger-recessed p-1">
        {(
          [
            { id: "photo", label: pf.tabPhoto, icon: ScanLine },
            { id: "voice", label: pf.tabVoice, icon: Mic },
            { id: "manual", label: pf.tabManual, icon: MapPin },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition ${
                active
                  ? "bg-ledger-surface text-ledger-forest shadow-sm"
                  : "text-ledger-secondary hover:text-ledger-ink"
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Photo AI & Before Photo Picker */}
      <section className="rounded-3xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-ledger-ink">
              {pf.photoTitle}
            </h2>
            <p className="text-[11px] text-ledger-muted">
              {pf.photoSubtitle}
            </p>
          </div>
          {firstUploadedUrl && (
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={analyzingPhoto}
              onClick={() => void analyzePhotoSource(firstUploadedUrl)}
            >
              {analyzingPhoto ? (
                <LoaderCircle size={13} className="animate-spin" />
              ) : (
                <ScanLine size={13} aria-hidden="true" />
              )}
              {pf.reanalyzePhoto}
            </Button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFileInput}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileInput}
          className="hidden"
        />

        <div className="mt-3 grid grid-cols-3 gap-2">
          {photos.map((slot) => (
            <div
              key={slot.id}
              className="relative aspect-square overflow-hidden rounded-2xl border border-ledger-border bg-ledger-recessed"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={slot.previewUrl}
                alt="Waste issue preview"
                className="h-full w-full object-cover"
              />
              {slot.uploading ? (
                <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
                  <LoaderCircle size={20} className="animate-spin" />
                </div>
              ) : (
                <span className="absolute bottom-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-ledger-forest text-white shadow">
                  <Check size={11} />
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  revokePreviewUrl(slot.previewUrl);
                  setPhotos((prev) => prev.filter((p) => p.id !== slot.id));
                }}
                aria-label="Remove photo"
                className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white"
              >
                <X size={12} />
              </button>
            </div>
          ))}

          {photos.length < 3 ? (
            <>
              <button
                type="button"
                onClick={() => void handleNativeCameraOrGallery("CAMERA")}
                className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-ledger-forest/40 bg-ledger-forest/5 p-2 text-center text-ledger-accentInk transition hover:bg-ledger-forest/10 active:scale-95"
              >
                <Camera size={20} />
                <span className="text-[11px] font-bold">
                  {lang === "bn" ? "ক্যামেরা" : "Camera"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleNativeCameraOrGallery("PHOTOS")}
                className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-ledger-border bg-ledger-recessed/60 p-2 text-center text-ledger-secondary transition hover:border-ledger-forest/40 hover:text-ledger-ink active:scale-95"
              >
                <ImagePlus size={20} />
                <span className="text-[11px] font-bold">
                  {lang === "bn" ? "গ্যালারি" : "Gallery"}
                </span>
              </button>
            </>
          ) : null}
        </div>

        {analyzingPhoto ? (
          <p className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-ledger-forest/10 px-3 py-2 text-xs font-semibold text-ledger-accentInk">
            <LoaderCircle size={14} className="animate-spin" />
            {pf.analyzingPhoto}
          </p>
        ) : null}

        {photoNotice ? (
          <p
            className={`mt-2.5 rounded-xl px-3 py-2 text-xs font-semibold ${
              photoNotice.kind === "success"
                ? "bg-ledger-forest/10 text-ledger-accentInk"
                : photoNotice.kind === "warning"
                  ? "bg-ledger-amber/15 text-ledger-amber"
                  : "bg-ledger-crimson/10 text-ledger-crimson"
            }`}
          >
            {photoNotice.text}
          </p>
        ) : null}
      </section>

      {/* Voice AI Section */}
      {mode === "voice" ? (
        <section className="rounded-3xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-ledger-ink">
                {pf.tabVoice}
              </h2>
              <p className="text-[11px] text-ledger-muted">
                {lang === "bn"
                  ? "ভবন, তলা ও ময়লার ধরন বাংলায় বা ইংরেজিতে বলুন (যেমন: 'AC-2 এর ৩য় তলায় ডাস্টবিন ভরে গেছে')"
                  : "Say building, floor & issue (e.g., 'Overflowing bin near AC-2 3rd floor')"}
              </p>
            </div>
            {recording ? (
              <Button
                type="button"
                variant="danger"
                onClick={stopVoiceRecording}
              >
                <Square size={14} />
                {lang === "bn" ? "থামুন" : "Stop"} ({recordSeconds}s)
              </Button>
            ) : (
              <Button
                type="button"
                disabled={transcribingVoice}
                onClick={() => void startVoiceRecording()}
              >
                {transcribingVoice ? (
                  <LoaderCircle size={14} className="animate-spin" />
                ) : (
                  <Mic size={14} />
                )}
                {transcribingVoice
                  ? pf.processingVoice
                  : lang === "bn"
                    ? "রেকর্ড শুরু করুন"
                    : "Start Recording"}
              </Button>
            )}
          </div>

          {voiceTranscript ? (
            <p className="mt-3 rounded-2xl border border-ledger-border bg-ledger-recessed/70 px-3 py-2 text-xs text-ledger-ink">
              “{voiceTranscript}”
            </p>
          ) : null}

          {voiceNotice ? (
            <p
              className={`mt-2.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                voiceNotice.kind === "success"
                  ? "bg-ledger-forest/10 text-ledger-accentInk"
                  : voiceNotice.kind === "warning"
                    ? "bg-ledger-amber/15 text-ledger-amber"
                    : "bg-ledger-crimson/10 text-ledger-crimson"
              }`}
            >
              {voiceNotice.text}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* Campus Zone Picker */}
      <section className="space-y-3 rounded-3xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger">
        <div className="flex items-center justify-between">
          <label className="text-sm font-bold text-ledger-ink">
            {lang === "bn" ? "ক্যাম্পাস ভবন / জোন *" : "Campus Building / Zone *"}
          </label>
          {zonesLoading ? (
            <LoaderCircle size={14} className="animate-spin text-ledger-muted" />
          ) : null}
        </div>

        {zonesError ? (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-ledger-crimson/30 bg-ledger-crimson/10 px-3 py-2 text-xs text-ledger-crimson">
            <span className="font-semibold">{zonesError}</span>
            <button
              type="button"
              onClick={() => void loadZones()}
              className="shrink-0 rounded-lg border border-ledger-crimson/30 bg-ledger-surface px-2.5 py-1 font-bold text-ledger-crimson transition hover:bg-ledger-crimson/10"
            >
              {lang === "bn" ? "পুনরায় চেষ্টা" : "Retry"}
            </button>
          </div>
        ) : !zonesLoading && zones.length === 0 ? (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-ledger-amber/30 bg-ledger-amber/10 px-3 py-2 text-xs text-ledger-amber">
            <span className="font-semibold">
              {lang === "bn"
                ? "কোনো সক্রিয় ক্যাম্পাস ভবন/জোন পাওয়া যায়নি।"
                : "No active campus buildings or zones found."}
            </span>
            <button
              type="button"
              onClick={() => void loadZones()}
              className="shrink-0 rounded-lg border border-ledger-amber/30 bg-ledger-surface px-2.5 py-1 font-bold text-ledger-amber transition hover:bg-ledger-amber/10"
            >
              {lang === "bn" ? "রিফ্রেশ" : "Refresh"}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
          {ZONE_GROUP_ORDER.map((groupType) => {
            const groupZones = zones.filter((z) => z.type === groupType);
            if (groupZones.length === 0) return null;
            const groupMeta = ZONE_GROUP_LABELS[groupType];
            return (
              <div key={groupType} className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ledger-muted">
                  {lang === "bn" ? groupMeta.bn : groupMeta.en}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {groupZones.map((zone) => {
                    const selected = zone.id === zoneId;
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => setZoneId(zone.id)}
                        className={`rounded-xl border px-2.5 py-1.5 text-left text-xs transition active:scale-95 ${
                          selected
                            ? "border-ledger-forest bg-ledger-forest text-ledger-forestInk shadow-sm"
                            : "border-ledger-border bg-ledger-recessed/50 text-ledger-ink hover:border-ledger-forest/40"
                        }`}
                      >
                        <span className="font-mono text-[11px] font-bold">
                          {zone.code}
                        </span>
                        <span className="ml-1.5 font-medium">
                          {lang === "bn" ? zone.nameBn : zone.nameEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        )}

        {/* Floor Presets */}
        <div className="space-y-1.5 pt-1">
          <label className="text-xs font-bold text-ledger-ink">
            {lang === "bn" ? "তলা (Floor) *" : "Floor *"}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {CAMPUS_FLOOR_PRESETS.map((preset) => {
              const active = floor === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setFloor(preset)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-ledger-ink text-ledger-canvas"
                      : "bg-ledger-recessed text-ledger-secondary hover:text-ledger-ink"
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={floor}
            onChange={(e) => setFloor(e.target.value)}
            maxLength={40}
            placeholder={lang === "bn" ? "অন্য তলা লিখুন" : "Or type floor"}
            className="mt-1 h-10 w-full rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-xs text-ledger-ink focus:border-ledger-forest focus:outline-none"
          />
        </div>

        {/* Exact Spot Detail */}
        <div className="space-y-1">
          <label
            htmlFor="spot-detail"
            className="text-xs font-bold text-ledger-ink"
          >
            {lang === "bn" ? "নির্দিষ্ট স্থান / রুম নম্বর *" : "Room / Exact Spot Detail *"}
          </label>
          <input
            id="spot-detail"
            type="text"
            value={spotDetail}
            onChange={(e) => setSpotDetail(e.target.value)}
            maxLength={120}
            placeholder={
              lang === "bn"
                ? "যেমন: রুম ২০৪-এর সামনে / সিঁড়ির পাশে"
                : "e.g., Near Room 204 corridor"
            }
            required
            className="h-11 w-full rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-sm text-ledger-ink placeholder:text-ledger-muted focus:border-ledger-forest focus:outline-none"
          />
        </div>
      </section>

      {/* Category + Urgency + Title + Description */}
      <section className="space-y-3.5 rounded-3xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger">
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-ledger-ink">
            {lang === "bn" ? "সমস্যার ধরন" : "Issue Category"}
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {ISSUE_CATEGORIES.map((cat) => {
              const meta = getCategoryMeta(cat, lang);
              const selected = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                    selected
                      ? "border-ledger-forest bg-ledger-forest/12 text-ledger-accentInk"
                      : "border-ledger-border bg-ledger-recessed/40 text-ledger-secondary hover:text-ledger-ink"
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-ledger-ink">
            {lang === "bn" ? "জরুরি মাত্রা" : "Urgency Level"}
          </label>
          <div className="grid grid-cols-3 gap-2">
            {URGENCY_LEVELS.map((lvl) => {
              const active = urgency === lvl;
              const label =
                lvl === "URGENT"
                  ? lang === "bn"
                    ? "জরুরি"
                    : "Urgent"
                  : lvl === "LOW"
                    ? lang === "bn"
                      ? "সাধারণ/কম"
                      : "Low"
                    : lang === "bn"
                      ? "স্বাভাবিক"
                      : "Normal";
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setUrgency(lvl)}
                  className={`rounded-xl border py-2 text-xs font-bold transition ${
                    active
                      ? lvl === "URGENT"
                        ? "border-ledger-crimson bg-ledger-crimson text-white"
                        : lvl === "LOW"
                          ? "border-ledger-ink bg-ledger-ink text-ledger-canvas"
                          : "border-ledger-forest bg-ledger-forest text-ledger-forestInk"
                      : "border-ledger-border bg-ledger-recessed/50 text-ledger-secondary"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="report-title"
            className="text-xs font-bold text-ledger-ink"
          >
            {lang === "bn" ? "শিরোনাম *" : "Report Title *"}
          </label>
          <input
            id="report-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
            placeholder={
              lang === "bn"
                ? "যেমন: এসি-২ তলায় ডাস্টবিন উপচে পড়েছে"
                : "e.g., Overflowing bin outside Room 204"
            }
            className="h-11 w-full rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-sm text-ledger-ink placeholder:text-ledger-muted focus:border-ledger-forest focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="report-desc"
            className="text-xs font-bold text-ledger-ink"
          >
            {lang === "bn" ? "সংক্ষিপ্ত বিবরণ *" : "Description *"}
          </label>
          <textarea
            id="report-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={600}
            required
            placeholder={
              lang === "bn"
                ? "কতখানি ময়লা বা কী সমস্যা তা সংক্ষেপে লিখুন..."
                : "Describe what needs to be cleaned and any access note..."
            }
            className="w-full rounded-xl border border-ledger-border bg-ledger-canvas p-3 text-sm text-ledger-ink placeholder:text-ledger-muted focus:border-ledger-forest focus:outline-none"
          />
        </div>
      </section>

      {formError ? (
        <p
          role="alert"
          className="rounded-2xl border border-ledger-crimson/35 bg-ledger-crimson/10 px-3.5 py-2.5 text-xs font-semibold text-ledger-crimson"
        >
          {formError}
        </p>
      ) : null}

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setTitle("");
            setDescription("");
            setSpotDetail("");
            setPhotos([]);
            setPhotoNotice(null);
            setVoiceNotice(null);
            setFormError("");
          }}
        >
          <RotateCcw size={15} />
        </Button>
        <Button type="submit" disabled={submitting} className="flex-1">
          {submitting ? (
            <>
              <LoaderCircle size={16} className="animate-spin" />
              {lang === "bn" ? "জমা হচ্ছে..." : "Submitting report..."}
            </>
          ) : lang === "bn" ? (
            "রিপোর্ট জমা দিন"
          ) : (
            "Submit Cleaning Report"
          )}
        </Button>
      </div>
    </form>
  );
}
