"use client";

import { BadgeCheck, Heart } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/community/Avatar";
import { useLanguage } from "@/components/i18n/language-provider";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { SkeletonBlock } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/community-config";
import { useRealtimeEvents } from "@/lib/use-realtime";
import type { CommunityPostItem, CommunityPostLiker } from "@/types/community";

interface LikesSheetProps {
  open: boolean;
  post: CommunityPostItem | null;
  viewerId: string;
  onClose: () => void;
}

export function LikesSheet({
  open,
  post,
  viewerId,
  onClose,
}: LikesSheetProps) {
  const { lang, t } = useLanguage();
  const [likes, setLikes] = useState<CommunityPostLiker[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadLikes = useCallback(async () => {
    if (!post) return;
    setLoading(true);
    setError("");
    try {
      const { response, result } = await apiFetch<{
        likes: CommunityPostLiker[];
      }>(`/api/community/posts/${post.id}/like`);

      if (response.ok && result.success && result.data) {
        setLikes(result.data.likes);
      } else {
        setError(result.error?.message || "Unable to load likes.");
      }
    } catch {
      setError("Unable to load likes.");
    } finally {
      setLoading(false);
    }
  }, [post]);

  useEffect(() => {
    if (open && post) {
      void loadLikes();
    } else if (!open) {
      setLikes([]);
      setError("");
    }
  }, [open, post, loadLikes]);

  useRealtimeEvents(
    (event) => {
      if (
        open &&
        post &&
        event.type === "community:post_liked" &&
        event.payload.postId === post.id
      ) {
        void loadLikes();
      }
    },
    open && Boolean(post),
  );

  const count = post?.likeCount ?? likes.length;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t.community.likedByTitle}
      subtitle={
        post
          ? lang === "bn"
            ? `${count} জন লাইক দিয়েছেন`
            : `${count} ${count === 1 ? "person" : "people"} liked this post`
          : undefined
      }
    >
      <div className="min-h-[180px]">
        {loading ? (
          <div className="space-y-3 py-1">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="flex items-center gap-3">
                <SkeletonBlock className="h-9 w-9 shrink-0 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <SkeletonBlock className="h-3.5 w-32 rounded-md" />
                  <SkeletonBlock className="h-3 w-20 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <p className="py-8 text-center text-xs font-medium text-ledger-crimson">
            {error}
          </p>
        ) : likes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-ledger-recessed text-ledger-muted">
              <Heart size={20} aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-ledger-ink">No likes yet</p>
            <p className="mt-0.5 text-xs text-ledger-muted">
              Be the first to like this post.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-ledger-border/60">
            {likes.map((liker) => {
              const isViewer = liker.id === viewerId;
              return (
                <li
                  key={liker.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar
                      initials={liker.initials}
                      color={liker.avatarColor}
                      src={liker.avatarUrl}
                      size="md"
                      label={liker.displayName}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-ledger-ink">
                          {liker.displayName}
                        </span>
                        {liker.isApprovedStaff ? (
                          <BadgeCheck
                            size={13}
                            className="shrink-0 text-ledger-accentInk"
                            aria-label="Approved Cleaning Staff"
                          />
                        ) : null}
                        {isViewer ? (
                          <span className="rounded-full bg-ledger-recessed px-1.5 py-0.5 text-[10px] font-semibold text-ledger-secondary">
                            You
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] text-ledger-muted">
                    {formatRelativeTime(liker.likedAt, lang)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </BottomSheet>
  );
}
