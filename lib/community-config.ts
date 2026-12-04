/**
 * Single configuration switch for reporter/commenter name visibility in the Campus Feed.
 * - "FIRST_LAST_INITIAL": "Rahim U." (privacy-preserving default)
 * - "FULL": "Rahim Uddin"
 */
export const FEED_DISPLAY_NAME_MODE: "FIRST_LAST_INITIAL" | "FULL" =
  "FIRST_LAST_INITIAL";

export const COMPLETED_REPORT_LOOKBACK_DAYS = 14;
export const COMMENT_EDIT_WINDOW_MS = 10 * 60 * 1000;
export const COMMENT_MAX_LENGTH = 500;
export const FEED_POLL_INTERVAL_MS = 15_000;
export const LIKE_NOTIFICATION_BATCH_WINDOW_MS = 30 * 60 * 1000;
export const COMMENT_SPAM_WINDOW_MS = 60 * 1000;

export const COMMUNITY_RATE_LIMITS = {
  comments: { limit: 20, windowMs: 10 * 60 * 1000 },
  likes: { limit: 120, windowMs: 10 * 60 * 1000 },
  reports: { limit: 20, windowMs: 10 * 60 * 1000 },
} as const;

export function formatFeedDisplayName(fullName: string): string {
  const cleaned = fullName.trim().replace(/\s+/g, " ");
  if (!cleaned) return "Campus Member";
  if (FEED_DISPLAY_NAME_MODE === "FULL") return cleaned;

  const parts = cleaned.split(" ");
  if (parts.length === 1) return parts[0] ?? "Member";
  const first = parts[0] ?? "";
  const last = parts[parts.length - 1] ?? "";
  const initial = Array.from(last)[0];
  return initial ? `${first} ${initial.toUpperCase()}.` : first;
}

export function getAvatarInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CC";
  if (parts.length === 1) {
    return Array.from(parts[0] ?? "C")
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }
  const first = Array.from(parts[0] ?? "")[0] ?? "";
  const last = Array.from(parts[parts.length - 1] ?? "")[0] ?? "";
  return `${first}${last}`.toUpperCase() || "CC";
}

const AVATAR_TONES = [
  { bg: "#14532D", text: "#FFFFFF" },
  { bg: "#2F6B6B", text: "#FFFFFF" },
  { bg: "#8C5E3C", text: "#FFFFFF" },
  { bg: "#525C68", text: "#FFFFFF" },
  { bg: "#5B7A62", text: "#FFFFFF" },
  { bg: "#A65332", text: "#FFFFFF" },
] as const;

export function getAvatarTone(seed: string): { bg: string; text: string } {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % AVATAR_TONES.length;
  return AVATAR_TONES[idx] ?? AVATAR_TONES[0];
}

export function formatRelativeTime(
  input: string | Date,
  locale = "en",
  nowMs = Date.now(),
): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const diffSeconds = Math.round((date.getTime() - nowMs) / 1000);
  const absSeconds = Math.abs(diffSeconds);

  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

  if (absSeconds < 45) return rtf.format(0, "second");
  if (absSeconds < 3600) {
    return rtf.format(Math.round(diffSeconds / 60), "minute");
  }
  if (absSeconds < 86_400) {
    return rtf.format(Math.round(diffSeconds / 3600), "hour");
  }
  if (absSeconds < 2_592_000) {
    return rtf.format(Math.round(diffSeconds / 86_400), "day");
  }
  if (absSeconds < 31_536_000) {
    return rtf.format(Math.round(diffSeconds / 2_592_000), "month");
  }
  return rtf.format(Math.round(diffSeconds / 31_536_000), "year");
}
