"use client";

import { Bookmark, Search, X } from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";
import { ISSUE_CATEGORIES } from "@/lib/constants";
import { getCategoryMeta } from "@/lib/i18n";
import type { CampusZoneItem, IssueCategory, ReportStatus } from "@/types/campus";

export type CommunityFeedSort = "newest" | "urgent" | "engaged";
export type FeedStatusFilter = "ALL" | Extract<ReportStatus, "OPEN" | "IN_PROGRESS" | "COMPLETED">;

interface FeedFiltersProps {
  zones: CampusZoneItem[];
  zoneId: string;
  onZoneChange: (zoneId: string) => void;
  statusFilter: FeedStatusFilter;
  onStatusFilterChange: (status: FeedStatusFilter) => void;
  category: IssueCategory | "ALL";
  onCategoryChange: (cat: IssueCategory | "ALL") => void;
  sort: CommunityFeedSort;
  onSortChange: (sort: CommunityFeedSort) => void;
  query: string;
  onQueryChange: (q: string) => void;
  savedOnly: boolean;
  onSavedOnlyChange: (saved: boolean) => void;
}

export function FeedFilters({
  zones,
  zoneId,
  onZoneChange,
  statusFilter,
  onStatusFilterChange,
  category,
  onCategoryChange,
  sort,
  onSortChange,
  query,
  onQueryChange,
  savedOnly,
  onSavedOnlyChange,
}: FeedFiltersProps) {
  const { lang, t } = useLanguage();

  const statusPills: Array<{ id: FeedStatusFilter; label: string }> = [
    { id: "ALL", label: t.common.all },
    { id: "OPEN", label: t.statuses.OPEN },
    { id: "IN_PROGRESS", label: t.statuses.IN_PROGRESS },
    { id: "COMPLETED", label: t.statuses.COMPLETED },
  ];

  const sortOptions: Array<{ value: CommunityFeedSort; label: string }> = [
    { value: "newest", label: lang === "bn" ? "সর্বশেষ" : "Newest" },
    { value: "urgent", label: lang === "bn" ? "জরুরি" : "Most Urgent" },
    { value: "engaged", label: lang === "bn" ? "সর্বাধিক সমর্থন" : "Most Supported" },
  ];

  const searchPlaceholder =
    lang === "bn"
      ? "ভবন, তলা বা ময়লার সমস্যা খুঁজুন..."
      : "Search building, floor, or spot...";
  const savedLabel = lang === "bn" ? "সংরক্ষিত" : "Saved";

  return (
    <div className="space-y-2.5">
      {/* Search + Sort + Saved */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ledger-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-10 w-full rounded-xl border border-ledger-border bg-ledger-surface pl-9 pr-8 text-xs text-ledger-ink placeholder:text-ledger-muted focus:border-ledger-forest focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => onQueryChange("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ledger-muted hover:text-ledger-ink"
            >
              <X size={14} />
            </button>
          ) : null}
        </div>

        <select
          value={sort}
          onChange={(e) => onSortChange(e.target.value as CommunityFeedSort)}
          aria-label="Sort campus reports"
          className="h-10 shrink-0 rounded-xl border border-ledger-border bg-ledger-surface px-2.5 text-xs font-semibold text-ledger-ink focus:border-ledger-forest focus:outline-none"
        >
          {sortOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => onSavedOnlyChange(!savedOnly)}
          aria-pressed={savedOnly}
          aria-label={savedLabel}
          title={savedLabel}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition active:scale-95 ${
            savedOnly
              ? "border-ledger-forest bg-ledger-forest text-ledger-forestInk"
              : "border-ledger-border bg-ledger-surface text-ledger-secondary hover:text-ledger-ink"
          }`}
        >
          <Bookmark size={15} className={savedOnly ? "fill-current" : ""} />
        </button>
      </div>

      {/* Horizontal Campus Zone Strip */}
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 no-scrollbar">
        <button
          type="button"
          onClick={() => onZoneChange("ALL")}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
            zoneId === "ALL"
              ? "bg-ledger-forest text-ledger-forestInk shadow-sm"
              : "border border-ledger-border bg-ledger-surface text-ledger-secondary hover:text-ledger-ink"
          }`}
        >
          {lang === "bn" ? "সব জোন" : "All Zones"}
        </button>
        {zones.map((zone) => {
          const active = zoneId === zone.id;
          return (
            <button
              key={zone.id}
              type="button"
              onClick={() => onZoneChange(zone.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? "bg-ledger-forest text-ledger-forestInk shadow-sm"
                  : "border border-ledger-border bg-ledger-surface text-ledger-secondary hover:text-ledger-ink"
              }`}
            >
              <span className="font-mono text-[11px] font-bold">{zone.code}</span>
              <span className="ml-1 opacity-80">
                {lang === "bn" ? zone.nameBn : zone.nameEn}
              </span>
            </button>
          );
        })}
      </div>

      {/* Status Filter + Issue Category Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {statusPills.map((pill) => {
          const active = statusFilter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => onStatusFilterChange(pill.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                active
                  ? "bg-ledger-ink text-ledger-canvas"
                  : "bg-ledger-recessed text-ledger-secondary hover:text-ledger-ink"
              }`}
            >
              {pill.label}
            </button>
          );
        })}

        <span className="mx-1 h-4 w-px shrink-0 bg-ledger-border" aria-hidden="true" />

        <button
          type="button"
          onClick={() => onCategoryChange("ALL")}
          className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
            category === "ALL"
              ? "bg-ledger-forest/15 text-ledger-accentInk"
              : "bg-ledger-recessed text-ledger-secondary hover:text-ledger-ink"
          }`}
        >
          {lang === "bn" ? "সব ধরন" : "All Categories"}
        </button>
        {ISSUE_CATEGORIES.map((cat) => {
          const meta = getCategoryMeta(cat, lang);
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => onCategoryChange(cat)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                active
                  ? "bg-ledger-forest/15 text-ledger-accentInk"
                  : "bg-ledger-recessed text-ledger-secondary hover:text-ledger-ink"
              }`}
            >
              {meta.short}
            </button>
          );
        })}
      </div>
    </div>
  );
}
