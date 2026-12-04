"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { CommentSheet } from "@/components/community/CommentSheet";
import {
  FeedFilters,
  type CommunityFeedSort,
  type FeedStatusFilter,
} from "@/components/community/FeedFilters";
import { FeedPostCard } from "@/components/community/FeedPostCard";
import { FeedSkeleton } from "@/components/community/FeedSkeleton";
import { LikesSheet } from "@/components/community/LikesSheet";
import { ReportSheet } from "@/components/community/ReportSheet";
import { useLanguage } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { ImageLightbox } from "@/components/ui/image-lightbox";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { useForegroundPolling } from "@/lib/use-polling";
import { isSignalOnlyEvent, useRealtimeEvents } from "@/lib/use-realtime";
import type { UserRole } from "@/types/auth";
import type { CampusZoneItem, IssueCategory } from "@/types/campus";
import type {
  CommunityCommentItem,
  CommunityPostItem,
  ReportTargetType,
} from "@/types/community";

interface CommunityFeedProps {
  zones: CampusZoneItem[];
  viewerId: string;
  viewerRole: UserRole;
  isApprovedStaff?: boolean;
  isSuspended?: boolean;
  commentBannedUntil?: string | null;
  refreshSignal?: number;
  onReportUpdated?: () => void;
}

