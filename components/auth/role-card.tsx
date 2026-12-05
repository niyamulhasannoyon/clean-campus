import { Check } from "lucide-react";
import type { ComponentType } from "react";

interface RoleCardProps {
  title: string;
  benefit: string;
  selected: boolean;
  icon: ComponentType<{ size?: number; className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  onSelect: () => void;
}

export function RoleCard({
  title,
  benefit,
  selected,
  icon: Icon,
  onSelect,
}: RoleCardProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      style={{ transitionTimingFunction: "var(--ease-spring)" }}
      className={`group relative flex min-h-[108px] w-full flex-col justify-between rounded-2xl border p-3.5 text-left transition-[transform,border-color,background-color,box-shadow] duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus ${
        selected
          ? "border-ledger-forest bg-ledger-forest/5 shadow-soft ring-2 ring-ledger-forest/25"
          : "border-ledger-border bg-ledger-recessed/55 hover:border-ledger-forest/35 hover:bg-ledger-surface"
      }`}
    >
      <div className="flex w-full items-start justify-between gap-2">
        <span
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-150 ${
            selected
              ? "bg-ledger-forest text-ledger-forestInk"
              : "bg-ledger-surface text-ledger-secondary group-hover:text-ledger-ink"
          }`}
        >
          <Icon size={18} aria-hidden="true" />
        </span>

        <span
          style={{ transitionTimingFunction: "var(--ease-spring)" }}
          className={`flex h-5 w-5 items-center justify-center rounded-full border transition-all duration-200 ${
            selected
              ? "scale-100 border-ledger-forest bg-ledger-forest text-ledger-forestInk"
              : "scale-90 border-ledger-border bg-ledger-surface text-transparent"
          }`}
        >
          <Check size={12} strokeWidth={3} aria-hidden="true" />
        </span>
      </div>

      <div className="mt-2.5">
        <span className="block text-sm font-bold tracking-tight text-ledger-ink">
          {title}
        </span>
        <span className="mt-0.5 block text-[11px] leading-snug text-ledger-secondary">
          {benefit}
        </span>
      </div>
    </button>
  );
}
