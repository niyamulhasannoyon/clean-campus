import type { HTMLAttributes } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "glass" | "elevated";
}

export function Card({
  variant = "default",
  className = "",
  ...props
}: CardProps) {
  const variantClasses =
    variant === "glass"
      ? "rounded-2xl border border-ledger-glassBorder bg-ledger-glass shadow-soft"
      : variant === "elevated"
        ? "rounded-2xl border border-ledger-border bg-ledger-surface shadow-elevated"
        : "rounded-xl border border-ledger-border bg-ledger-surface";

  return <div className={`${variantClasses} ${className}`} {...props} />;
}
