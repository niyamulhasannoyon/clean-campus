import { en, type TranslationDictionary } from "./en";
import { bn } from "./bn";
import type { AppLocale } from "./types";
import type { IssueCategory, UrgencyLevel, ZoneType } from "@/types/campus";

export type { AppLocale, TranslationDictionary };
export { en, bn };

export const DICTIONARIES: Record<AppLocale, TranslationDictionary> = {
  en,
  bn,
};

export function getDictionary(lang: AppLocale): TranslationDictionary {
  return DICTIONARIES[lang] ?? en;
}

const BENGALI_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBengaliDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] ?? d);
}

export function formatNumber(
  value: number | string,
  lang: AppLocale,
  options?: Intl.NumberFormatOptions,
): string {
  if (typeof value === "number") {
    const formatted = Number.isFinite(value)
      ? value.toLocaleString("en-US", options)
      : "0";
    return lang === "bn" ? toBengaliDigits(formatted) : formatted;
  }
  return lang === "bn" ? toBengaliDigits(value) : value;
}

export function formatDate(
  dateInput: string | number | Date,
  lang: AppLocale,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return "";
  const localeTag = lang === "bn" ? "bn-BD" : "en-BD";
  return date.toLocaleDateString(
    localeTag,
    options ?? { day: "numeric", month: "short", year: "numeric" },
  );
}

export function formatDateTime(
  dateInput: string | number | Date,
  lang: AppLocale,
): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return "";
  const localeTag = lang === "bn" ? "bn-BD" : "en-BD";
  return date.toLocaleString(localeTag, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getCategoryMeta(category: IssueCategory, lang: AppLocale) {
  return getDictionary(lang).categories[category];
}

export function getStatusLabel(status: string, lang: AppLocale): string {
  const dict = getDictionary(lang);
  const key = status.toUpperCase() as keyof typeof dict.statuses;
  return dict.statuses[key] ?? status.replaceAll("_", " ");
}

export function getUrgencyLabel(urgency: UrgencyLevel, lang: AppLocale): string {
  return getDictionary(lang).urgencies[urgency] ?? urgency;
}

export function getRoleLabel(role: string, lang: AppLocale): string {
  const dict = getDictionary(lang);
  const key = role.toUpperCase() as keyof typeof dict.roles;
  return dict.roles[key] ?? role;
}

export function getShiftLabel(shift: string, lang: AppLocale): string {
  const dict = getDictionary(lang);
  const key = shift.toUpperCase() as keyof typeof dict.shifts;
  return dict.shifts[key] ?? shift;
}

export function getZoneTypeLabel(type: ZoneType, lang: AppLocale): string {
  return getDictionary(lang).zoneTypes[type] ?? type;
}

export function getReopenReasonOptions(lang: AppLocale): Array<{
  value: string;
  label: string;
}> {
  const dict = getDictionary(lang);
  return [
    { value: "Spot still has waste", label: dict.reopenReasons.stillWaste },
    { value: "Bin is still full", label: dict.reopenReasons.binFull },
    {
      value: "Floor or washroom still dirty",
      label: dict.reopenReasons.stillDirty,
    },
    { value: "Wrong area cleaned", label: dict.reopenReasons.wrongArea },
    { value: "Other issue", label: dict.reopenReasons.other },
  ];
}
