"use client";

import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Heart,
  MessageSquare,
  MessageSquareOff,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type {
  AdminCommentRecord,
  AdminLikeRecord,
  PaginationMeta,
} from "@/components/admin/admin-types";
import { StatusBadge } from "@/components/mobile/shared-ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";

type CommunityTab = "comments" | "likes";
type CommentStatusFilter = "ALL" | "VISIBLE" | "HIDDEN" | "DELETED";
type LikeTypeFilter = "POST" | "COMMENT";

export function CommunitySection({
  refreshKey,
  onMutated,
}: {
  refreshKey: number;
  onMutated: () => void;
}) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<CommunityTab>("comments");

  // Comments state
  const [comments, setComments] = useState<AdminCommentRecord[]>([]);
  const [commentStatus, setCommentStatus] = useState<CommentStatusFilter>("ALL");
  const [commentQuery, setCommentQuery] = useState("");
  const [commentPage, setCommentPage] = useState(1);
  const [commentPagination, setCommentPagination] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [commentsLoading, setCommentsLoading] = useState(true);

  // Likes state
  const [likes, setLikes] = useState<AdminLikeRecord[]>([]);
  const [likeType, setLikeType] = useState<LikeTypeFilter>("POST");
  const [likeQuery, setLikeQuery] = useState("");
  const [likePage, setLikePage] = useState(1);
  const [likePagination, setLikePagination] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [likesLoading, setLikesLoading] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);

  const loadComments = useCallback(async () => {
    setCommentsLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(commentPage),
        limit: "20",
      });
      if (commentStatus !== "ALL") params.set("status", commentStatus);
      if (commentQuery.trim()) params.set("q", commentQuery.trim());

      const { response, result } = await apiFetch<{
        comments: AdminCommentRecord[];
        pagination: PaginationMeta;
      }>(`/api/admin/comments?${params.toString()}`);

      if (response.ok && result.success && result.data) {
        setComments(result.data.comments);
        setCommentPagination(result.data.pagination);
      }
    } finally {
      setCommentsLoading(false);
    }
  }, [commentPage, commentStatus, commentQuery]);

  const loadLikes = useCallback(async () => {
    setLikesLoading(true);
    try {
      const params = new URLSearchParams({
        type: likeType,
        page: String(likePage),
        limit: "20",
      });
      if (likeQuery.trim()) params.set("q", likeQuery.trim());

      const { response, result } = await apiFetch<{
        likes: AdminLikeRecord[];
        pagination: PaginationMeta;
      }>(`/api/admin/likes?${params.toString()}`);

      if (response.ok && result.success && result.data) {
        setLikes(result.data.likes);
        setLikePagination(result.data.pagination);
      }
    } finally {
      setLikesLoading(false);
    }
  }, [likeType, likePage, likeQuery]);

  useEffect(() => {
    if (tab === "comments") {
      void loadComments();
    } else {
      void loadLikes();
    }
  }, [tab, loadComments, loadLikes, refreshKey]);

  const handleCommentStatus = async (
    commentId: string,
    status: "VISIBLE" | "HIDDEN" | "DELETED",
  ) => {
    setBusyId(commentId);
    try {
      const { response, result } = await apiFetch(
        `/api/admin/comments/${commentId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        },
      );
      if (response.ok && result.success) {
        showToast({
          title: `Comment marked ${status.toLowerCase()}`,
          tone: status === "VISIBLE" ? "success" : "ochre",
        });
        await loadComments();
        onMutated();
      } else {
        showToast({
          title: result.error?.message ?? "Unable to update comment.",
          tone: "danger",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleHardDeleteComment = async (commentId: string) => {
    setBusyId(commentId);
    try {
      const { response, result } = await apiFetch(
        `/api/admin/comments/${commentId}`,
        { method: "DELETE" },
      );
      if (response.ok && result.success) {
        showToast({ title: "Comment permanently deleted", tone: "ochre" });
        await loadComments();
        onMutated();
      } else {
        showToast({
          title: result.error?.message ?? "Unable to delete comment.",
          tone: "danger",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleMuteAuthor = async (userId: string) => {
    setBusyId(userId);
    try {
      const { response, result } = await apiFetch(
        `/api/admin/users/${userId}/suspend`,
        {
          method: "PATCH",
          body: JSON.stringify({
            commentBanHours: 24,
            reason: "Admin comment moderation",
          }),
        },
      );
      if (response.ok && result.success) {
        showToast({ title: "Author comment-muted for 24h", tone: "ochre" });
        await loadComments();
        onMutated();
      } else {
        showToast({
          title: result.error?.message ?? "Unable to mute author.",
          tone: "danger",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveLike = async (like: AdminLikeRecord) => {
    setBusyId(like.id);
    try {
      const { response, result } = await apiFetch("/api/admin/likes", {
        method: "DELETE",
        body: JSON.stringify({ type: like.type, id: like.id }),
      });
      if (response.ok && result.success) {
        showToast({ title: "Like removed", tone: "ochre" });
        await loadLikes();
        onMutated();
      } else {
        showToast({
          title: result.error?.message ?? "Unable to remove like.",
          tone: "danger",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("comments")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === "comments"
              ? "bg-ledger-forest text-ledger-forestInk"
              : "border border-ledger-border bg-ledger-surface text-ledger-secondary hover:text-ledger-ink"
          }`}
        >
          <MessageSquare size={14} />
          Comments ({commentPagination.total})
        </button>
        <button
          type="button"
          onClick={() => setTab("likes")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === "likes"
              ? "bg-ledger-forest text-ledger-forestInk"
              : "border border-ledger-border bg-ledger-surface text-ledger-secondary hover:text-ledger-ink"
          }`}
        >
          <Heart size={14} />
          Likes
        </button>
      </div>

      {tab === "comments" ? (
        <>
          <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(["ALL", "VISIBLE", "HIDDEN", "DELETED"] as CommentStatusFilter[]).map(
                (s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setCommentStatus(s);
                      setCommentPage(1);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      commentStatus === s
                        ? "bg-ledger-forest text-ledger-forestInk"
                        : "bg-ledger-recessed text-ledger-secondary hover:text-ledger-ink"
                    }`}
                  >
                    {s === "ALL" ? "All" : s.charAt(0) + s.slice(1).toLowerCase()}
                  </button>
                ),
              )}
            </div>

            <div className="relative w-full lg:w-80">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ledger-muted"
              />
              <input
                type="search"
                value={commentQuery}
                onChange={(e) => {
                  setCommentQuery(e.target.value);
                  setCommentPage(1);
                }}
                placeholder="Search comment text, author, or post..."
                aria-label="Search comments"
                className="h-9 w-full rounded-xl border border-ledger-border bg-ledger-canvas pl-9 pr-3 text-xs text-ledger-ink placeholder:text-ledger-muted focus:border-ledger-forest focus:outline-none"
              />
            </div>
          </Card>

          {commentsLoading ? (
            <div className="h-72 rounded-xl bg-ledger-recessed" />
          ) : comments.length === 0 ? (
            <EmptyState
              title="No comments found"
              description="Try a different status filter or search query."
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-ledger-border bg-ledger-recessed text-xs font-medium text-ledger-muted">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Comment
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Author
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Post
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">
                        Control
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ledger-border">
                    {comments.map((c) => (
                      <tr
                        key={c.id}
                        className="transition hover:bg-ledger-recessed/40"
                      >
                        <td className="max-w-md px-4 py-3.5">
                          <p className="text-ledger-ink">{c.body}</p>
                          <p className="mt-1 font-mono text-[11px] text-ledger-muted">
                            {c.likeCount} likes · {c.replyCount} replies ·{" "}
                            {new Date(c.createdAt).toLocaleString("en-BD", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-ledger-ink">
                            {c.author.fullName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-ledger-muted">
                            {c.author.phone} · {c.author.role}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-ledger-ink">
                            {c.post.title}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={c.status} />
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {c.status !== "VISIBLE" ? (
                              <Button
                                size="small"
                                variant="secondary"
                                className="min-h-[32px] px-2 text-xs"
                                disabled={busyId === c.id}
                                onClick={() =>
                                  void handleCommentStatus(c.id, "VISIBLE")
                                }
                              >
                                <Eye size={12} />
                                Restore
                              </Button>
                            ) : (
                              <Button
                                size="small"
                                variant="secondary"
                                className="min-h-[32px] px-2 text-xs"
                                disabled={busyId === c.id}
                                onClick={() =>
                                  void handleCommentStatus(c.id, "HIDDEN")
                                }
                              >
                                <EyeOff size={12} />
                                Hide
                              </Button>
                            )}
                            <Button
                              size="small"
                              variant="secondary"
                              className="min-h-[32px] px-2 text-xs"
                              disabled={busyId === c.author.id}
                              onClick={() => void handleMuteAuthor(c.author.id)}
                              title="Mute author comments for 24h"
                            >
                              <MessageSquareOff size={12} />
                              Mute 24h
                            </Button>
                            <Button
                              size="small"
                              variant="danger"
                              className="min-h-[32px] px-2 text-xs"
                              disabled={busyId === c.id}
                              onClick={() => void handleHardDeleteComment(c.id)}
                            >
                              <Trash2 size={12} />
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {commentPagination.totalPages > 1 ? (
                <div className="flex items-center justify-between border-t border-ledger-border px-4 py-3 text-xs text-ledger-muted">
                  <span className="font-mono tabular-nums">
                    Page {commentPagination.page} of{" "}
                    {commentPagination.totalPages} ({commentPagination.total}{" "}
                    comments)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="small"
                      variant="secondary"
                      disabled={commentPage <= 1}
                      onClick={() => setCommentPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft size={14} />
                      Prev
                    </Button>
                    <Button
                      size="small"
                      variant="secondary"
                      disabled={commentPage >= commentPagination.totalPages}
                      onClick={() =>
                        setCommentPage((p) =>
                          Math.min(commentPagination.totalPages, p + 1),
                        )
                      }
                    >
                      Next
                      <ChevronRight size={14} />
                    </Button>
                  </div>
                </div>
              ) : null}
            </Card>
          )}
        </>
      ) : (
        <>
          <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(["POST", "COMMENT"] as LikeTypeFilter[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setLikeType(t);
                    setLikePage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    likeType === t
                      ? "bg-ledger-forest text-ledger-forestInk"
                      : "bg-ledger-recessed text-ledger-secondary hover:text-ledger-ink"
                  }`}
                >
                  {t === "POST" ? "Post Likes" : "Comment Likes"}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-80">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ledger-muted"
              />
              <input
                type="search"
                value={likeQuery}
                onChange={(e) => {
                  setLikeQuery(e.target.value);
                  setLikePage(1);
                }}
                placeholder="Search user or target..."
                aria-label="Search likes"
                className="h-9 w-full rounded-xl border border-ledger-border bg-ledger-canvas pl-9 pr-3 text-xs text-ledger-ink placeholder:text-ledger-muted focus:border-ledger-forest focus:outline-none"
              />
            </div>
          </Card>

          {likesLoading ? (
            <div className="h-72 rounded-xl bg-ledger-recessed" />
          ) : likes.length === 0 ? (
            <EmptyState
              title="No likes found"
              description="Post and comment likes will appear here."
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-ledger-border bg-ledger-recessed text-xs font-medium text-ledger-muted">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">
                        User
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Target ({likeType === "POST" ? "Post" : "Comment"})
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Date
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">
                        Control
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ledger-border">
                    {likes.map((l) => (
                      <tr
                        key={l.id}
                        className="transition hover:bg-ledger-recessed/40"
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-ledger-ink">
                            {l.user.fullName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-ledger-muted">
                            {l.user.phone} · {l.user.role}
                          </p>
                        </td>
                        <td className="max-w-md px-4 py-3.5 text-ledger-ink">
                          {l.target.label}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[11px] text-ledger-muted">
                          {new Date(l.createdAt).toLocaleString("en-BD", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Button
                            size="small"
                            variant="danger"
                            className="min-h-[32px] px-2.5 text-xs"
                            disabled={busyId === l.id}
                            onClick={() => void handleRemoveLike(l)}
                          >
                            <Trash2 size={12} />
                            Remove
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {likePagination.totalPages > 1 ? (
                <div className="flex items-center justify-between border-t border-ledger-border px-4 py-3 text-xs text-ledger-muted">
                  <span className="font-mono tabular-nums">
                    Page {likePagination.page} of {likePagination.totalPages} (
                    {likePagination.total} likes)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="small"
                      variant="secondary"
                      disabled={likePage <= 1}
                      onClick={() => setLikePage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft size={14} />
                      Prev
                    </Button>
                    <Button
                      size="small"
                      variant="secondary"
                      disabled={likePage >= likePagination.totalPages}
                      onClick={() =>
                        setLikePage((p) =>
                          Math.min(likePagination.totalPages, p + 1),
                        )
                      }
                    >
                      Next
                      <ChevronRight size={14} />
                    </Button>
                  </div>
                </div>
              ) : null}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
