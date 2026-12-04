"use client";

import {
  ArrowUp,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  Share2,
} from "lucide-react";
import Link from "next/link";
import { useLanguage } from "@/components/i18n/language-provider";
import { triggerHaptic } from "@/lib/native";
import type { UserRole } from "@/types/auth";
import type { CommunityPostItem } from "@/types/community";

interface PostActionsProps {
  post: CommunityPostItem;
  viewerId: string;
  viewerRole: UserRole;
  isApprovedStaff: boolean;
  isSuspended: boolean;
  onToggleLike: (post: CommunityPostItem) => void;
  onToggleSave: (post: CommunityPostItem) => void;
  onOpenComments: (post: CommunityPostItem) => void;
  onShare: (post: CommunityPostItem) => void;
  onAcceptReport?: (post: CommunityPostItem) => void;
  acceptBusy?: boolean;
}

export function PostActions({
  post,
  viewerId,
  viewerRole,
  isApprovedStaff,
  isSuspended,
  onToggleLike,
  onToggleSave,
  onOpenComments,
  onShare,
  onAcceptReport,
  acceptBusy = false,
}: PostActionsProps) {
  const { lang, t } = useLanguage();
  const isOwner = post.reporter.id === viewerId;

  const canStaffAccept =
    viewerRole === "STAFF" &&
    isApprovedStaff &&
    !isSuspended &&
    (post.status === "OPEN" || post.status === "REOPENED") &&
    Boolean(onAcceptReport);

  return (
    <div className="mt-3 space-y-2.5 border-t border-ledger-border/75 pt-2.5">
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isSuspended}
            onClick={() => {
              void triggerHaptic("light");
              onToggleLike(post);
            }}
            aria-pressed={post.viewerHasLiked}
            aria-label={t.community.upvote}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition active:scale-95 disabled:opacity-50 ${
              post.viewerHasLiked
                ? "bg-ledger-forest/14 text-ledger-accentInk"
                : "bg-ledger-recessed/70 text-ledger-secondary hover:text-ledger-ink"
            }`}
          >
            <ArrowUp
              size={15}
              className={post.viewerHasLiked ? "stroke-[2.5]" : ""}
            />
            <span className="font-mono tabular-nums">{post.likeCount}</span>
            <span className="hidden xs:inline">{t.community.upvote}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void triggerHaptic("light");
              onOpenComments(post);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-ledger-recessed/70 px-3 text-xs font-semibold text-ledger-secondary transition hover:text-ledger-ink active:scale-95"
          >
            <MessageCircle size={15} />
            <span className="font-mono tabular-nums">{post.commentCount}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void triggerHaptic("light");
              onShare(post);
            }}
            aria-label={lang === "bn" ? "শেয়ার" : "Share"}
            className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-ledger-recessed/70 px-2.5 text-xs font-semibold text-ledger-secondary transition hover:text-ledger-ink active:scale-95"
          >
            <Share2 size={15} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            void triggerHaptic("light");
            onToggleSave(post);
          }}
          aria-pressed={post.viewerHasSaved}
          aria-label={t.community.save}
          className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition active:scale-95 ${
            post.viewerHasSaved
              ? "bg-ledger-amber/15 text-ledger-amber"
              : "bg-ledger-recessed/70 text-ledger-secondary hover:text-ledger-ink"
          }`}
        >
          <Bookmark
            size={15}
            className={post.viewerHasSaved ? "fill-current" : ""}
          />
        </button>
      </div>

      {canStaffAccept ? (
        <button
          type="button"
          disabled={acceptBusy}
          onClick={() => {
            void triggerHaptic("medium");
            onAcceptReport?.(post);
          }}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-ledger-forest px-4 text-xs font-bold text-ledger-forestInk shadow-sm transition hover:opacity-95 active:scale-[0.98] disabled:opacity-60"
        >
          <CheckCircle2 size={15} />
          {acceptBusy
            ? t.common.loading
            : lang === "bn"
              ? "কাজ গ্রহণ ও পরিষ্কার শুরু করুন"
              : "Accept & Clean"}
        </button>
      ) : isOwner && viewerRole === "MEMBER" ? (
        <Link
          href={`/dashboard/member/reports/${post.id}`}
          className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-2xl border border-ledger-border bg-ledger-recessed/50 px-3 text-xs font-semibold text-ledger-ink transition hover:border-ledger-forest/35"
        >
          {lang === "bn" ? "রিপোর্ট ট্র্যাক করুন" : "Track & manage report"}
          <ExternalLink size={13} />
        </Link>
      ) : null}
    </div>
  );
}
