"use client";

import { Bell, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { SkeletonBlock } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/community-config";
import { triggerHaptic } from "@/lib/native";
import { useForegroundPolling } from "@/lib/use-polling";
import { useRealtimeEvents } from "@/lib/use-realtime";
import type { NotificationItem } from "@/types/community";

function formatNotificationText(
  item: NotificationItem,
  lang: "en" | "bn",
): string {
  const actor = item.actorDisplayName ?? (lang === "bn" ? "কেউ" : "Someone");
  const postTitle = item.postTitle
    ? `"${item.postTitle}"`
    : lang === "bn"
      ? "আপনার রিপোর্ট"
      : "this report";

  switch (item.type) {
    case "COMMENT_ADDED":
      return lang === "bn"
        ? `${actor} ${postTitle}-এ মন্তব্য করেছেন`
        : `${actor} commented on ${postTitle}`;
    case "COMMENT_REPLIED":
      return lang === "bn"
        ? `${actor} ${postTitle}-এ আপনার মন্তব্যের উত্তর দিয়েছেন`
        : `${actor} replied to your comment on ${postTitle}`;
    case "POST_LIKED":
      return lang === "bn"
        ? `${actor} ${postTitle} সমর্থন (আপভোট) করেছেন`
        : `${actor} upvoted ${postTitle}`;
    case "REPORT_ACCEPTED":
      return lang === "bn"
        ? `${actor} ${postTitle} পরিষ্কারের কাজ গ্রহণ করেছেন`
        : `${actor} accepted cleanup for ${postTitle}`;
    case "REPORT_COMPLETED":
      return lang === "bn"
        ? `${actor} ${postTitle} পরিষ্কার সম্পন্ন করেছেন`
        : `${actor} marked ${postTitle} as cleaned`;
    case "REPORT_REOPENED":
      return lang === "bn"
        ? `${postTitle} পুনরায় খোলা হয়েছে`
        : `${postTitle} was reopened for re-cleaning`;
    case "STAFF_APPROVED":
      return lang === "bn"
        ? "অভিনন্দন! আপনার স্টাফ অ্যাকাউন্ট অনুমোদিত হয়েছে।"
        : "Your cleaning staff account has been approved.";
    case "URGENT_ZONE_REPORT":
      return lang === "bn"
        ? `আপনার জোনে জরুরি পরিচ্ছন্নতা রিপোর্ট: ${postTitle}`
        : `Urgent cleanup report in your zone: ${postTitle}`;
    case "MODERATION_WARNING":
      return lang === "bn"
        ? "ক্লিন ক্যাম্পাস মডারেশন নোটিশ: অনুগ্রহ করে কমিউনিটি নির্দেশিকা দেখুন।"
        : "Clean Campus moderation notice: please review community guidelines.";
    default:
      return lang === "bn" ? "নতুন ক্যাম্পাস আপডেট" : "New campus update";
  }
}

export function NotificationBell({
  variant = "boxed",
}: {
  variant?: "boxed" | "ghost";
} = {}) {
  const { lang, t } = useLanguage();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [marking, setMarking] = useState(false);

  const loadNotifications = useCallback(async (withSpinner = false) => {
    if (withSpinner) setLoading(true);
    try {
      const { response, result } = await apiFetch<{
        notifications: NotificationItem[];
        unreadCount: number;
      }>("/api/notifications?limit=20");
      if (response.ok && result.success && result.data) {
        setNotifications(result.data.notifications);
        setUnreadCount(result.data.unreadCount);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications(false);
  }, [loadNotifications]);

  const sseConnected = useRealtimeEvents((event) => {
    if (event.type === "notifications:new") {
      void loadNotifications(false);
    }
  }, true);

  useForegroundPolling(
    () => loadNotifications(false),
    sseConnected ? 20_000 : 5_000,
    true,
  );

  const handleMarkAllRead = async () => {
    if (marking || unreadCount === 0) return;
    setMarking(true);
    try {
      const { response } = await apiFetch("/api/notifications/read", {
        method: "PATCH",
        body: JSON.stringify({}),
      });
      if (response.ok) {
        const nowIso = new Date().toISOString();
        setNotifications((prev) =>
          prev.map((n) => (n.readAt ? n : { ...n, readAt: nowIso })),
        );
        setUnreadCount(0);
      }
    } finally {
      setMarking(false);
    }
  };

  const handleTapNotification = async (item: NotificationItem) => {
    if (!item.readAt) {
      void apiFetch("/api/notifications/read", {
        method: "PATCH",
        body: JSON.stringify({ ids: [item.id] }),
      });
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n,
        ),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setOpen(false);
    if (item.postId) {
      router.push(`/community/posts/${item.postId}`);
    } else if (item.type === "STAFF_APPROVED" || item.type === "URGENT_ZONE_REPORT") {
      router.push("/dashboard/staff");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          void triggerHaptic("light");
          setOpen(true);
          void loadNotifications(notifications.length === 0);
        }}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        className={
          variant === "ghost"
            ? "relative flex h-10 w-10 items-center justify-center rounded-full text-ledger-secondary transition hover:bg-ledger-recessed hover:text-ledger-ink active:scale-95"
            : "relative flex h-10 w-10 items-center justify-center rounded-xl border border-ledger-border bg-ledger-surface text-ledger-secondary transition hover:border-ledger-forest/30 hover:bg-ledger-recessed hover:text-ledger-ink active:scale-95"
        }
      >
        {variant === "ghost" ? (
          <span className="relative inline-flex items-center justify-center">
            <Bell size={18} />
            {unreadCount > 0 ? (
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -top-0.5 h-[7px] w-[7px] rounded-full bg-ledger-crimson ring-2 ring-ledger-canvas"
              />
            ) : null}
          </span>
        ) : (
          <>
            <Bell size={16} />
            {unreadCount > 0 ? (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-ledger-crimson px-1 font-mono text-[10px] font-bold tabular-nums text-white shadow-sm">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            ) : null}
          </>
        )}
      </button>

      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={t.community.notificationsTitle}
        subtitle={
          unreadCount > 0
            ? lang === "bn"
              ? `${unreadCount}টি অপঠিত আপডেট`
              : `${unreadCount} unread updates`
            : t.community.noNotifications
        }
      >
        <div className="space-y-3">
          {unreadCount > 0 ? (
            <div className="flex justify-end">
              <Button
                size="small"
                variant="secondary"
                disabled={marking}
                onClick={handleMarkAllRead}
              >
                <CheckCheck size={14} />
                {t.community.markAllRead}
              </Button>
            </div>
          ) : null}

          {loading ? (
            <div className="space-y-2.5">
              <SkeletonBlock className="h-14 w-full" />
              <SkeletonBlock className="h-14 w-full" />
            </div>
          ) : notifications.length === 0 ? (
            <p className="rounded-2xl bg-ledger-recessed px-4 py-8 text-center text-xs text-ledger-secondary">
              {t.community.noNotifications}
            </p>
          ) : (
            <div className="space-y-2">
              {notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleTapNotification(item)}
                  className={`flex w-full items-start justify-between gap-3 rounded-2xl border p-3 text-left transition active:scale-[0.99] ${
                    item.readAt
                      ? "border-ledger-border bg-ledger-surface"
                      : "border-ledger-glassBorder bg-ledger-forest/8"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold leading-snug text-ledger-ink">
                      {formatNotificationText(item, lang)}
                    </p>
                    <p className="mt-1 text-[11px] text-ledger-muted">
                      {formatRelativeTime(item.createdAt, lang)}
                    </p>
                  </div>
                  {!item.readAt ? (
                    <span className="mt-0.5 shrink-0 rounded-md bg-ledger-forest/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ledger-accentInk">
                      {lang === "bn" ? "নতুন" : "New"}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </div>
      </BottomSheet>
    </>
  );
}
