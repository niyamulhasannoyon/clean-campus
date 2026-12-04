"use client";

import {
  AlertTriangle,
  Camera,
  Check,
  ImagePlus,
  LoaderCircle,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Field, SelectField, TextareaField } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { REOPEN_REASONS } from "@/lib/constants";
import {
  getReopenReasonOptions,
  getRoleLabel,
  getShiftLabel,
  getStatusLabel,
  getUrgencyLabel,
} from "@/lib/i18n";
import {
  captureCompressedPhotoFiles,
  isNativePlatform,
  openExternalUrl,
  triggerHaptic,
} from "@/lib/native";
import type { StaffShift, User } from "@/types/auth";
import type { UrgencyLevel } from "@/types/campus";

const STATUS_STYLE_MAP: Record<
  string,
  { dot: string; badge: string }
> = {
  OPEN: {
    dot: "bg-ledger-ink",
    badge: "border-ledger-border bg-ledger-recessed text-ledger-ink",
  },
  IN_PROGRESS: {
    dot: "bg-amber-500",
    badge: "border-ledger-ochre/25 bg-ledger-ochre/10 text-ledger-ochre",
  },
  COMPLETED: {
    dot: "bg-emerald-500",
    badge: "border-ledger-glassBorder bg-ledger-forest/10 text-ledger-accentInk",
  },
  REOPENED: {
    dot: "bg-ledger-crimson",
    badge: "border-ledger-crimson/25 bg-ledger-crimson/10 text-ledger-crimson",
  },
  APPROVED: {
    dot: "bg-emerald-500",
    badge: "border-ledger-glassBorder bg-ledger-forest/10 text-ledger-accentInk",
  },
  RESOLVED: {
    dot: "bg-emerald-500",
    badge: "border-ledger-glassBorder bg-ledger-forest/10 text-ledger-accentInk",
  },
  HANDLED: {
    dot: "bg-emerald-500",
    badge: "border-ledger-glassBorder bg-ledger-forest/10 text-ledger-accentInk",
  },
  PENDING: {
    dot: "bg-amber-500",
    badge: "border-ledger-ochre/25 bg-ledger-ochre/10 text-ledger-ochre",
  },
  SUSPENDED: {
    dot: "bg-ledger-crimson",
    badge: "border-ledger-crimson/25 bg-ledger-crimson/10 text-ledger-crimson",
  },
  CANCELLED: {
    dot: "bg-ledger-crimson",
    badge: "border-ledger-crimson/25 bg-ledger-crimson/10 text-ledger-crimson",
  },
  DISMISSED: {
    dot: "bg-ledger-muted",
    badge: "border-ledger-border bg-ledger-recessed text-ledger-muted",
  },
};

