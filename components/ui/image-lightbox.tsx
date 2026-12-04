"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface ImageLightboxProps {
  images: string[];
  initialIndex: number | null;
  altPrefix?: string;
  onClose: () => void;
}

export function ImageLightbox({
  images,
  initialIndex,
  altPrefix = "Photo",
  onClose,
}: ImageLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  const open = initialIndex !== null && images.length > 0;

  useEffect(() => {
    if (initialIndex !== null) {
      setIndex(Math.max(0, Math.min(images.length - 1, initialIndex)));
      setZoomed(false);
    }
  }, [initialIndex, images.length]);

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

    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  const currentSrc = images[index];

  return (
    <dialog
      ref={dialogRef}
      aria-label="Inspect material photo"
      {...({ closedby: "any" } as Record<string, string>)}
      className="eco-lightbox m-0 h-dvh max-h-dvh w-screen max-w-none bg-[#121412]/95 p-0 text-[#FAF9F6] backdrop:bg-black/85 open:flex open:flex-col"
    >
      <div className="flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-3">
        <span className="font-mono text-xs tabular-nums text-[#B8B3AA]">
          {images.length > 0 ? `${index + 1} / ${images.length}` : ""}
        </span>
        <button
          type="button"
          onClick={onClose}
          autoFocus
          aria-label="Close photo viewer"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-[#FAF9F6] transition active:scale-[0.96] hover:bg-white/20"
        >
          <X size={20} />
        </button>
      </div>

      <div
        className="relative flex flex-1 items-center justify-center overflow-auto p-3"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {currentSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={currentSrc}
            alt={`${altPrefix} ${index + 1}`}
            onClick={() => setZoomed((z) => !z)}
            className={`max-h-[78dvh] max-w-full rounded-lg object-contain transition-transform duration-200 ${
              zoomed ? "scale-150 cursor-zoom-out" : "cursor-zoom-in"
            }`}
          />
        ) : null}

        {images.length > 1 ? (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={() => {
                setZoomed(false);
                setIndex((i) => (i - 1 + images.length) % images.length);
              }}
              className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white transition active:scale-[0.96]"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={() => {
                setZoomed(false);
                setIndex((i) => (i + 1) % images.length);
              }}
              className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white transition active:scale-[0.96]"
            >
              <ChevronRight size={20} />
            </button>
          </>
        ) : null}
      </div>

      <p className="pb-[max(1rem,env(safe-area-inset-bottom,0px))] text-center text-[11px] text-[#B8B3AA]">
        Tap photo to zoom · Tap backdrop or Close to return
      </p>
    </dialog>
  );
}
