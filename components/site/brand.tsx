"use client";

import Link from "next/link";

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo.png"
      alt=""
      width={size}
      height={size}
      decoding="async"
      draggable={false}
      aria-hidden="true"
      className="shrink-0 rounded-[22%] object-cover shadow-xs ring-1 ring-black/10 dark:ring-white/15"
      style={{ width: size, height: size }}
    />
  );
}

export function Brand({
  compact = false,
  href = "/",
  subtitle,
  inverted = false,
}: {
  compact?: boolean;
  href?: string;
  subtitle?: string;
  inverted?: boolean;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus"
      aria-label="Clean Campus"
    >
      <BrandMark size={compact ? 30 : 34} />
      <span className="flex flex-col">
        <span
          className={`text-[17px] font-extrabold leading-none tracking-[-0.03em] ${
            inverted ? "text-white" : "text-ledger-ink"
          }`}
        >
          Clean Campus
        </span>
        {subtitle ? (
          <span
            className={`mt-1 text-[10px] font-medium leading-none tracking-wide ${
              inverted ? "text-white/75" : "text-ledger-muted"
            }`}
          >
            {subtitle}
          </span>
        ) : null}
      </span>
    </Link>
  );
}
