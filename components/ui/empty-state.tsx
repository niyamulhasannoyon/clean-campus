import type { ReactNode } from "react";

export function EmptyState({
  title,
  description,
  action,
}: {
  variant?: "scale" | "ledger";
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl bg-ledger-recessed px-5 py-10 text-center">
      <p className="text-sm font-semibold text-ledger-ink">{title}</p>
      <p className="mx-auto mt-1.5 max-w-xs text-xs leading-relaxed text-ledger-secondary">
        {description}
      </p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
