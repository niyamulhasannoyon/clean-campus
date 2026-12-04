"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type ToastTone = "success" | "ochre" | "danger";

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastRecord extends ToastInput {
  id: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (toast: ToastInput) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastRecord;
  onDismiss: (id: string) => void;
}) {
  const pausedRef = useRef(false);
  const [exiting, setExiting] = useState(false);

  const triggerDismiss = useCallback(() => {
    setExiting(true);
    window.setTimeout(() => {
      onDismiss(toast.id);
    }, 160);
  }, [onDismiss, toast.id]);

  useEffect(() => {
    const duration = toast.durationMs ?? 3800;
    const timer = window.setInterval(() => {
      if (!pausedRef.current) {
        triggerDismiss();
      }
    }, duration);
    return () => window.clearInterval(timer);
  }, [toast.durationMs, triggerDismiss]);

  return (
    <div
      className={`ledger-toast-item pointer-events-auto flex w-full items-start gap-2.5 rounded-2xl border border-ledger-border bg-ledger-surface px-3.5 py-3 shadow-elevated ${
        exiting ? "pointer-events-none -translate-y-2 opacity-0" : "translate-y-0 opacity-100"
      }`}
      onMouseEnter={() => {
        pausedRef.current = true;
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
      }}
      onFocusCapture={() => {
        pausedRef.current = true;
      }}
      onBlurCapture={() => {
        pausedRef.current = false;
      }}
    >
      <span className="mt-0.5 shrink-0" aria-hidden="true">
        {toast.tone === "danger" ? (
          <AlertCircle size={16} className="text-ledger-crimson" />
        ) : toast.tone === "ochre" ? (
          <Info size={16} className="text-ledger-ochre" />
        ) : (
          <CheckCircle2 size={16} className="text-ledger-forest" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-ledger-ink">{toast.title}</p>
        {toast.description ? (
          <p className="mt-0.5 text-[11px] leading-snug text-ledger-secondary">
            {toast.description}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={triggerDismiss}
        aria-label="Close notification"
        className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ledger-muted transition hover:bg-ledger-recessed hover:text-ledger-ink"
      >
        <X size={14} />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const regionRef = useRef<HTMLDivElement>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback((input: ToastInput) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [
      ...prev.slice(-2),
      {
        ...input,
        id,
        tone: input.tone ?? "success",
      },
    ]);
  }, []);

  useEffect(() => {
    const node = regionRef.current as (HTMLDivElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
    }) | null;
    if (!node || typeof node.showPopover !== "function") return;

    try {
      if (toasts.length > 0 && !node.matches(":popover-open")) {
        node.showPopover();
      } else if (toasts.length === 0 && node.matches(":popover-open")) {
        node.hidePopover?.();
      }
    } catch {
      // Ignore if popover API is unsupported in current WebView
    }
  }, [toasts.length]);

  const latestMessage =
    toasts.length > 0
      ? `${toasts[toasts.length - 1].title}${toasts[toasts.length - 1].description ? `. ${toasts[toasts.length - 1].description}` : ""}`
      : "";

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {latestMessage}
      </p>
      <div
        ref={regionRef}
        role="region"
        aria-label="Notifications"
        {...({ popover: "manual" } as Record<string, string>)}
        className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top,0px))] z-50 m-0 mx-auto flex w-full max-w-[430px] flex-col gap-2 border-0 bg-transparent p-3"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
