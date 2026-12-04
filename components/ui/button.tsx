import type { ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "default" | "small";
  shimmer?: boolean;
};

export function Button({
  variant = "primary",
  size = "default",
  shimmer = false,
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl border font-medium transition-[transform,background-color,border-color,color,box-shadow] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus disabled:cursor-not-allowed disabled:opacity-50 ${
        size === "small"
          ? "min-h-[42px] px-3.5 text-xs"
          : "min-h-[48px] px-4 text-sm"
      } ${
        variant === "primary"
          ? "border-ledger-forest bg-ledger-forest font-semibold text-ledger-forestInk shadow-soft hover:-translate-y-0.5 hover:bg-ledger-forestHover hover:shadow-glow disabled:hover:translate-y-0"
          : variant === "secondary"
            ? "border-ledger-border bg-ledger-surface text-ledger-ink shadow-ledger hover:border-ledger-forest/30 hover:bg-ledger-recessed"
            : variant === "danger"
              ? "border-ledger-border bg-ledger-surface text-ledger-crimson hover:border-ledger-crimson/35 hover:bg-ledger-crimson/5"
              : "border-transparent bg-transparent text-ledger-secondary hover:bg-ledger-recessed hover:text-ledger-ink"
      } ${shimmer ? "eco-btn-shimmer" : ""} ${className}`}
      {...props}
    />
  );
}
