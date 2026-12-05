import { Building2, Camera, Check, CheckCircle2, ShieldCheck, Star } from "lucide-react";
import { IssueCategoryGlyph } from "@/components/marketing/issue-category-glyph";
import { ISSUE_CATEGORY_META } from "@/lib/constants";
import type { IssueCategory } from "@/types/campus";

const ORBIT_CHIPS: { category: IssueCategory; label: string; zone: string }[] = [
  { category: "OVERFLOWING_BIN", label: "Full Dustbin", zone: "AC-2" },
  { category: "PLASTIC_BOTTLES", label: "Bottle Litter", zone: "GROUND" },
  { category: "WASHROOM_HYGIENE", label: "Washroom", zone: "HALL-M1" },
];

export function HeroOfferStack() {
  return (
    <div className="relative mx-auto w-full max-w-[460px] py-4 lg:py-6">
      <svg
        viewBox="0 0 420 380"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-75"
      >
        <g className="eco-orbit-slow">
          <circle
            cx="210"
            cy="190"
            r="152"
            stroke="var(--border-hairline)"
            strokeWidth="1.25"
            strokeDasharray="6 6"
          />
          <circle cx="210" cy="38" r="4" fill="var(--accent-emerald)" fillOpacity="0.65" />
          <circle cx="362" cy="190" r="3" fill="var(--teal-link)" fillOpacity="0.55" />
        </g>
        <g className="eco-orbit-reverse">
          <circle
            cx="210"
            cy="190"
            r="106"
            stroke="var(--glass-border)"
            strokeWidth="1.15"
            strokeDasharray="4 8"
          />
          <circle cx="210" cy="296" r="3" fill="var(--accent-ochre)" fillOpacity="0.5" />
        </g>
      </svg>

      {/* Top drifting chip */}
      <div className="eco-float-alt relative z-20 mb-3 ml-auto mr-2 flex w-fit items-center gap-2 rounded-full border border-ledger-glassBorder bg-ledger-surface px-3.5 py-2 shadow-soft sm:mr-6">
        <span
          className="flex h-6 w-6 items-center justify-center rounded-full"
          style={{
            backgroundColor: `${ISSUE_CATEGORY_META[ORBIT_CHIPS[0].category].swatchColor}18`,
          }}
        >
          <IssueCategoryGlyph category={ORBIT_CHIPS[0].category} size={14} />
        </span>
        <span className="text-xs font-semibold text-ledger-ink">
          {ORBIT_CHIPS[0].label}
        </span>
        <span className="font-mono text-xs font-bold tabular-nums text-ledger-accentInk">
          {ORBIT_CHIPS[0].zone}
        </span>
      </div>

      {/* Stacked secondary card behind main card */}
      <div className="relative mx-auto w-full">
        <div
          aria-hidden="true"
          className="mx-4 -mb-6 rounded-3xl border border-ledger-border bg-ledger-surface/85 px-5 pb-8 pt-4 shadow-soft"
        >
          <div className="flex items-center justify-between text-xs text-ledger-muted">
            <span className="font-medium">CANTEEN · Ground Floor</span>
            <span className="font-mono font-semibold text-ledger-accentInk">
              Cleaned 14m ago
            </span>
          </div>
        </div>

        {/* Primary floating live dispatch card */}
        <div className="eco-float relative z-10 rounded-3xl border border-ledger-glassBorder bg-ledger-surface p-5 shadow-elevated sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-hero-gradient text-white shadow-soft">
                <span
                  aria-hidden="true"
                  className="eco-beacon-ping absolute inset-0 rounded-2xl border border-emerald-400/50"
                />
                <ShieldCheck size={20} aria-hidden="true" className="relative z-10" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-bold text-ledger-ink">
                    Karim Mama
                  </p>
                  <span className="inline-flex items-center rounded-full bg-ledger-forest/10 px-2 py-0.5 text-[10px] font-semibold text-ledger-accentInk">
                    Zone Staff
                  </span>
                </div>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-ledger-muted">
                  <Building2 size={12} aria-hidden="true" />
                  <span>AC-1 · 3rd Floor · Room 304</span>
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-full bg-ledger-forest px-2.5 py-1 text-[11px] font-semibold text-ledger-forestInk">
              <Check size={12} strokeWidth={2.5} aria-hidden="true" />
              Cleaned
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-ledger-border bg-ledger-recessed/65 p-3.5">
            <div>
              <p className="text-[11px] font-medium text-ledger-muted">
                Response time
              </p>
              <p className="mt-0.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-ledger-ink">
                12
                <span className="ml-1 text-xs font-medium text-ledger-secondary">
                  mins
                </span>
              </p>
            </div>
            <div className="border-l border-ledger-border pl-3">
              <p className="flex items-center gap-1 text-[11px] font-medium text-ledger-muted">
                <Camera size={11} aria-hidden="true" />
                Verification
              </p>
              <p className="mt-1 flex items-center gap-1 text-xs font-bold text-ledger-accentInk">
                <CheckCircle2 size={14} aria-hidden="true" />
                After Photo Ready
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between text-xs text-ledger-secondary">
            <span className="flex items-center gap-1.5 font-medium">
              <Star size={14} className="text-amber-500" aria-hidden="true" />
              Rated 5.0 by reporter
            </span>
            <span className="font-mono text-[11px] text-ledger-muted">
              14 upvotes
            </span>
          </div>
        </div>
      </div>

      {/* Bottom drifting chips */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 px-1 sm:px-3">
        {ORBIT_CHIPS.slice(1).map((chip, idx) => (
          <div
            key={chip.category}
            style={{ animationDelay: `${idx * 1.4}s` }}
            className="eco-float-alt flex items-center gap-2 rounded-full border border-ledger-border bg-ledger-surface px-3 py-1.5 shadow-soft"
          >
            <IssueCategoryGlyph category={chip.category} size={14} />
            <span className="text-[11px] font-semibold text-ledger-ink">
              {chip.label}
            </span>
            <span className="font-mono text-[11px] font-bold tabular-nums text-ledger-secondary">
              {chip.zone}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