export function StatusBadge({ status }: { status: string }) {
  const { lang } = useLanguage();
  const styles = STATUS_STYLE_MAP[status] ?? {
    dot: "bg-ledger-muted",
    badge: "border-ledger-border bg-ledger-recessed text-ledger-secondary",
  };
  const label = getStatusLabel(status, lang);

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${styles.badge}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${styles.dot}`}
      />
      {label}
    </span>
  );
}

export function UrgencyBadge({ urgency }: { urgency: UrgencyLevel }) {
  const { lang } = useLanguage();
  const label = getUrgencyLabel(urgency, lang);

  if (urgency === "URGENT") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ledger-crimson/35 bg-ledger-crimson/10 px-2.5 py-0.5 text-[11px] font-bold text-ledger-crimson">
        <AlertTriangle size={11} aria-hidden="true" />
        {label}
      </span>
    );
  }

  if (urgency === "LOW") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full border border-ledger-border bg-ledger-recessed px-2.5 py-0.5 text-[11px] font-medium text-ledger-muted">
        {label}
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-ledger-ochre/25 bg-ledger-ochre/10 px-2.5 py-0.5 text-[11px] font-semibold text-ledger-ochre">
      {label}
    </span>
  );
}

export function RatingBottomSheet({
  open,
  postId,
  targetName,
  onClose,
  onSubmitted,
}: {
  open: boolean;
  postId: string | null;
  targetName: string;
  onClose: () => void;
  onSubmitted: () => Promise<void> | void;
}) {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const [score, setScore] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postId) return;
    setBusy(true);
    setError("");
    try {
      const { response, result } = await apiFetch("/api/ratings", {
        method: "POST",
        body: JSON.stringify({ postId, score, comment }),
      });
      if (!response.ok || !result.success) {
        setError(result.error?.message ?? "Unable to submit rating.");
        return;
      }
      setComment("");
      setScore(5);
      showToast({ title: t.profile.ratingSubmitted });
      await onSubmitted();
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
      title={lang === "bn" ? `${targetName}-কে রেটিং দিন` : `Rate ${targetName}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <p className="mb-2 text-xs font-semibold text-ledger-secondary">
            {t.profile.ratingLabel}
          </p>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((value) => {
              const active = score >= value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setScore(value)}
                  aria-label={`${value} stars`}
                  className={`flex min-h-[48px] items-center justify-center gap-1 rounded-xl border font-mono text-sm font-semibold tabular-nums transition-[transform,border-color,background-color,color] duration-150 active:scale-95 ${
                    active
                      ? "border-ledger-ink bg-ledger-recessed text-ledger-ink"
                      : "border-ledger-border bg-ledger-surface text-ledger-muted"
                  }`}
                >
                  <Star
                    size={15}
                    className={
                      active
                        ? "fill-ledger-ink text-ledger-ink"
                        : "text-ledger-muted"
                    }
                  />
                  {value}
                </button>
              );
            })}
          </div>
        </div>

        <TextareaField
          label={t.profile.ratingCommentLabel}
          placeholder={t.profile.ratingCommentPlaceholder}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-ledger-crimson/35 bg-ledger-surface px-3 py-2.5 text-xs font-medium text-ledger-crimson"
          >
            {error}
          </p>
        ) : null}

        <Button type="submit" disabled={busy} className="w-full">
          {busy ? (
            <>
              <LoaderCircle size={16} className="animate-spin" />{" "}
              {t.common.loading}
            </>
          ) : (
            t.profile.submitRating
          )}
        </Button>
      </form>
    </BottomSheet>
  );
}

export function ReopenReportBottomSheet({
  open,
  reportId,
  reportTitle,
  onClose,
  onSubmitted,
}: {
  open: boolean;
  reportId: string | null;
  reportTitle: string;
  onClose: () => void;
  onSubmitted: () => Promise<void> | void;
}) {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const options = getReopenReasonOptions(lang);
  const [selectedPreset, setSelectedPreset] = useState(REOPEN_REASONS[0]);
  const [customNote, setCustomNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportId) return;
    setBusy(true);
    setError("");
    const reason = customNote.trim()
      ? `${selectedPreset}: ${customNote.trim()}`
      : selectedPreset;
    try {
      const { response, result } = await apiFetch(
        `/api/reports/${reportId}/reopen`,
        {
          method: "POST",
          body: JSON.stringify({ reason }),
        },
      );
      if (!response.ok || !result.success) {
        setError(result.error?.message ?? "Unable to reopen report.");
        return;
      }
      setCustomNote("");
      showToast({
        title: t.member.reportReopened,
        tone: "ochre",
      });
      await onSubmitted();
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
      title={t.member.reopenSheetTitle}
      subtitle={reportTitle}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <SelectField
          label={t.member.reopenReasonLabel}
          value={selectedPreset}
          onChange={(e) => setSelectedPreset(e.target.value)}
        >
          {options.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </SelectField>

        <TextareaField
          label={t.common.optional}
          placeholder={
            lang === "bn"
              ? "সংক্ষেপে লিখুন কোথায় এখনো ময়লা রয়েছে..."
              : "Add a short note on what still needs cleaning..."
          }
          value={customNote}
          onChange={(e) => setCustomNote(e.target.value)}
        />

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-ledger-crimson/35 bg-ledger-surface px-3 py-2.5 text-xs font-medium text-ledger-crimson"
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
            t.member.reopenSubmit
          )}
        </Button>
      </form>
    </BottomSheet>
  );
}

