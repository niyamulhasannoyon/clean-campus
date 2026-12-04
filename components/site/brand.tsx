"use client";

import Link from "next/link";
import { useId } from "react";

export function BrandMark({ size = 34 }: { size?: number }) {
  const gradId = `cleancampus-mark-grad-${useId()}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="0"
          y1="0"
          x2="512"
          y2="512"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#14532D" />
          <stop offset="100%" stopColor="#056644" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill={`url(#${gradId})`} />
      <path
        d="M256 104 L380 152 V244 C380 326 326 386 256 410 C186 386 132 326 132 244 V152 Z"
        stroke="#FFFFFF"
        strokeWidth="26"
        strokeLinejoin="round"
      />
      <path
        d="M258 152 C304 152 332 180 330 214 C286 214 258 188 258 152 Z"
        fill="#6EE7B7"
      />
      <path
        d="M198 266 L240 308 L322 218"
        stroke="#FFFFFF"
        strokeWidth="32"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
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
