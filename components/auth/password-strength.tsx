import { Check } from "lucide-react";

interface PasswordStrengthProps {
  password: string;
}

export function PasswordStrength({ password }: PasswordStrengthProps) {
  if (!password) return null;

  const rules = [
    { label: "8+ chars", met: password.length >= 8 },
    { label: "a–z", met: /[a-z]/.test(password) },
    { label: "A–Z", met: /[A-Z]/.test(password) },
    { label: "0–9", met: /\d/.test(password) },
    { label: "Symbol", met: /[^A-Za-z0-9]/.test(password) },
    { label: "No spaces", met: !/\s/.test(password) },
  ];

  const unmetRules = rules.filter((r) => !r.met);
  const metCount = rules.length - unmetRules.length;
  const allMet = unmetRules.length === 0;
  const score =
    metCount <= 2 ? 1 : metCount <= 4 ? 2 : metCount === 5 ? 3 : 4;

  const meta =
    score === 1
      ? { label: "Weak", barClass: "bg-ledger-crimson", textClass: "text-ledger-crimson" }
      : score === 2
        ? { label: "Fair", barClass: "bg-ledger-ochre", textClass: "text-ledger-ochre" }
        : score === 3
          ? { label: "Good", barClass: "bg-ledger-ochre", textClass: "text-ledger-ochre" }
          : { label: "Strong", barClass: "bg-ledger-forest", textClass: "text-ledger-accentInk" };

  return (
    <div className="mt-2 space-y-1.5" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-1 gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3].map((segment) => {
            const filled = segment < score;
            return (
              <span
                key={segment}
                className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-ledger-border"
              >
                <span
                  style={{
                    transform: filled ? "scaleX(1)" : "scaleX(0)",
                    transitionTimingFunction: "var(--ease-eco)",
                  }}
                  className={`block h-full w-full origin-left rounded-full transition-transform duration-200 ${meta.barClass}`}
                />
              </span>
            );
          })}
        </div>
        <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${meta.textClass}`}>
          {allMet ? <Check size={12} strokeWidth={2.5} aria-hidden="true" /> : null}
          {meta.label}
        </span>
      </div>

      {!allMet ? (
        <ul className="flex flex-wrap items-center gap-1" aria-label="Missing password requirements">
          {unmetRules.map((rule) => (
            <li
              key={rule.label}
              className="rounded-full border border-ledger-border bg-ledger-recessed/70 px-2 py-0.5 text-[11px] font-medium text-ledger-muted"
            >
              {rule.label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