const GOOGLE_AVATAR_ERROR_MESSAGES: Record<string, string> = {
  google_access_denied: "Google sign-in was cancelled.",
  google_not_configured: "Google account sync is not configured on this server.",
  google_no_picture: "No profile photo was found on that Google account.",
  google_auth_required: "Please sign in again before syncing your Google photo.",
};

export function useProfileTabReturnEffect(onOpenProfileTab: () => void) {
  const { showToast } = useToast();
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    const synced = params.get("avatar_synced");
    const error = params.get("error");
    if (tab !== "profile") return;

    onOpenProfileTab();
    if (synced === "1") {
      showToast({
        title: "Profile photo synced from Google",
        tone: "success",
      });
    } else if (error) {
      showToast({
        title:
          GOOGLE_AVATAR_ERROR_MESSAGES[error] ??
          "Could not import photo from Google.",
        tone: "danger",
      });
    }
    window.history.replaceState({}, "", window.location.pathname);
  }, [onOpenProfileTab, showToast]);
}

export function ProfileTab(
  _props: {
    onRefresh?: () => void;
    refreshing?: boolean;
  } = {},
) {
  void _props;
  const { user, setUser, logout } = useAuth();
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const router = useRouter();
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [departmentOrHall, setDepartmentOrHall] = useState(
    user?.departmentOrHall ?? "",
  );
  const [studentOrStaffId, setStudentOrStaffId] = useState(
    user?.studentOrStaffId ?? "",
  );
  const [shift, setShift] = useState<StaffShift>(
    user?.staffProfile?.shift ?? "FULL_DAY",
  );
  const [saveBusy, setSaveBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState<string | null>(null);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName);
    setDepartmentOrHall(user.departmentOrHall);
    setStudentOrStaffId(user.studentOrStaffId ?? "");
    setShift(user.staffProfile?.shift ?? "FULL_DAY");
  }, [user]);

  if (!user) return null;

  const persistAvatarUrl = async (nextAvatarUrl: string | null) => {
    setAvatarBusy(true);
    setError("");
    setNotice("");
    try {
      const { response, result } = await apiFetch<{ user: User }>(
        "/api/profile",
        {
          method: "PATCH",
          body: JSON.stringify({ avatarUrl: nextAvatarUrl ?? "" }),
        },
      );
      if (!response.ok || !result.success || !result.data) {
        const message =
          result.error?.message ?? "Unable to update profile photo.";
        setError(message);
        showToast({ title: message, tone: "danger" });
        return;
      }
      setAvatarLoadError(null);
      setUser(result.data.user);
      setPhotoSheetOpen(false);
      void triggerHaptic("success");
      showToast({
        title: nextAvatarUrl
          ? "Profile photo updated"
          : "Profile photo removed",
        tone: "success",
      });
    } catch {
      const message = "Connection error while updating photo.";
      setError(message);
      showToast({ title: message, tone: "danger" });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleUploadPhoto = async (mode: "camera" | "gallery") => {
    setAvatarBusy(true);
    setError("");
    try {
      const captured = await captureCompressedPhotoFiles(mode, 640, 0.82);
      if (!captured) {
        setAvatarBusy(false);
        return;
      }
      const formData = new FormData();
      formData.append("file", captured.file);
      formData.append("thumb", captured.thumb);
      formData.append("purpose", "avatar");

      const { response, result } = await apiFetch<{
        url: string;
        thumbUrl: string;
      }>("/api/uploads/image", {
        method: "POST",
        body: formData,
      });

      if (!response.ok || !result.success || !result.data?.url) {
        const message = result.error?.message ?? "Photo upload failed.";
        setError(message);
        showToast({ title: message, tone: "danger" });
        setAvatarBusy(false);
        return;
      }

      await persistAvatarUrl(result.data.url);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not upload photo.";
      setError(message);
      showToast({ title: message, tone: "danger" });
      setAvatarBusy(false);
    }
  };

  const handleImportFromGoogle = () => {
    setGoogleBusy(true);
    setPhotoSheetOpen(false);
    const returnPath =
      typeof window !== "undefined"
        ? window.location.pathname
        : "/dashboard";
    if (isNativePlatform() && typeof window !== "undefined") {
      const base =
        process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") ||
        window.location.origin;
      void openExternalUrl(
        `${base}/api/auth/google/avatar?platform=android&next=${encodeURIComponent(returnPath)}`,
      );
      setTimeout(() => setGoogleBusy(false), 1800);
      return;
    }
    if (typeof window !== "undefined") {
      window.location.href = `/api/auth/google/avatar?next=${encodeURIComponent(returnPath)}`;
    }
  };

  const trimmedName = fullName.trim().replace(/\s+/g, " ");
  const trimmedUnit = departmentOrHall.trim().replace(/\s+/g, " ");
  const trimmedId = studentOrStaffId.trim().replace(/\s+/g, " ");
  const hasProfileChanges =
    trimmedName !== user.fullName ||
    trimmedUnit !== user.departmentOrHall ||
    trimmedId !== (user.studentOrStaffId ?? "") ||
    (user.role === "STAFF" &&
      shift !== (user.staffProfile?.shift ?? "FULL_DAY"));

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveBusy(true);
    setError("");
    setNotice("");
    try {
      const { response, result } = await apiFetch<{ user: User }>(
        "/api/profile",
        {
          method: "PATCH",
          body: JSON.stringify({
            fullName: trimmedName,
            departmentOrHall: trimmedUnit,
            studentOrStaffId: trimmedId || null,
            ...(user.role === "STAFF" ? { shift } : {}),
          }),
        },
      );
      if (!response.ok || !result.success || !result.data) {
        const fieldError =
          result.error?.fieldErrors?.fullName?.[0] ??
          result.error?.fieldErrors?.departmentOrHall?.[0];
        setError(fieldError ?? result.error?.message ?? "Unable to save profile.");
        return;
      }
      setUser(result.data.user);
      setNotice("Saved.");
      void triggerHaptic("success");
      showToast({ title: t.profile.profileUpdated, tone: "success" });
    } catch {
      setError("Connection error. Try again.");
    } finally {
      setSaveBusy(false);
    }
  };

  const handleLogout = async () => {
    setLogoutBusy(true);
    await logout();
    router.replace("/");
  };

  const initials = user.fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const roleLabel = getRoleLabel(user.role, lang);

  const showAvatarImage = Boolean(
    user.avatarUrl && user.avatarUrl !== avatarLoadError,
  );

  return (
    <div className="space-y-4 pb-2">
      {/* Profile Hero Card */}
      <section className="relative overflow-hidden rounded-3xl border border-ledger-border bg-ledger-surface p-5 shadow-soft">
        <div className="flex flex-col items-center text-center sm:flex-row sm:items-start sm:gap-4 sm:text-left">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                void triggerHaptic("light");
                setPhotoSheetOpen(true);
              }}
              disabled={avatarBusy || googleBusy}
              aria-label="Change profile photo"
              className="group relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-3xl border-2 border-ledger-border bg-hero-gradient text-xl font-extrabold text-white shadow-ledger transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
            >
              {showAvatarImage && user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  onError={() => setAvatarLoadError(user.avatarUrl ?? null)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{initials || "CC"}</span>
              )}
              {(avatarBusy || googleBusy) && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/45">
                  <LoaderCircle size={22} className="animate-spin text-white" />
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                void triggerHaptic("light");
                setPhotoSheetOpen(true);
              }}
              disabled={avatarBusy || googleBusy}
              aria-label="Edit profile photo"
              className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-ledger-border bg-ledger-surface text-ledger-ink shadow-md transition hover:bg-ledger-recessed active:scale-95"
            >
              <Camera size={14} />
            </button>
          </div>

          <div className="mt-3 min-w-0 flex-1 sm:mt-0">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h2 className="truncate text-lg font-extrabold tracking-tight text-ledger-ink">
                {user.fullName}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-ledger-glassBorder bg-ledger-forest/10 px-2.5 py-0.5 text-[11px] font-bold text-ledger-accentInk">
                <ShieldCheck size={11} />
                {roleLabel}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-ledger-secondary sm:justify-start">
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Phone size={12} className="text-ledger-muted" />
                {user.phone}
              </span>
              <span className="inline-flex max-w-full items-center gap-1 truncate text-ledger-muted">
                <Mail size={12} className="shrink-0" />
                <span className="truncate">{user.email}</span>
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span className="inline-flex items-center gap-1 rounded-full border border-ledger-border bg-ledger-recessed px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-ledger-ink">
                <Star size={12} className="fill-amber-400 text-amber-500" />
                {user.ratingCount > 0 ? user.ratingAvg.toFixed(1) : "New"}
                <span className="text-ledger-muted">({user.ratingCount})</span>
              </span>

              <button
                type="button"
                onClick={() => {
                  void triggerHaptic("light");
                  setPhotoSheetOpen(true);
                }}
                disabled={avatarBusy || googleBusy}
                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-full border border-ledger-border bg-ledger-surface px-3 py-1 text-xs font-semibold text-ledger-ink transition hover:bg-ledger-recessed active:scale-[0.98]"
              >
                <ImagePlus size={13} className="text-ledger-accentInk" />
                {user.avatarUrl
                  ? lang === "bn"
                    ? "ছবি পরিবর্তন"
                    : "Change photo"
                  : lang === "bn"
                    ? "ছবি যোগ করুন"
                    : "Add photo"}
              </button>
            </div>
          </div>
        </div>

        {user.staffProfile ? (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-ledger-border bg-ledger-recessed/65 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-ledger-ink">
                {getShiftLabel(user.staffProfile.shift, lang)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-ledger-muted">
                {user.staffProfile.employeeCode
                  ? `ID: ${user.staffProfile.employeeCode}`
                  : lang === "bn"
                    ? "স্টাফ প্রোফাইল"
                    : "Staff Profile"}{" "}
                ·{" "}
                {user.staffProfile.assignedZoneIds.length > 0
                  ? `${user.staffProfile.assignedZoneIds.length} ${lang === "bn" ? "টি জোন" : "zones"}`
                  : lang === "bn"
                    ? "সকল জোন"
                    : "All zones"}
              </p>
            </div>
            <StatusBadge status={user.staffProfile.verificationStatus} />
          </div>
        ) : null}
      </section>

      {/* Account Details Form */}
      <form
        onSubmit={handleSaveProfile}
        className="space-y-4 rounded-3xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-ledger-ink">
            {t.profile.accountInfo}
          </h3>
          {hasProfileChanges ? (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
              {lang === "bn" ? "সেভ করা হয়নি" : "Unsaved"}
            </span>
          ) : null}
        </div>

        <Field
          label={t.auth.fullName}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder={t.auth.fullNamePlaceholder}
          maxLength={80}
        />

        <Field
          label={t.auth.departmentOrHall}
          value={departmentOrHall}
          onChange={(e) => setDepartmentOrHall(e.target.value)}
          placeholder={t.auth.departmentOrHallPlaceholder}
        />

        <Field
          label={t.auth.studentOrStaffId}
          value={studentOrStaffId}
          onChange={(e) => setStudentOrStaffId(e.target.value)}
          placeholder={t.auth.studentOrStaffIdPlaceholder}
        />

        {user.role === "STAFF" ? (
          <SelectField
            label={t.auth.shiftLabel}
            value={shift}
            onChange={(e) => setShift(e.target.value as StaffShift)}
          >
            <option value="FULL_DAY">{getShiftLabel("FULL_DAY", lang)}</option>
            <option value="MORNING">{getShiftLabel("MORNING", lang)}</option>
            <option value="AFTERNOON">{getShiftLabel("AFTERNOON", lang)}</option>
          </SelectField>
        ) : null}

        {notice ? (
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ledger-accentInk">
            <Check size={14} /> {notice}
          </p>
        ) : null}
        {error ? (
          <p className="text-xs font-medium text-ledger-crimson" role="alert">
            {error}
          </p>
        ) : null}

        <Button
          type="submit"
          disabled={saveBusy || !hasProfileChanges}
          className="w-full"
        >
          {saveBusy ? (
            <>
              <LoaderCircle size={16} className="animate-spin" />{" "}
              {t.common.loading}
            </>
          ) : (
            t.profile.saveChanges
          )}
        </Button>
      </form>

      {/* Sign out */}
      <div className="pt-1">
        <Button
          variant="danger"
          onClick={handleLogout}
          disabled={logoutBusy}
          className="w-full"
        >
          {logoutBusy ? (
            <LoaderCircle size={16} className="animate-spin" />
          ) : (
            <LogOut size={16} />
          )}
          {t.common.signOut}
        </Button>
      </div>

      {/* Profile Photo Picker BottomSheet */}
      <BottomSheet
        open={photoSheetOpen}
        onClose={() => !avatarBusy && setPhotoSheetOpen(false)}
        title={lang === "bn" ? "প্রোফাইল ছবি" : "Profile photo"}
      >
        <div className="space-y-2.5 pb-2">
          <button
            type="button"
            disabled={avatarBusy || googleBusy}
            onClick={() => void handleUploadPhoto("gallery")}
            className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl border border-ledger-border bg-ledger-surface px-4 text-left text-sm font-semibold text-ledger-ink transition hover:bg-ledger-recessed active:scale-[0.99] disabled:opacity-60"
          >
            <ImagePlus size={18} className="shrink-0 text-ledger-accentInk" />
            <div className="min-w-0 flex-1">
              <p>{lang === "bn" ? "ডিভাইস থেকে দিন" : "Upload from device"}</p>
              <p className="text-[11px] font-normal text-ledger-muted">
                {lang === "bn"
                  ? "গ্যালারি থেকে একটি ছবি বেছে নিন"
                  : "Choose a photo from your gallery or files"}
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={avatarBusy || googleBusy}
            onClick={() => void handleUploadPhoto("camera")}
            className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl border border-ledger-border bg-ledger-surface px-4 text-left text-sm font-semibold text-ledger-ink transition hover:bg-ledger-recessed active:scale-[0.99] disabled:opacity-60"
          >
            <Camera size={18} className="shrink-0 text-ledger-accentInk" />
            <div className="min-w-0 flex-1">
              <p>{lang === "bn" ? "ক্যামেরা দিয়ে তুলুন" : "Take a photo"}</p>
              <p className="text-[11px] font-normal text-ledger-muted">
                {lang === "bn"
                  ? "নতুন ছবি তুলতে ক্যামেরা খুলুন"
                  : "Use your camera to capture a new photo"}
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={avatarBusy || googleBusy}
            onClick={handleImportFromGoogle}
            className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl border border-ledger-border bg-ledger-surface px-4 text-left text-sm font-semibold text-ledger-ink transition hover:bg-ledger-recessed active:scale-[0.99] disabled:opacity-60"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <div className="min-w-0 flex-1">
              <p>{lang === "bn" ? "Gmail থেকে আনুন" : "Import from Gmail"}</p>
              <p className="text-[11px] font-normal text-ledger-muted">
                {lang === "bn"
                  ? "আপনার Google অ্যাকাউন্টের ছবি ব্যবহার করুন"
                  : "Use your Google account profile picture"}
              </p>
            </div>
          </button>

          {user.avatarUrl ? (
            <button
              type="button"
              disabled={avatarBusy || googleBusy}
              onClick={() => void persistAvatarUrl(null)}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-ledger-crimson/25 bg-ledger-surface px-4 text-left text-sm font-semibold text-ledger-crimson transition hover:bg-ledger-crimson/5 active:scale-[0.99] disabled:opacity-60"
            >
              <Trash2 size={17} className="shrink-0" />
              <span>{lang === "bn" ? "ছবি মুছুন" : "Remove current photo"}</span>
            </button>
          ) : null}
        </div>
      </BottomSheet>
    </div>
  );
}
