"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerExtra?: ReactNode;
  footer?: ReactNode;
  bodyClassName?: string;
  children: ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  headerExtra,
  footer,
  bodyClassName = "",
  children,
}: BottomSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };

    // Fallback light-dismiss when closedby="any" is unsupported
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      className="eco-bottom-sheet border border-ledger-border bg-ledger-surface p-0 text-ledger-ink max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:m-0 max-md:w-full max-md:max-w-none max-md:rounded-t-3xl max-md:rounded-b-none max-md:border-x-0 max-md:border-b-0 md:fixed md:inset-0 md:m-auto md:w-full md:max-w-[520px] md:rounded-2xl md:shadow-elevated open:flex open:max-h-[90dvh] open:flex-col md:open:max-h-[84dvh]"
    >
      <div className="flex shrink-0 flex-col border-b border-ledger-border px-4 pt-2.5 pb-3">
        <div
          aria-hidden="true"
          className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-ledger-border md:hidden"
        />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 id={titleId} className="truncate text-base font-bold text-ledger-ink">
                {title}
              </h1>
              {headerExtra}
            </div>
            {subtitle ? (
              <p className="mt-0.5 truncate text-xs text-ledger-secondary">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sheet"
            className="-mr-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ledger-muted transition active:scale-[0.98] hover:bg-ledger-recessed hover:text-ledger-ink"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <div
        className={`min-h-0 flex-1 overflow-y-auto px-4 pt-3 ${
          footer ? "pb-3" : "pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]"
        } ${bodyClassName}`}
      >
        {children}
      </div>

      {footer ? (
        <div className="shrink-0 border-t border-ledger-border bg-ledger-surface px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
          {footer}
        </div>
      ) : null}
    </dialog>
  );
}
