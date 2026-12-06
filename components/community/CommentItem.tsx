"use client";

import {
  BadgeCheck,
  Check,
  Copy,
  CornerDownRight,
  Flag,
  Heart,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/community/Avatar";
import { useLanguage } from "@/components/i18n/language-provider";
import {
  COMMENT_MAX_LENGTH,
  formatRelativeTime,
} from "@/lib/community-config";
import { triggerHaptic } from "@/lib/native";
import type { CommunityCommentItem } from "@/types/community";

interface CommentItemProps {
  comment: CommunityCommentItem;
  viewerId: string;
  postAuthorId?: string;
  isReply?: boolean;
  isSuspended?: boolean;
  onReply?: (comment: CommunityCommentItem) => void;
  onEdit: (commentId: string, body: string) => Promise<string | null>;
  onDelete: (commentId: string) => Promise<void>;
  onToggleLike: (commentId: string) => void;
  onReport: (comment: CommunityCommentItem) => void;
}

export function CommentItem({
  comment,
  viewerId,
  postAuthorId,
  isReply = false,
  isSuspended = false,
  onReply,
  onEdit,
  onDelete,
  onToggleLike,
  onReport,
}: CommentItemProps) {
  const { lang } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [editError, setEditError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [repliesExpanded, setRepliesExpanded] = useState(true);

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(comment.body);
      setCopied(true);
      void triggerHaptic("light");
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setEditError("");
    const err = await onEdit(comment.id, draft);
    setBusy(false);
    if (err) {
      setEditError(err);
    } else {
      setEditing(false);
    }
  };

  const roleBadgeLabel =
    comment.author.role === "STAFF"
      ? comment.author.isApprovedStaff
        ? "Approved Staff"
        : "Cleaning Staff"
      : comment.author.role === "ADMIN"
        ? "Moderator"
        : "Member";

  const isPostAuthor = Boolean(postAuthorId && comment.author.id === postAuthorId);
  const replyList = comment.replies ?? [];

  return (
    <div className={isReply ? "ml-7 border-l-2 border-ledger-border/75 pl-3" : ""}>
      <div className="flex items-start gap-2.5">
        <Avatar
          initials={comment.author.initials}
          color={comment.author.avatarColor}
          src={comment.author.avatarUrl}
          size="sm"
          label={comment.author.displayName}
        />

        <div className="min-w-0 flex-1">
          <div className="relative rounded-2xl border border-ledger-border/80 bg-ledger-recessed/70 px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-ledger-ink">
                {comment.author.displayName}
              </span>
              {isPostAuthor ? (
                <span className="rounded-full bg-ledger-ink px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-ledger-canvas">
                  Author
                </span>
              ) : null}
              <span
                className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                  comment.author.isApprovedStaff
                    ? "bg-ledger-forest/12 text-ledger-accentInk"
                    : "bg-ledger-surface text-ledger-secondary"
                }`}
              >
                {comment.author.isApprovedStaff ? (
                  <BadgeCheck size={10} aria-hidden="true" />
                ) : null}
                {roleBadgeLabel}
              </span>
              <span className="text-[10px] text-ledger-muted">
                · {formatRelativeTime(comment.createdAt, lang)}
              </span>
              {comment.editedAt ? (
                <span className="text-[10px] text-ledger-muted">(edited)</span>
              ) : null}
            </div>

            {editing ? (
              <form onSubmit={handleSaveEdit} className="mt-2 space-y-2">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={COMMENT_MAX_LENGTH}
                  rows={2}
                  className="w-full rounded-xl border border-ledger-border bg-ledger-surface px-2.5 py-2 text-xs text-ledger-ink outline-none focus:border-ledger-forest"
                />
                {editError ? (
                  <p className="text-[11px] font-medium text-ledger-crimson">
                    {editError}
                  </p>
                ) : null}
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
                      setDraft(comment.body);
                      setEditError("");
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-ledger-border bg-ledger-surface px-2.5 text-[11px] font-semibold text-ledger-secondary"
                  >
                    <X size={12} /> Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy || !draft.trim()}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-ledger-forest px-2.5 text-[11px] font-semibold text-ledger-forestInk disabled:opacity-50"
                  >
                    <Check size={12} /> Save
                  </button>
                </div>
              </form>
            ) : (
              <p className="mt-1 break-words text-[13px] leading-relaxed text-ledger-ink">
                {comment.body}
              </p>
            )}

            {comment.likeCount > 0 && !editing ? (
              <span className="absolute -bottom-2 right-2.5 inline-flex items-center gap-1 rounded-full border border-ledger-border bg-ledger-surface px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-ledger-crimson shadow-sm">
                <Heart size={10} className="fill-ledger-crimson" />
                {comment.likeCount}
              </span>
            ) : null}
          </div>

          {/* Facebook-style Action Row */}
          {comment.status === "VISIBLE" && !editing ? (
            <div className="mt-1 flex flex-wrap items-center gap-3 px-1.5 text-[11px] font-semibold text-ledger-muted">
              <button
                type="button"
                disabled={isSuspended}
                onClick={() => {
                  void triggerHaptic("light");
                  onToggleLike(comment.id);
                }}
                className={`inline-flex min-h-[28px] items-center gap-1 transition ${
                  comment.viewerHasLiked
                    ? "text-ledger-crimson"
                    : "hover:text-ledger-ink"
                }`}
              >
                <Heart
                  size={12}
                  className={comment.viewerHasLiked ? "fill-ledger-crimson" : ""}
                />
                <span>{comment.viewerHasLiked ? "Liked" : "Like"}</span>
              </button>

              {!isReply && onReply && !isSuspended ? (
                <button
                  type="button"
                  onClick={() => {
                    void triggerHaptic("light");
                    onReply(comment);
                  }}
                  className="inline-flex min-h-[28px] items-center gap-1 hover:text-ledger-ink"
                >
                  <CornerDownRight size={12} />
                  Reply
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex min-h-[28px] items-center gap-1 hover:text-ledger-ink"
              >
                {copied ? <Check size={11} className="text-ledger-accentInk" /> : <Copy size={11} />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>

              {comment.canEdit && !isSuspended ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraft(comment.body);
                    setEditing(true);
                  }}
                  className="inline-flex min-h-[28px] items-center gap-1 hover:text-ledger-ink"
                >
                  <Pencil size={11} />
                  Edit
                </button>
              ) : null}

              {comment.canDelete && !isSuspended ? (
                <button
                  type="button"
                  onClick={() => {
                    void triggerHaptic("medium");
                    void onDelete(comment.id);
                  }}
                  className="inline-flex min-h-[28px] items-center gap-1 hover:text-ledger-crimson"
                >
                  <Trash2 size={11} />
                  Delete
                </button>
              ) : null}

              {comment.author.id !== viewerId && !isSuspended ? (
                <button
                  type="button"
                  onClick={() => onReport(comment)}
                  className="inline-flex min-h-[28px] items-center gap-1 hover:text-ledger-ochre"
                  aria-label="Report comment"
                >
                  <Flag size={11} />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {replyList.length > 0 ? (
        <div className="mt-2 space-y-2.5">
          {replyList.length > 1 ? (
            <button
              type="button"
              onClick={() => setRepliesExpanded((v) => !v)}
              className="ml-8 inline-flex items-center gap-1.5 text-[11px] font-bold text-ledger-accentInk hover:underline"
            >
              <CornerDownRight size={12} />
              {repliesExpanded
                ? `Hide ${replyList.length} replies`
                : `View ${replyList.length} replies`}
            </button>
          ) : null}

          {repliesExpanded
            ? replyList.map((reply) => (
                <CommentItem
                  key={reply.id}
                  comment={reply}
                  viewerId={viewerId}
                  postAuthorId={postAuthorId}
                  isReply
                  isSuspended={isSuspended}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onToggleLike={onToggleLike}
                  onReport={onReport}
                />
              ))
            : null}
        </div>
      ) : null}
    </div>
  );
}
