"use client";

import { useState } from "react";

export function Avatar({
  initials,
  color,
  src,
  size = "md",
  label,
}: {
  initials: string;
  color: { bg: string; text: string };
  src?: string | null;
  size?: "sm" | "md" | "lg";
  label?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const sizeClass =
    size === "sm"
      ? "h-7 w-7 text-[10px] rounded-full"
      : size === "lg"
        ? "h-11 w-11 text-sm rounded-2xl"
        : "h-10 w-10 text-xs rounded-full";

  const showImage = Boolean(src && src !== failedSrc);

  if (showImage && src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={label || initials}
        onError={() => setFailedSrc(src)}
        className={`inline-block shrink-0 border border-ledger-border/70 bg-ledger-recessed object-cover shadow-sm select-none ${sizeClass}`}
      />
    );
  }

  return (
    <span
      aria-label={label}
      aria-hidden={!label}
      style={{ backgroundColor: color.bg, color: color.text }}
      className={`inline-flex shrink-0 items-center justify-center font-bold tracking-tight shadow-sm select-none ${sizeClass}`}
    >
      {initials}
    </span>
  );
}
