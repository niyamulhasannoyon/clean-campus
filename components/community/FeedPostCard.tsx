"use client";

import {
  Building2,
  CheckCircle2,
  Flag,
  MapPin,
  MoreHorizontal,
  Trash2,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/community/Avatar";
import { PostActions } from "@/components/community/PostActions";
import { useLanguage } from "@/components/i18n/language-provider";
import { StatusBadge, UrgencyBadge } from "@/components/mobile/shared-ui";
import { formatRelativeTime } from "@/lib/community-config";
import { getCategoryMeta } from "@/lib/i18n";
import type { UserRole } from "@/types/auth";
import type { CommunityPostItem } from "@/types/community";

interface FeedPostCardProps {
  post: CommunityPostItem;
  viewerId: string;
  viewerRole: UserRole;
  isApprovedStaff: boolean;
  isSuspended: boolean;
  onToggleLike: (post: CommunityPostItem) => void;
  onToggleSave: (post: CommunityPostItem) => void;
  onOpenComments: (post: CommunityPostItem) => void;
  onOpenLikes: (post: CommunityPostItem) => void;
  onShare: (post: CommunityPostItem) => void;
  onReportPost: (post: CommunityPostItem) => void;
  onInspectPhotos: (images: string[], index: number, title: string) => void;
  onAcceptReport?: (post: CommunityPostItem) => void;
  acceptBusy?: boolean;
  onCancelPost?: (post: CommunityPostItem) => void;
  cancelBusy?: boolean;
}

export function FeedPostCard({
  post,
  viewerId,
  viewerRole,
  isApprovedStaff,
  isSuspended,
  onToggleLike,
  onToggleSave,
  onOpenComments,
  onOpenLikes,
  onShare,
  onReportPost,
  onInspectPhotos,
  onAcceptReport,
  acceptBusy = false,
  onCancelPost,
  cancelBusy = false,
}: FeedPostCardProps) {
  const { lang } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const [photoMode, setPhotoMode] = useState<"before" | "after">(
    post.status === "COMPLETED" && post.afterPhotos.length > 0
      ? "after"
      : "before",
  );

  const isOwner = post.reporter.id === viewerId;
  const categoryMeta = getCategoryMeta(post.category, lang);
  const zoneName = lang === "bn" ? post.zone.nameBn : post.zone.nameEn;

  const hasAfterPhotos =
    post.status === "COMPLETED" && post.afterPhotos.length > 0;
  const activePhotos =
    hasAfterPhotos && photoMode === "after"
      ? post.afterPhotos
      : post.beforePhotos;

  const authorRoleLabel =
    post.reporter.departmentOrHall ||
    (lang === "bn" ? "ক্যাম্পাস সদস্য" : "Campus Member");

  return (
    <article className="rounded-3xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger">
      {/* Header */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar
            initials={post.reporter.initials}
            color={post.reporter.avatarColor}
            src={post.reporter.avatarUrl}
            size="md"
            label={post.reporter.displayName}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-sm font-bold text-ledger-ink">
                {post.reporter.displayName}
              </span>
            </div>
            <p className="truncate text-[11px] text-ledger-muted">
              {authorRoleLabel} · {formatRelativeTime(post.createdAt, lang)}
            </p>
          </div>
        </div>

        <div className="relative flex shrink-0 items-center gap-1.5">
          <UrgencyBadge urgency={post.urgency} />
          <StatusBadge status={post.status} />

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="More options"
            aria-expanded={menuOpen}
            className="flex h-8 w-8 items-center justify-center rounded-full text-ledger-muted transition hover:bg-ledger-recessed hover:text-ledger-ink"
          >
            <MoreHorizontal size={16} />
          </button>

          {menuOpen ? (
            <div className="absolute right-0 top-9 z-20 w-44 rounded-2xl border border-ledger-border bg-ledger-surface p-1.5 shadow-elevated">
              <Link
                href={`/community/posts/${post.id}`}
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-ledger-ink hover:bg-ledger-recessed"
              >
                {lang === "bn" ? "বিস্তারিত দেখুন" : "View details"}
              </Link>
              {!isOwner ? (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onReportPost(post);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-ledger-crimson hover:bg-ledger-crimson/10"
                >
                  <Flag size={13} />
                  {lang === "bn" ? "রিপোর্ট করুন" : "Report content"}
                </button>
              ) : null}
              {isOwner &&
              post.status === "OPEN" &&
              onCancelPost ? (
                <button
                  type="button"
                  disabled={cancelBusy}
                  onClick={() => {
                    setMenuOpen(false);
                    onCancelPost(post);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-ledger-crimson hover:bg-ledger-crimson/10 disabled:opacity-50"
                >
                  <Trash2 size={13} />
                  {lang === "bn" ? "রিপোর্ট বাতিল" : "Cancel report"}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Campus Location & Category Chips */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full border border-ledger-forest/25 bg-ledger-forest/10 px-2.5 py-0.5 text-[11px] font-bold text-ledger-accentInk">
          <Building2 size={11} aria-hidden="true" />
          <span className="font-mono">{post.zone.code}</span>
          <span>· {zoneName}</span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-ledger-border bg-ledger-recessed/70 px-2.5 py-0.5 text-[11px] font-semibold text-ledger-secondary">
          <MapPin size={11} aria-hidden="true" />
          {post.floor} · {post.spotDetail}
        </span>
        <span className="rounded-full bg-ledger-recessed px-2.5 py-0.5 text-[11px] font-semibold text-ledger-ink">
          {categoryMeta.label}
        </span>
      </div>

      {/* Title + Description */}
      <div className="mt-2.5">
        <Link
          href={`/community/posts/${post.id}`}
          className="block text-[15px] font-bold leading-snug text-ledger-ink hover:underline"
        >
          {post.title}
        </Link>
        <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-ledger-secondary">
          {post.description}
        </p>
      </div>

      {/* Before / After Toggle + Photos */}
      {activePhotos.length > 0 ? (
        <div className="mt-3 space-y-2">
          {hasAfterPhotos ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-ledger-border bg-ledger-recessed/60 p-1">
              <button
                type="button"
                onClick={() => setPhotoMode("before")}
                className={`flex-1 rounded-lg py-1.5 text-[11px] font-bold transition ${
                  photoMode === "before"
                    ? "bg-ledger-surface text-ledger-ink shadow-sm"
                    : "text-ledger-secondary"
                }`}
              >
                {lang === "bn" ? "আগের ছবি" : "Before"} ({post.beforePhotos.length})
              </button>
              <button
                type="button"
                onClick={() => setPhotoMode("after")}
                className={`flex-1 rounded-lg py-1.5 text-[11px] font-bold transition ${
                  photoMode === "after"
                    ? "bg-ledger-forest text-ledger-forestInk shadow-sm"
                    : "text-ledger-secondary"
                }`}
              >
                {lang === "bn" ? "পরের ছবি" : "After"} ({post.afterPhotos.length})
              </button>
            </div>
          ) : null}

          <div
            className={`grid gap-1.5 ${
              activePhotos.length === 1
                ? "grid-cols-1"
                : activePhotos.length === 2
                  ? "grid-cols-2"
                  : "grid-cols-3"
            }`}
          >
            {activePhotos.slice(0, 3).map((src, idx) => (
              <button
                key={`${photoMode}-${src}-${idx}`}
                type="button"
                onClick={() => onInspectPhotos(activePhotos, idx, post.title)}
                className="group relative aspect-[16/10] overflow-hidden rounded-2xl border border-ledger-border bg-ledger-recessed text-left"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`${post.title} ${photoMode} ${idx + 1}`}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                />
                {hasAfterPhotos ? (
                  <span
                    className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow-sm ${
                      photoMode === "after"
                        ? "bg-ledger-forest text-ledger-forestInk"
                        : "bg-ledger-ink/80 text-ledger-canvas"
                    }`}
                  >
                    {photoMode === "after"
                      ? lang === "bn"
                        ? "পরিষ্কারের পর"
                        : "After"
                      : lang === "bn"
                        ? "আগে"
                        : "Before"}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Assigned Staff / Completion Note */}
      {post.assignedStaffName ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-2xl border border-ledger-border/80 bg-ledger-recessed/50 px-3 py-2 text-[11px]">
          {post.status === "COMPLETED" ? (
            <CheckCircle2
              size={13}
              className="shrink-0 text-ledger-accentInk"
              aria-hidden="true"
            />
          ) : (
            <UserCheck
              size={13}
              className="shrink-0 text-ledger-accentInk"
              aria-hidden="true"
            />
          )}
          <span className="font-semibold text-ledger-ink">
            {post.status === "COMPLETED"
              ? lang === "bn"
                ? `পরিষ্কার করেছেন: ${post.assignedStaffName}`
                : `Cleaned by ${post.assignedStaffName}`
              : lang === "bn"
                ? `দায়িত্বপ্রাপ্ত: ${post.assignedStaffName}`
                : `Assigned to ${post.assignedStaffName}`}
          </span>
          {post.completionNote ? (
            <span className="text-ledger-secondary">
              · {post.completionNote}
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Upvote count link */}
      {post.likeCount > 0 ? (
        <button
          type="button"
          onClick={() => onOpenLikes(post)}
          className="mt-2.5 text-[11px] font-semibold text-ledger-muted hover:text-ledger-ink"
        >
          {lang === "bn"
            ? `${post.likeCount} জন গুরুত্ব দিয়েছেন`
            : `${post.likeCount} ${post.likeCount === 1 ? "person supports" : "people support"} cleanup here`}
        </button>
      ) : null}

      {/* Actions */}
      <PostActions
        post={post}
        viewerId={viewerId}
        viewerRole={viewerRole}
        isApprovedStaff={isApprovedStaff}
        isSuspended={isSuspended}
        onToggleLike={onToggleLike}
        onToggleSave={onToggleSave}
        onOpenComments={onOpenComments}
        onShare={onShare}
        onAcceptReport={onAcceptReport}
        acceptBusy={acceptBusy}
      />
    </article>
  );
}