export function CommunityFeed({
  zones,
  viewerId,
  viewerRole,
  isApprovedStaff = false,
  isSuspended = false,
  commentBannedUntil = null,
  refreshSignal = 0,
  onReportUpdated,
}: CommunityFeedProps) {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();

  const [posts, setPosts] = useState<CommunityPostItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [zoneId, setZoneId] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<FeedStatusFilter>("ALL");
  const [category, setCategory] = useState<IssueCategory | "ALL">("ALL");
  const [sort, setSort] = useState<CommunityFeedSort>("newest");
  const [query, setQuery] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);

  const [acceptBusyId, setAcceptBusyId] = useState<string | null>(null);
  const [cancelBusyId, setCancelBusyId] = useState<string | null>(null);
  const [activeCommentPost, setActiveCommentPost] =
    useState<CommunityPostItem | null>(null);
  const [activeLikesPost, setActiveLikesPost] =
    useState<CommunityPostItem | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    label: string;
  } | null>(null);
  const [lightboxData, setLightboxData] = useState<{
    images: string[];
    index: number;
    title: string;
  } | null>(null);

  const fetchFeed = useCallback(
    async (cursor?: string, silent = false) => {
      if (cursor) setLoadingMore(true);
      else if (!silent) setLoading(true);

      try {
        const params = new URLSearchParams({
          sort,
          limit: "12",
        });
        if (zoneId !== "ALL") params.set("zoneId", zoneId);
        if (statusFilter !== "ALL") params.set("status", statusFilter);
        if (category !== "ALL") params.set("category", category);
        if (query.trim()) params.set("q", query.trim());
        if (savedOnly) params.set("saved", "true");
        if (cursor) params.set("cursor", cursor);

        const { response, result } = await apiFetch<{
          posts: CommunityPostItem[];
          nextCursor: string | null;
        }>(`/api/community/posts?${params.toString()}`);

        if (response.ok && result.success && result.data) {
          const incoming = result.data.posts;
          setPosts((prev) => {
            if (cursor) {
              const seen = new Set(prev.map((p) => p.id));
              return [...prev, ...incoming.filter((p) => !seen.has(p.id))];
            }
            return incoming;
          });
          setNextCursor(result.data.nextCursor);
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [zoneId, statusFilter, category, sort, query, savedOnly],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchFeed();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchFeed, refreshSignal]);

  const sseConnected = useRealtimeEvents((event) => {
    if (isSignalOnlyEvent(event)) {
      void fetchFeed(undefined, true);
      return;
    }
    if (event.type === "community:post_liked") {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === event.payload.postId
            ? {
                ...p,
                likeCount: event.payload.likeCount,
                viewerHasLiked:
                  event.payload.actorId === viewerId
                    ? event.payload.liked
                    : p.viewerHasLiked,
              }
            : p,
        ),
      );
    } else if (
      event.type === "community:post_commented" ||
      event.type === "community:comment_deleted"
    ) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === event.payload.postId
            ? { ...p, commentCount: event.payload.commentCount }
            : p,
        ),
      );
    } else if (
      event.type === "community:post_created" ||
      event.type === "community:post_updated" ||
      event.type === "cleaning:report_accepted" ||
      event.type === "cleaning:report_completed" ||
      event.type === "cleaning:report_reopened"
    ) {
      void fetchFeed(undefined, true);
    }
  }, true);

  useForegroundPolling(
    () => fetchFeed(undefined, true),
    sseConnected ? 25_000 : 6_000,
    true,
  );

  const handleToggleLike = async (target: CommunityPostItem) => {
    const prev = target;
    const nextLiked = !target.viewerHasLiked;
    setPosts((curr) =>
      curr.map((p) =>
        p.id === target.id
          ? {
              ...p,
              viewerHasLiked: nextLiked,
              likeCount: Math.max(0, p.likeCount + (nextLiked ? 1 : -1)),
            }
          : p,
      ),
    );
    try {
      const { response, result } = await apiFetch<{
        liked: boolean;
        likeCount: number;
      }>(`/api/community/posts/${target.id}/like`, { method: "POST" });
      if (!response.ok || !result.success || !result.data) throw new Error();
      setPosts((curr) =>
        curr.map((p) =>
          p.id === target.id && result.data
            ? {
                ...p,
                viewerHasLiked: result.data.liked,
                likeCount: result.data.likeCount,
              }
            : p,
        ),
      );
    } catch {
      setPosts((curr) => curr.map((p) => (p.id === target.id ? prev : p)));
      showToast({ title: "Unable to update upvote.", tone: "danger" });
    }
  };

  const handleToggleSave = async (target: CommunityPostItem) => {
    const prev = target;
    setPosts((curr) =>
      curr.map((p) =>
        p.id === target.id ? { ...p, viewerHasSaved: !p.viewerHasSaved } : p,
      ),
    );
    try {
      const { response, result } = await apiFetch<{ saved: boolean }>(
        `/api/community/posts/${target.id}/save`,
        { method: "POST" },
      );
      if (!response.ok || !result.success || !result.data) throw new Error();
      if (savedOnly && !result.data.saved) {
        setPosts((curr) => curr.filter((p) => p.id !== target.id));
      }
      showToast({
        title: result.data.saved
          ? lang === "bn"
            ? "বুকমার্কে সংরক্ষিত হয়েছে"
            : "Saved to bookmarks"
          : lang === "bn"
            ? "বুকমার্ক সরানো হয়েছে"
            : "Removed from saved",
      });
    } catch {
      setPosts((curr) => curr.map((p) => (p.id === target.id ? prev : p)));
      showToast({ title: "Unable to update bookmark.", tone: "danger" });
    }
  };

  const handleShare = async (target: CommunityPostItem) => {
    const shareUrl = `${window.location.origin}/community/posts/${target.id}`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: target.title, url: shareUrl });
        return;
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
    }
    await navigator.clipboard?.writeText(shareUrl);
    showToast({ title: lang === "bn" ? "লিংক কপি হয়েছে" : "Link copied" });
  };

  const handleAcceptReport = async (target: CommunityPostItem) => {
    setAcceptBusyId(target.id);
    try {
      const { response, result } = await apiFetch<{ report: unknown }>(
        `/api/reports/${target.id}/accept`,
        { method: "POST" },
      );
      if (!response.ok || !result.success) {
        showToast({
          title: result.error?.message ?? "Unable to accept task.",
          tone: "danger",
        });
        return;
      }
      showToast({
        title:
          lang === "bn"
            ? "কাজ গ্রহণ করা হয়েছে"
            : "Cleanup task accepted — now in My Tasks",
        tone: "success",
      });
      await fetchFeed(undefined, true);
      onReportUpdated?.();
    } finally {
      setAcceptBusyId(null);
    }
  };

  const handleCancelPost = async (target: CommunityPostItem) => {
    setCancelBusyId(target.id);
    try {
      const { response, result } = await apiFetch(`/api/reports/${target.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "CANCELLED" }),
      });
      if (!response.ok || !result.success) {
        showToast({
          title: result.error?.message ?? "Unable to cancel report.",
          tone: "danger",
        });
        return;
      }
      showToast({
        title: lang === "bn" ? "রিপোর্ট বাতিল করা হয়েছে" : "Report cancelled",
        tone: "ochre",
      });
      setPosts((curr) => curr.filter((p) => p.id !== target.id));
      onReportUpdated?.();
    } finally {
      setCancelBusyId(null);
    }
  };

  return (
    <div className="space-y-3.5">
      <FeedFilters
        zones={zones}
        zoneId={zoneId}
        onZoneChange={setZoneId}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        category={category}
        onCategoryChange={setCategory}
        sort={sort}
        onSortChange={setSort}
        query={query}
        onQueryChange={setQuery}
        savedOnly={savedOnly}
        onSavedOnlyChange={setSavedOnly}
      />

      {loading ? (
        <FeedSkeleton />
      ) : posts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-ledger-border bg-ledger-surface px-4 py-10 text-center">
          <p className="text-sm font-bold text-ledger-ink">
            {lang === "bn" ? "কোনো রিপোর্ট পাওয়া যায়নি" : "No campus reports yet"}
          </p>
          <p className="mt-1 text-xs text-ledger-secondary">
            {lang === "bn"
              ? "ফিল্টার পরিবর্তন করুন অথবা নতুন রিপোর্ট যোগ করুন।"
              : "Try another zone/filter or submit a new report."}
          </p>
          {(zoneId !== "ALL" ||
            statusFilter !== "ALL" ||
            category !== "ALL" ||
            query ||
            savedOnly) && (
            <Button
              size="small"
              variant="secondary"
              className="mt-4"
              onClick={() => {
                setZoneId("ALL");
                setStatusFilter("ALL");
                setCategory("ALL");
                setQuery("");
                setSavedOnly(false);
              }}
            >
              <RefreshCw size={13} />
              {lang === "bn" ? "ফিল্টার রিসেট" : "Reset filters"}
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {posts.map((post) => (
            <FeedPostCard
              key={post.id}
              post={post}
              viewerId={viewerId}
              viewerRole={viewerRole}
              isApprovedStaff={isApprovedStaff}
              isSuspended={isSuspended}
              onToggleLike={(p) => void handleToggleLike(p)}
              onToggleSave={(p) => void handleToggleSave(p)}
              onOpenComments={(p) => setActiveCommentPost(p)}
              onOpenLikes={(p) => setActiveLikesPost(p)}
              onShare={(p) => void handleShare(p)}
              onReportPost={(p) =>
                setReportTarget({
                  targetType: "POST",
                  targetId: p.id,
                  label: p.title,
                })
              }
              onInspectPhotos={(images, index, title) =>
                setLightboxData({ images, index, title })
              }
              onAcceptReport={
                viewerRole === "STAFF" && isApprovedStaff
                  ? (p) => void handleAcceptReport(p)
                  : undefined
              }
              acceptBusy={acceptBusyId === post.id}
              onCancelPost={(p) => void handleCancelPost(p)}
              cancelBusy={cancelBusyId === post.id}
            />
          ))}

          {nextCursor ? (
            <div className="flex justify-center pt-1">
              <Button
                variant="secondary"
                disabled={loadingMore}
                onClick={() => void fetchFeed(nextCursor)}
              >
                {loadingMore
                  ? t.common.loading
                  : lang === "bn"
                    ? "আরও দেখুন"
                    : "Load more"}
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <ImageLightbox
        images={lightboxData?.images ?? []}
        initialIndex={lightboxData ? lightboxData.index : null}
        altPrefix={lightboxData?.title ?? "Campus cleaning issue"}
        onClose={() => setLightboxData(null)}
      />

      <CommentSheet
        open={Boolean(activeCommentPost)}
        post={activeCommentPost}
        viewerId={viewerId}
        isSuspended={isSuspended}
        commentBannedUntil={commentBannedUntil}
        onClose={() => setActiveCommentPost(null)}
        onCommentCountChange={(postId, nextCount) => {
          setPosts((curr) =>
            curr.map((p) =>
              p.id === postId ? { ...p, commentCount: nextCount } : p,
            ),
          );
          setActiveCommentPost((curr) =>
            curr && curr.id === postId
              ? { ...curr, commentCount: nextCount }
              : curr,
          );
        }}
        onReportComment={(comment: CommunityCommentItem) =>
          setReportTarget({
            targetType: "COMMENT",
            targetId: comment.id,
            label: comment.body.slice(0, 60),
          })
        }
        onOpenLikes={(p) => setActiveLikesPost(p)}
      />

      <LikesSheet
        open={Boolean(activeLikesPost)}
        post={activeLikesPost}
        viewerId={viewerId}
        onClose={() => setActiveLikesPost(null)}
      />

      <ReportSheet
        open={Boolean(reportTarget)}
        target={reportTarget}
        onClose={() => setReportTarget(null)}
      />
    </div>
  );
}
