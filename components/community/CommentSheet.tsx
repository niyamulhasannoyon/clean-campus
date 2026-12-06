"use client";

import {
  AlertCircle,
  ChevronRight,
  Heart,
  LoaderCircle,
  MessageCircle,
  Send,
  Smile,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CommentItem } from "@/components/community/CommentItem";
import { useLanguage } from "@/components/i18n/language-provider";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { SkeletonBlock } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { COMMENT_MAX_LENGTH } from "@/lib/community-config";
import { triggerHaptic } from "@/lib/native";
import { useForegroundPolling } from "@/lib/use-polling";
import { isSignalOnlyEvent, useRealtimeEvents } from "@/lib/use-realtime";
import type {
  CommentSort,
  CommunityCommentItem,
  CommunityPostItem,
} from "@/types/community";

interface CommentSheetProps {
  open: boolean;
  post: CommunityPostItem | null;
  viewerId: string;
  isSuspended?: boolean;
  commentBannedUntil?: string | null;
  onClose: () => void;
  onCommentCountChange: (postId: string, nextCount: number) => void;
  onReportComment: (comment: CommunityCommentItem) => void;
  onOpenLikes?: (post: CommunityPostItem) => void;
}

export function CommentSheet({
  open,
  post,
  viewerId,
  isSuspended = false,
  commentBannedUntil = null,
  onClose,
  onCommentCountChange,
  onReportComment,
  onOpenLikes,
}: CommentSheetProps) {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const [comments, setComments] = useState<CommunityCommentItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [sort, setSort] = useState<CommentSort>("newest");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<CommunityCommentItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [showEmojis, setShowEmojis] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const QUICK_REPLIES =
    lang === "bn"
      ? [
          "এটি দ্রুত পরিষ্কার করা দরকার!",
          "আমাদের ফ্লোরেও একই অবস্থা",
          "বিন কি ভরে গেছে?",
          "পরিচ্ছন্নতা কর্মীদের ধন্যবাদ!",
        ]
      : [
          "Needs urgent cleanup!",
          "Same issue nearby",
          "Is the bin overflowing?",
          "Thanks cleaning team!",
        ];
  const QUICK_EMOJIS = ["👍", "❤️", "🔥", "👏", "🙌", "✅"];

  const isCommentBanned = Boolean(
    commentBannedUntil && new Date(commentBannedUntil) > new Date(),
  );

  const loadComments = useCallback(
    async (cursor?: string, silent = false) => {
      if (!post) return;
      if (cursor) setLoadingMore(true);
      else if (!silent) setLoading(true);

      try {
        const params = new URLSearchParams({ sort, limit: "15" });
        if (cursor) params.set("cursor", cursor);

        const { response, result } = await apiFetch<{
          comments: CommunityCommentItem[];
          nextCursor: string | null;
        }>(`/api/community/posts/${post.id}/comments?${params.toString()}`);

        if (response.ok && result.success && result.data) {
          const incoming = result.data.comments;
          setComments((prev) => {
            if (cursor) {
              return [
                ...prev,
                ...incoming.filter((c) => !prev.some((p) => p.id === c.id)),
              ];
            }
            if (silent && prev.length > incoming.length) {
              const incomingIds = new Set(incoming.map((c) => c.id));
              const olderLoaded = prev.filter((c) => !incomingIds.has(c.id));
              return sort === "newest"
                ? [...incoming, ...olderLoaded]
                : [...olderLoaded, ...incoming];
            }
            return incoming;
          });
          if (!silent || !nextCursor) {
            setNextCursor(result.data.nextCursor);
          }
        }
      } finally {
        if (!silent) setLoading(false);
        setLoadingMore(false);
      }
    },
    [post, sort, nextCursor],
  );

  useEffect(() => {
    if (open && post) {
      setFormError("");
      setReplyTo(null);
      void loadComments();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, post?.id, sort]);

  const sseConnected = useRealtimeEvents(
    (event) => {
      if (!post) return;
      if (isSignalOnlyEvent(event)) {
        if (
          event.payload.postId === post.id &&
          (event.type === "community:post_commented" ||
            event.type === "community:comment_updated" ||
            event.type === "community:comment_deleted" ||
            event.type === "community:comment_liked")
        ) {
          void loadComments(undefined, true);
        }
        return;
      }
      if (
        event.type === "community:post_commented" &&
        event.payload.postId === post.id
      ) {
        const { comment, parentId, commentCount, actorId } = event.payload;
        const normalized: CommunityCommentItem = {
          ...comment,
          viewerHasLiked:
            actorId === viewerId ? comment.viewerHasLiked : false,
        };
        if (parentId) {
          setComments((prev) =>
            prev.map((c) => {
              if (c.id !== parentId) return c;
              const existingReplies = c.replies ?? [];
              if (existingReplies.some((r) => r.id === normalized.id)) {
                return c;
              }
              return {
                ...c,
                replyCount: c.replyCount + 1,
                replies: [...existingReplies, normalized],
              };
            }),
          );
        } else {
          setComments((prev) => {
            if (prev.some((c) => c.id === normalized.id)) return prev;
            return sort === "newest"
              ? [normalized, ...prev]
              : [...prev, normalized];
          });
        }
        onCommentCountChange(post.id, commentCount);
      } else if (
        event.type === "community:comment_updated" &&
        event.payload.postId === post.id
      ) {
        const updated = event.payload.comment;
        setComments((prev) =>
          prev.map((c) => {
            if (c.id === updated.id) {
              return {
                ...updated,
                viewerHasLiked: c.viewerHasLiked,
                replies: c.replies,
              };
            }
            if (c.replies) {
              return {
                ...c,
                replies: c.replies.map((r) =>
                  r.id === updated.id
                    ? {
                        ...updated,
                        viewerHasLiked: r.viewerHasLiked,
                      }
                    : r,
                ),
              };
            }
            return c;
          }),
        );
      } else if (
        event.type === "community:comment_deleted" &&
        event.payload.postId === post.id
      ) {
        const { commentId, commentCount } = event.payload;
        setComments((prev) =>
          prev
            .filter((c) => c.id !== commentId)
            .map((c) => {
              const filteredReplies = c.replies?.filter(
                (r) => r.id !== commentId,
              );
              const removedReply =
                c.replies !== undefined &&
                filteredReplies !== undefined &&
                filteredReplies.length < c.replies.length;
              return {
                ...c,
                replies: filteredReplies,
                replyCount: removedReply
                  ? Math.max(0, c.replyCount - 1)
                  : c.replyCount,
              };
            }),
        );
        onCommentCountChange(post.id, commentCount);
      } else if (
        event.type === "community:comment_liked" &&
        event.payload.postId === post.id
      ) {
        const { commentId, likeCount, actorId, liked } = event.payload;
        setComments((prev) =>
          prev.map((c) => {
            if (c.id === commentId) {
              return {
                ...c,
                likeCount,
                viewerHasLiked:
                  actorId === viewerId ? liked : c.viewerHasLiked,
              };
            }
            if (c.replies) {
              return {
                ...c,
                replies: c.replies.map((r) =>
                  r.id === commentId
                    ? {
                        ...r,
                        likeCount,
                        viewerHasLiked:
                          actorId === viewerId ? liked : r.viewerHasLiked,
                      }
                    : r,
                ),
              };
            }
            return c;
          }),
        );
      }
    },
    open && Boolean(post),
  );

  useForegroundPolling(
    () => loadComments(undefined, true),
    sseConnected ? 15_000 : 2_500,
    open && Boolean(post),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post || !body.trim() || submitting) return;
    setSubmitting(true);
    setFormError("");
    try {
      const { response, result } = await apiFetch<{
        comment: CommunityCommentItem;
        commentCount: number;
      }>(`/api/community/posts/${post.id}/comments`, {
        method: "POST",
        body: JSON.stringify({
          body: body.trim(),
          ...(replyTo ? { parentId: replyTo.id } : {}),
        }),
      });

      if (!response.ok || !result.success || !result.data) {
        setFormError(result.error?.message ?? "Unable to post comment.");
        void triggerHaptic("error");
        return;
      }

      const created = result.data.comment;
      if (replyTo) {
        setComments((prev) =>
          prev.map((c) =>
            c.id === replyTo.id
              ? {
                  ...c,
                  replyCount: c.replyCount + 1,
                  replies: [...(c.replies ?? []), created],
                }
              : c,
          ),
        );
      } else {
        setComments((prev) => [created, ...prev]);
      }

      onCommentCountChange(post.id, result.data.commentCount);
      setBody("");
      setReplyTo(null);
      void triggerHaptic("success");
    } catch {
      setFormError("Connection error. Try again.");
      void triggerHaptic("error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditComment = async (
    commentId: string,
    nextBody: string,
  ): Promise<string | null> => {
    const { response, result } = await apiFetch<{
      comment: CommunityCommentItem;
    }>(`/api/community/comments/${commentId}`, {
      method: "PATCH",
      body: JSON.stringify({ body: nextBody }),
    });
    if (!response.ok || !result.success || !result.data) {
      return result.error?.message ?? "Unable to update comment.";
    }
    const updated = result.data.comment;
    setComments((prev) =>
      prev.map((c) => {
        if (c.id === commentId) return { ...updated, replies: c.replies };
        if (c.replies) {
          return {
            ...c,
            replies: c.replies.map((r) => (r.id === commentId ? updated : r)),
          };
        }
        return c;
      }),
    );
    showToast({ title: "Comment updated" });
    return null;
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!post) return;
    const { response, result } = await apiFetch<{ commentCount: number }>(
      `/api/community/comments/${commentId}`,
      { method: "DELETE" },
    );
    if (!response.ok || !result.success || !result.data) {
      showToast({
        title: result.error?.message ?? "Unable to delete comment.",
        tone: "danger",
      });
      return;
    }

    setComments((prev) =>
      prev
        .filter((c) => c.id !== commentId)
        .map((c) => {
          const filteredReplies = c.replies?.filter((r) => r.id !== commentId);
          const removedReply =
            c.replies !== undefined &&
            filteredReplies !== undefined &&
            filteredReplies.length < c.replies.length;
          return {
            ...c,
            replies: filteredReplies,
            replyCount: removedReply
              ? Math.max(0, c.replyCount - 1)
              : c.replyCount,
          };
        }),
    );
    onCommentCountChange(post.id, result.data.commentCount);
    showToast({ title: "Comment removed", tone: "ochre" });
  };

  const handleToggleCommentLike = async (commentId: string) => {
    // Optimistic toggle across top-level & replies
    const toggleList = (items: CommunityCommentItem[]): CommunityCommentItem[] =>
      items.map((item) => {
        if (item.id === commentId) {
          const nextLiked = !item.viewerHasLiked;
          return {
            ...item,
            viewerHasLiked: nextLiked,
            likeCount: Math.max(0, item.likeCount + (nextLiked ? 1 : -1)),
          };
        }
        if (item.replies) {
          return { ...item, replies: toggleList(item.replies) };
        }
        return item;
      });

    const snapshot = comments;
    setComments((prev) => toggleList(prev));

    const { response, result } = await apiFetch<{
      liked: boolean;
      likeCount: number;
    }>(`/api/community/comments/${commentId}/like`, { method: "POST" });

    if (!response.ok || !result.success || !result.data) {
      setComments(snapshot);
      return;
    }

    const syncExact = (items: CommunityCommentItem[]): CommunityCommentItem[] =>
      items.map((item) => {
        if (item.id === commentId && result.data) {
          return {
            ...item,
            viewerHasLiked: result.data.liked,
            likeCount: result.data.likeCount,
          };
        }
        if (item.replies) {
          return { ...item, replies: syncExact(item.replies) };
        }
        return item;
      });
    setComments((prev) => syncExact(prev));
  };

  const composerFooter =
    isSuspended || isCommentBanned ? (
      <div className="rounded-xl border border-ledger-ochre/30 bg-ledger-ochre/10 px-3 py-2 text-xs font-medium text-ledger-ochre">
        {isSuspended
          ? "Your account is suspended in read-only mode."
          : "Commenting is temporarily restricted on your account."}
      </div>
    ) : (
      <form onSubmit={handleSubmit} className="space-y-1.5">
        {replyTo ? (
          <div className="flex items-center justify-between rounded-xl border border-ledger-glassBorder bg-ledger-forest/10 px-3 py-1 text-xs text-ledger-accentInk">
            <span className="truncate">
              Replying to <strong>{replyTo.author.displayName}</strong>
            </span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="Cancel reply"
              className="ml-2 rounded-md p-0.5 hover:bg-ledger-forest/15"
            >
              <X size={13} />
            </button>
          </div>
        ) : null}

        {formError ? (
          <p
            role="alert"
            className="flex items-start gap-1.5 rounded-xl border border-ledger-crimson/35 bg-ledger-crimson/10 px-2.5 py-1.5 text-[11px] font-medium text-ledger-crimson"
          >
            <AlertCircle size={13} className="mt-0.5 shrink-0" />
            <span>{formError}</span>
          </p>
        ) : null}

        <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {QUICK_REPLIES.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setBody((prev) =>
                  prev.trim() ? `${prev.trim()} ${preset}` : preset,
                );
                void triggerHaptic("light");
                inputRef.current?.focus();
              }}
              className="shrink-0 rounded-full border border-ledger-border bg-ledger-recessed px-2.5 py-1 text-[11px] font-medium text-ledger-secondary transition hover:border-ledger-forest/40 hover:bg-ledger-canvas hover:text-ledger-ink active:scale-95"
            >
              {preset}
            </button>
          ))}
        </div>

        {showEmojis ? (
          <div className="flex items-center justify-between rounded-xl border border-ledger-border bg-ledger-recessed/70 px-2.5 py-1.5">
            <div className="flex items-center gap-1.5">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setBody((prev) => `${prev}${emoji}`);
                    void triggerHaptic("light");
                    inputRef.current?.focus();
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-base transition hover:bg-ledger-surface active:scale-90"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowEmojis(false)}
              aria-label="Close emoji bar"
              className="rounded-lg p-1 text-ledger-muted hover:text-ledger-ink"
            >
              <X size={13} />
            </button>
          </div>
        ) : null}

        <div className="flex items-end gap-2">
          <div className="relative flex flex-1 items-center">
            <textarea
              ref={inputRef}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (formError) setFormError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (body.trim() && !submitting) {
                    void handleSubmit(e as unknown as React.FormEvent);
                  }
                }
              }}
              maxLength={COMMENT_MAX_LENGTH}
              rows={1}
              placeholder={
                replyTo
                  ? lang === "bn"
                    ? `${replyTo.author.displayName}-কে উত্তর দিন...`
                    : `Reply to ${replyTo.author.displayName}...`
                  : t.community.writeComment
              }
              aria-label={t.community.writeComment}
              className="max-h-24 min-h-[42px] w-full resize-none rounded-2xl border border-ledger-border bg-ledger-recessed/80 pl-3.5 pr-10 py-2.5 text-sm text-ledger-ink outline-none transition placeholder:text-ledger-muted focus:border-ledger-forest focus:bg-ledger-surface focus:ring-2 focus:ring-ledger-ringFocus"
            />
            <button
              type="button"
              onClick={() => setShowEmojis((v) => !v)}
              aria-label="Toggle quick emojis"
              className={`absolute right-2 flex h-7 w-7 items-center justify-center rounded-lg transition ${
                showEmojis
                  ? "bg-ledger-forest/15 text-ledger-accentInk"
                  : "text-ledger-muted hover:text-ledger-ink"
              }`}
            >
              <Smile size={16} />
            </button>
          </div>
          <Button
            type="submit"
            disabled={submitting || !body.trim()}
            className="!h-[42px] !min-h-[42px] !w-[42px] shrink-0 !rounded-2xl !px-0"
            aria-label="Post comment"
          >
            {submitting ? (
              <LoaderCircle size={16} className="animate-spin" />
            ) : (
              <Send size={16} />
            )}
          </Button>
        </div>

        {body.length > 0 ? (
          <div className="flex items-center justify-between px-1 text-[10px] text-ledger-muted">
            <span>Be respectful &amp; describe the campus spot clearly.</span>
            <span className="font-mono tabular-nums">
              {body.length}/{COMMENT_MAX_LENGTH}
            </span>
          </div>
        ) : null}
      </form>
    );

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t.community.comments}
      subtitle={post?.title}
      headerExtra={
        post && post.likeCount > 0 && onOpenLikes ? (
          <button
            type="button"
            onClick={() => onOpenLikes(post)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ledger-border bg-ledger-recessed px-2 py-0.5 text-[11px] font-semibold text-ledger-ink transition hover:border-ledger-crimson/40 hover:text-ledger-crimson active:scale-95"
            aria-label={`View ${post.likeCount} likes`}
          >
            <Heart size={11} className="fill-ledger-crimson text-ledger-crimson" />
            <span className="font-mono tabular-nums">{post.likeCount}</span>
          </button>
        ) : null
      }
      footer={composerFooter}
    >
      <div className="space-y-3">
        {/* Facebook-style Reactions Summary Bar */}
        {post && post.likeCount > 0 && onOpenLikes ? (
          <button
            type="button"
            onClick={() => onOpenLikes(post)}
            className="flex w-full items-center justify-between rounded-xl border border-ledger-border/70 bg-ledger-recessed/60 px-3 py-2 text-left transition hover:bg-ledger-recessed active:scale-[0.99]"
          >
            <span className="flex items-center gap-2 text-xs font-semibold text-ledger-ink">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ledger-crimson/15 text-ledger-crimson">
                <Heart size={11} className="fill-ledger-crimson" />
              </span>
              <span>
                {post.likeCount}{" "}
                {post.likeCount === 1 ? "person liked" : "people liked"} this post
              </span>
            </span>
            <ChevronRight size={15} className="text-ledger-muted" />
          </button>
        ) : null}

        {/* Sort Controls */}
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs font-semibold tabular-nums text-ledger-muted">
            {post?.commentCount ?? 0}{" "}
            {(post?.commentCount ?? 0) === 1 ? "comment" : "comments"}
          </span>
          <div className="flex gap-1 rounded-xl border border-ledger-border bg-ledger-recessed p-0.5">
            {(["newest", "top"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setSort(mode)}
                className={`min-h-[28px] rounded-lg px-2.5 text-[11px] font-bold transition ${
                  sort === mode
                    ? "bg-ledger-surface text-ledger-ink shadow-sm"
                    : "text-ledger-muted hover:text-ledger-ink"
                }`}
              >
                {mode === "newest" ? "Newest" : "Top"}
              </button>
            ))}
          </div>
        </div>

        {/* Comment Thread */}
        {loading ? (
          <div className="space-y-3 py-2">
            <SkeletonBlock className="h-16 w-full rounded-2xl" />
            <SkeletonBlock className="h-16 w-full rounded-2xl" />
            <SkeletonBlock className="h-16 w-3/4 rounded-2xl" />
          </div>
        ) : comments.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl bg-ledger-recessed/70 px-4 py-10 text-center">
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-ledger-surface text-ledger-muted shadow-sm">
              <MessageCircle size={18} aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-ledger-ink">
              {t.community.noComments}
            </p>
            <p className="mt-0.5 text-xs text-ledger-muted">
              {lang === "bn"
                ? "এই পরিচ্ছন্নতা রিপোর্ট সম্পর্কে আপডেট বা মন্তব্য লিখুন।"
                : "Share a quick update or note about this cleanup spot below."}
            </p>
          </div>
        ) : (
          <div className="space-y-3.5 pb-1">
            {comments.map((comment) => (
              <CommentItem
                key={comment.id}
                comment={comment}
                viewerId={viewerId}
                postAuthorId={post?.reporterId}
                isSuspended={isSuspended || isCommentBanned}
                onReply={(c) => {
                  setReplyTo(c);
                  inputRef.current?.focus();
                }}
                onEdit={handleEditComment}
                onDelete={handleDeleteComment}
                onToggleLike={handleToggleCommentLike}
                onReport={onReportComment}
              />
            ))}

            {nextCursor ? (
              <Button
                variant="secondary"
                size="small"
                className="w-full"
                disabled={loadingMore}
                onClick={() => void loadComments(nextCursor)}
              >
                {loadingMore ? (
                  <>
                    <LoaderCircle size={14} className="animate-spin" /> Loading...
                  </>
                ) : (
                  "Load more comments"
                )}
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
