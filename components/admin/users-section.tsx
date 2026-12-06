"use client";

import {
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  MessageSquareOff,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/mobile/shared-ui";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { ISSUE_CATEGORY_META } from "@/lib/constants";
import type {
  AdminUserDetail,
  AdminUserRecord,
  PaginationMeta,
} from "@/components/admin/admin-types";
import type { UserRole } from "@/types/auth";

type RoleFilter = "ALL" | UserRole;
type StatusFilter = "ALL" | "ACTIVE" | "SUSPENDED" | "MUTED";
type DetailTab = "profile" | "posts" | "comments" | "activity";

export function UsersSection({
  refreshKey,
  onUserMutated,
}: {
  refreshKey: number;
  onUserMutated?: () => void;
}) {
  const { showToast } = useToast();
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1,
  });
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Detail modal state
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userDetail, setUserDetail] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<DetailTab>("profile");
  const [editForm, setEditForm] = useState<{
    fullName: string;
    departmentOrHall: string;
    role: UserRole;
  }>({ fullName: "", departmentOrHall: "", role: "MEMBER" });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "15",
      });
      if (roleFilter !== "ALL") params.set("role", roleFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (query.trim()) params.set("q", query.trim());

      const { response, result } = await apiFetch<{
        users: AdminUserRecord[];
        pagination: PaginationMeta;
      }>(`/api/admin/users?${params.toString()}`);

      if (response.ok && result.success && result.data) {
        setUsers(result.data.users);
        setPagination(result.data.pagination);
      }
    } finally {
      setLoading(false);
    }
  }, [page, roleFilter, statusFilter, query]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers, refreshKey]);

  const loadUserDetail = useCallback(async (userId: string) => {
    setDetailLoading(true);
    try {
      const { response, result } = await apiFetch<{ user: AdminUserDetail }>(
        `/api/admin/users/${userId}`,
      );
      if (response.ok && result.success && result.data) {
        const u = result.data.user;
        setUserDetail(u);
        setEditForm({
          fullName: u.fullName,
          departmentOrHall: u.departmentOrHall,
          role: u.role,
        });
      }
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selectedUserId && !dialog.open) {
      dialog.showModal();
      void loadUserDetail(selectedUserId);
    } else if (!selectedUserId && dialog.open) {
      dialog.close();
      setUserDetail(null);
      setConfirmDelete(false);
      setDetailTab("profile");
    }
  }, [selectedUserId, loadUserDetail]);

  const handleToggleSuspend = async (u: { id: string; isSuspended?: boolean }) => {
    setBusyId(u.id);
    try {
      const nextSuspended = !u.isSuspended;
      const { response, result } = await apiFetch(
        `/api/admin/users/${u.id}/suspend`,
        {
          method: "PATCH",
          body: JSON.stringify({ isSuspended: nextSuspended }),
        },
      );
      if (response.ok && result.success) {
        showToast({
          title: nextSuspended ? "User suspended" : "User unsuspended",
          tone: nextSuspended ? "ochre" : "success",
        });
        await loadUsers();
        if (selectedUserId === u.id) await loadUserDetail(u.id);
        onUserMutated?.();
      } else {
        showToast({
          title: result.error?.message ?? "Unable to update user.",
          tone: "danger",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveProfile = async () => {
    if (!userDetail) return;
    setBusyId(userDetail.id);
    try {
      const { response, result } = await apiFetch(
        `/api/admin/users/${userDetail.id}`,
        {
          method: "PATCH",
          body: JSON.stringify(editForm),
        },
      );
      if (response.ok && result.success) {
        showToast({ title: "User profile updated", tone: "success" });
        await loadUsers();
        await loadUserDetail(userDetail.id);
        onUserMutated?.();
      } else {
        showToast({
          title: result.error?.message ?? "Unable to update user.",
          tone: "danger",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCommentMute = async (hours: number | null) => {
    if (!userDetail) return;
    setBusyId(userDetail.id);
    try {
      const { response, result } = await apiFetch(
        `/api/admin/users/${userDetail.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ commentBanHours: hours ?? 0 }),
        },
      );
      if (response.ok && result.success) {
        showToast({
          title: hours ? `Comments muted for ${hours}h` : "Comment mute cleared",
          tone: hours ? "ochre" : "success",
        });
        await loadUsers();
        await loadUserDetail(userDetail.id);
        onUserMutated?.();
      } else {
        showToast({
          title: result.error?.message ?? "Unable to update mute.",
          tone: "danger",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async () => {
    if (!userDetail) return;
    setBusyId(userDetail.id);
    try {
      const { response, result } = await apiFetch(
        `/api/admin/users/${userDetail.id}`,
        { method: "DELETE" },
      );
      if (response.ok && result.success) {
        showToast({ title: "User permanently deleted", tone: "ochre" });
        setSelectedUserId(null);
        await loadUsers();
        onUserMutated?.();
      } else {
        showToast({
          title: result.error?.message ?? "Unable to delete user.",
          tone: "danger",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleModerateComment = async (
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
      if (response.ok && result.success && selectedUserId) {
        showToast({ title: `Comment marked ${status.toLowerCase()}` });
        await loadUserDetail(selectedUserId);
        onUserMutated?.();
      } else if (!result.success) {
        showToast({
          title: result.error?.message ?? "Unable to moderate comment.",
          tone: "danger",
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const isMuted = (until?: string | null) =>
    Boolean(until && new Date(until).getTime() > Date.now());

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(["ALL", "MEMBER", "STAFF", "ADMIN"] as RoleFilter[]).map(
              (role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => {
                    setRoleFilter(role);
                    setPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    roleFilter === role
                      ? "bg-ledger-forest text-ledger-forestInk"
                      : "bg-ledger-recessed text-ledger-secondary hover:text-ledger-ink"
                  }`}
                >
                  {role === "ALL"
                    ? "All Roles"
                    : role.charAt(0) + role.slice(1).toLowerCase()}
                </button>
              ),
            )}
          </div>

          <select
            aria-label="Filter by account status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as StatusFilter);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-xs font-medium text-ledger-ink focus:border-ledger-forest focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="MUTED">Comment-Muted</option>
          </select>
        </div>

        <div className="relative w-full lg:w-80">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ledger-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, phone, email, hall/dept..."
            aria-label="Search users"
            className="h-9 w-full rounded-xl border border-ledger-border bg-ledger-canvas pl-9 pr-3 text-xs text-ledger-ink placeholder:text-ledger-muted focus:border-ledger-forest focus:outline-none"
          />
        </div>
      </Card>

      {loading ? (
        <div className="h-72 rounded-xl bg-ledger-recessed" />
      ) : users.length === 0 ? (
        <EmptyState
          title="No users found"
          description="Try a different filter or search."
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
                    Contact
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Role & Status
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Activity
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Rating
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Joined
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Control
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ledger-border">
                {users.map((u) => (
                  <tr
                    key={u.id}
                    className="transition hover:bg-ledger-recessed/40"
                  >
                    <td className="px-4 py-3.5">
                      <p className="text-sm font-bold text-ledger-ink">
                        {u.fullName}
                      </p>
                      {u.staffProfile?.employeeCode ? (
                        <p className="mt-0.5 font-mono text-[11px] text-ledger-secondary">
                          {u.staffProfile.employeeCode} · {u.staffProfile.shift}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-mono text-xs tabular-nums text-ledger-ink">
                        {u.phone}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ledger-muted">
                        {u.email} · {u.departmentOrHall}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={u.role} />
                        {u.staffProfile ? (
                          <StatusBadge status={u.staffProfile.verificationStatus} />
                        ) : null}
                        {u.isSuspended ? (
                          <span className="rounded-full bg-ledger-crimson/15 px-2 py-0.5 text-[10px] font-bold text-ledger-crimson">
                            SUSPENDED
                          </span>
                        ) : null}
                        {isMuted(u.commentBannedUntil) ? (
                          <span className="rounded-full bg-ledger-ochre/15 px-2 py-0.5 text-[10px] font-bold text-ledger-ochre">
                            MUTED
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] tabular-nums text-ledger-secondary">
                      <div>
                        {u.role === "MEMBER" ? (
                          <span>{u._count.reportedIssues} reports</span>
                        ) : u.role === "STAFF" ? (
                          <span>{u._count.assignedCleanups} cleanups</span>
                        ) : (
                          <span>Admin</span>
                        )}
                        {u._count.postComments !== undefined ? (
                          <span className="ml-2">
                            · {u._count.postComments} cmts
                          </span>
                        ) : null}
                        {u._count.postLikes !== undefined ? (
                          <span className="ml-2">
                            · {u._count.postLikes} upvotes
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {u.ratingCount > 0 ? (
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-ledger-ochre">
                          <Star size={12} className="fill-current" />
                          {u.ratingAvg.toFixed(1)} ({u.ratingCount})
                        </span>
                      ) : (
                        <span className="text-ledger-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] tabular-nums text-ledger-muted">
                      {new Date(u.createdAt).toLocaleDateString("en-BD")}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          size="small"
                          variant="secondary"
                          className="min-h-[34px] px-2.5 text-xs"
                          onClick={() => setSelectedUserId(u.id)}
                        >
                          <Eye size={13} />
                          Manage
                        </Button>
                        {u.role !== "ADMIN" ? (
                          <Button
                            size="small"
                            variant={u.isSuspended ? "secondary" : "danger"}
                            className="min-h-[34px] px-2.5 text-xs"
                            disabled={busyId === u.id}
                            onClick={() => void handleToggleSuspend(u)}
                          >
                            {u.isSuspended ? (
                              <>
                                <CheckCircle2 size={13} />
                                Unsuspend
                              </>
                            ) : (
                              <>
                                <Ban size={13} />
                                Suspend
                              </>
                            )}
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-ledger-border px-4 py-3 text-xs text-ledger-muted">
              <span className="font-mono tabular-nums">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} users)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="small"
                  variant="secondary"
                  className="min-h-[36px] px-2.5 text-xs"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} />
                  Prev
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  className="min-h-[36px] px-2.5 text-xs"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                >
                  Next
                  <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
      )}

      <dialog
        ref={dialogRef}
        onClose={() => setSelectedUserId(null)}
        className="w-[min(780px,calc(100%-24px))] rounded-2xl border border-ledger-border bg-ledger-surface p-0 text-ledger-ink shadow-xl backdrop:bg-black/55"
      >
        {detailLoading || !userDetail ? (
          <div className="flex h-64 items-center justify-center p-6 text-xs text-ledger-muted">
            Loading user data...
          </div>
        ) : (
          <div className="flex max-h-[85vh] flex-col">
            <div className="flex items-start justify-between gap-4 border-b border-ledger-border px-5 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-ledger-ink">
                    {userDetail.fullName}
                  </h3>
                  <StatusBadge status={userDetail.role} />
                  {userDetail.isSuspended ? (
                    <span className="rounded-full bg-ledger-crimson/15 px-2 py-0.5 text-[10px] font-bold text-ledger-crimson">
                      SUSPENDED
                    </span>
                  ) : null}
                  {isMuted(userDetail.commentBannedUntil) ? (
                    <span className="rounded-full bg-ledger-ochre/15 px-2 py-0.5 text-[10px] font-bold text-ledger-ochre">
                      COMMENT MUTED
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 font-mono text-xs text-ledger-muted">
                  {userDetail.phone} · {userDetail.email} · {userDetail.departmentOrHall}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ledger-muted hover:bg-ledger-recessed hover:text-ledger-ink"
                aria-label="Close user modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex gap-1 border-b border-ledger-border bg-ledger-recessed/50 px-5 py-2">
              {(
                [
                  { id: "profile", label: "Profile & Controls" },
                  {
                    id: "posts",
                    label: `Reports (${userDetail.counts.reportedIssues})`,
                  },
                  {
                    id: "comments",
                    label: `Comments (${userDetail.counts.postComments})`,
                  },
                  {
                    id: "activity",
                    label: `Cleanups & Upvotes (${userDetail.counts.assignedCleanups + userDetail.counts.postLikes})`,
                  },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDetailTab(t.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    detailTab === t.id
                      ? "bg-ledger-forest text-ledger-forestInk"
                      : "text-ledger-secondary hover:bg-ledger-recessed hover:text-ledger-ink"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="overflow-y-auto p-5 text-xs">
              {detailTab === "profile" ? (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {[
                      { label: "Reports", val: userDetail.counts.reportedIssues },
                      { label: "Cleanups", val: userDetail.counts.assignedCleanups },
                      { label: "Comments", val: userDetail.counts.postComments },
                      {
                        label: "Upvotes",
                        val:
                          userDetail.counts.postLikes +
                          userDetail.counts.commentLikes,
                      },
                      { label: "Saved", val: userDetail.counts.postSaves },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-xl bg-ledger-recessed p-3"
                      >
                        <p className="text-[11px] text-ledger-muted">
                          {stat.label}
                        </p>
                        <p className="mt-1 font-mono text-base font-bold tabular-nums text-ledger-ink">
                          {stat.val}
                        </p>
                      </div>
                    ))}
                  </div>

                  {userDetail.staffProfile ? (
                    <div className="rounded-xl border border-ledger-border bg-ledger-recessed/50 p-3.5">
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-ledger-ink">
                          Cleaning Staff{" "}
                          {userDetail.staffProfile.employeeCode
                            ? `(${userDetail.staffProfile.employeeCode})`
                            : ""}
                        </p>
                        <StatusBadge
                          status={userDetail.staffProfile.verificationStatus}
                        />
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-ledger-muted">
                        Shift: {userDetail.staffProfile.shift} · Assigned zones:{" "}
                        {userDetail.staffProfile.assignedZoneIds.length}
                      </p>
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-ledger-secondary">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={editForm.fullName}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, fullName: e.target.value }))
                        }
                        className="h-9 w-full rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-xs text-ledger-ink focus:border-ledger-forest focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-ledger-secondary">
                        Department / Hall
                      </label>
                      <input
                        type="text"
                        value={editForm.departmentOrHall}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            departmentOrHall: e.target.value,
                          }))
                        }
                        className="h-9 w-full rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-xs text-ledger-ink focus:border-ledger-forest focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-ledger-secondary">
                        Role
                      </label>
                      <select
                        value={editForm.role}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            role: e.target.value as AdminUserDetail["role"],
                          }))
                        }
                        className="h-9 w-full rounded-xl border border-ledger-border bg-ledger-canvas px-3 text-xs text-ledger-ink focus:border-ledger-forest focus:outline-none"
                      >
                        <option value="MEMBER">MEMBER</option>
                        <option value="STAFF">STAFF</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button
                      size="small"
                      disabled={busyId === userDetail.id}
                      onClick={() => void handleSaveProfile()}
                    >
                      Save Profile Changes
                    </Button>
                  </div>

                  <div className="space-y-3 rounded-xl border border-ledger-border p-4">
                    <p className="font-semibold text-ledger-ink">
                      Moderation & Restrictions
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="small"
                        variant="secondary"
                        disabled={busyId === userDetail.id}
                        onClick={() => void handleCommentMute(24)}
                      >
                        <MessageSquareOff size={13} />
                        Mute Comments 24h
                      </Button>
                      <Button
                        size="small"
                        variant="secondary"
                        disabled={busyId === userDetail.id}
                        onClick={() => void handleCommentMute(24 * 7)}
                      >
                        Mute 7d
                      </Button>
                      <Button
                        size="small"
                        variant="secondary"
                        disabled={busyId === userDetail.id}
                        onClick={() => void handleCommentMute(24 * 30)}
                      >
                        Mute 30d
                      </Button>
                      {isMuted(userDetail.commentBannedUntil) ? (
                        <Button
                          size="small"
                          variant="secondary"
                          disabled={busyId === userDetail.id}
                          onClick={() => void handleCommentMute(null)}
                        >
                          Clear Comment Mute
                        </Button>
                      ) : null}
                      {userDetail.role !== "ADMIN" ? (
                        <Button
                          size="small"
                          variant={
                            userDetail.isSuspended ? "secondary" : "danger"
                          }
                          disabled={busyId === userDetail.id}
                          onClick={() => void handleToggleSuspend(userDetail)}
                        >
                          {userDetail.isSuspended ? (
                            <>
                              <CheckCircle2 size={13} />
                              Unsuspend Account
                            </>
                          ) : (
                            <>
                              <Ban size={13} />
                              Suspend Account
                            </>
                          )}
                        </Button>
                      ) : null}
                    </div>
                    {userDetail.commentBannedUntil &&
                    isMuted(userDetail.commentBannedUntil) ? (
                      <p className="text-[11px] text-ledger-ochre">
                        Comment ban active until{" "}
                        {new Date(userDetail.commentBannedUntil).toLocaleString(
                          "en-BD",
                        )}
                      </p>
                    ) : null}
                  </div>

                  {userDetail.role !== "ADMIN" ? (
                    <div className="flex items-center justify-between rounded-xl border border-ledger-crimson/30 bg-ledger-crimson/5 p-3.5">
                      <div>
                        <p className="font-semibold text-ledger-crimson">
                          Danger Zone
                        </p>
                        <p className="text-[11px] text-ledger-secondary">
                          Permanently delete this user and all their cleaning
                          reports, comments, and likes.
                        </p>
                      </div>
                      {!confirmDelete ? (
                        <Button
                          size="small"
                          variant="danger"
                          onClick={() => setConfirmDelete(true)}
                        >
                          <Trash2 size={13} />
                          Delete User
                        </Button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Button
                            size="small"
                            variant="secondary"
                            onClick={() => setConfirmDelete(false)}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="small"
                            variant="danger"
                            disabled={busyId === userDetail.id}
                            onClick={() => void handleDeleteUser()}
                          >
                            Confirm Delete
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {detailTab === "posts" ? (
                userDetail.recentReports.length === 0 ? (
                  <EmptyState
                    title="No reports"
                    description="This user has not submitted any cleaning reports."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {userDetail.recentReports.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-xl border border-ledger-border p-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-ledger-ink">
                              {p.title}
                            </p>
                            {p.isHidden ? (
                              <span className="rounded bg-ledger-ochre/15 px-1.5 py-0.5 text-[10px] font-bold text-ledger-ochre">
                                HIDDEN
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-[11px] text-ledger-muted">
                            {p.zone.code} ·{" "}
                            {ISSUE_CATEGORY_META[p.category].shortLabel} ·{" "}
                            {p.likeCount} upvotes · {p.commentCount} comments
                          </p>
                        </div>
                        <StatusBadge status={p.status} />
                      </div>
                    ))}
                  </div>
                )
              ) : null}

              {detailTab === "comments" ? (
                userDetail.recentComments.length === 0 ? (
                  <EmptyState
                    title="No comments"
                    description="This user has not posted any comments."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {userDetail.recentComments.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-ledger-border p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-medium text-ledger-ink">
                              {c.body}
                            </p>
                            <p className="mt-1 text-[11px] text-ledger-muted">
                              On: {c.post.title} · {c.likeCount} likes ·{" "}
                              {new Date(c.createdAt).toLocaleString("en-BD")}
                            </p>
                          </div>
                          <span className="rounded bg-ledger-recessed px-2 py-0.5 font-mono text-[10px] font-bold">
                            {c.status}
                          </span>
                        </div>
                        <div className="mt-2 flex gap-2">
                          {c.status !== "VISIBLE" ? (
                            <Button
                              size="small"
                              variant="secondary"
                              disabled={busyId === c.id}
                              onClick={() =>
                                void handleModerateComment(c.id, "VISIBLE")
                              }
                            >
                              Restore
                            </Button>
                          ) : (
                            <Button
                              size="small"
                              variant="secondary"
                              disabled={busyId === c.id}
                              onClick={() =>
                                void handleModerateComment(c.id, "HIDDEN")
                              }
                            >
                              Hide
                            </Button>
                          )}
                          {c.status !== "DELETED" ? (
                            <Button
                              size="small"
                              variant="danger"
                              disabled={busyId === c.id}
                              onClick={() =>
                                void handleModerateComment(c.id, "DELETED")
                              }
                            >
                              Delete
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : null}

              {detailTab === "activity" ? (
                <div className="space-y-4">
                  <div>
                    <h4 className="mb-2 font-semibold text-ledger-ink">
                      Assigned Cleanups ({userDetail.counts.assignedCleanups})
                    </h4>
                    {userDetail.recentCleanups.length === 0 ? (
                      <p className="text-ledger-muted">No assigned cleanups.</p>
                    ) : (
                      <div className="space-y-2">
                        {userDetail.recentCleanups.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between rounded-xl border border-ledger-border p-3"
                          >
                            <div>
                              <p className="font-medium text-ledger-ink">
                                {c.title}
                              </p>
                              <p className="text-[11px] text-ledger-muted">
                                {c.zone.code} · {c.urgency}
                              </p>
                            </div>
                            <StatusBadge status={c.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h4 className="mb-2 font-semibold text-ledger-ink">
                      Recent Upvotes ({userDetail.counts.postLikes})
                    </h4>
                    {userDetail.recentLikes.length === 0 ? (
                      <p className="text-ledger-muted">No post likes.</p>
                    ) : (
                      <div className="space-y-2">
                        {userDetail.recentLikes.map((l) => (
                          <div
                            key={l.id}
                            className="flex items-center justify-between rounded-xl border border-ledger-border p-3"
                          >
                            <p className="font-medium text-ledger-ink">
                              {l.post.title}
                            </p>
                            <span className="font-mono text-[11px] text-ledger-muted">
                              {new Date(l.createdAt).toLocaleDateString("en-BD")}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
