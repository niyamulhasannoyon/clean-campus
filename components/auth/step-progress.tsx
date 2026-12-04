interface StepProgressProps {
  currentStep: number;
  totalSteps: number;
  stepLabels: string[];
}

export function StepProgress({
  currentStep,
  totalSteps,
  stepLabels,
}: StepProgressProps) {
  const safeStep = Math.min(Math.max(currentStep, 1), totalSteps);
  const progressRatio = safeStep / totalSteps;

  return (
    <div className="sticky top-0 z-20 -mx-1 bg-ledger-canvas/95 px-1 pb-3 pt-1 backdrop-blur-sm sm:bg-ledger-surface/95">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-mono font-semibold tabular-nums text-ledger-accentInk">
          Step {safeStep} of {totalSteps}
        </span>
        <span className="font-semibold text-ledger-ink">
          {stepLabels[safeStep - 1]}
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuenow={safeStep}
        aria-valuemin={1}
        aria-valuemax={totalSteps}
        aria-label={`Registration step ${safeStep} of ${totalSteps}: ${stepLabels[safeStep - 1] ?? ""}`}
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ledger-recessed"
      >
        <div
          style={{
            transform: `scaleX(${progressRatio})`,
            transitionTimingFunction: "var(--ease-eco)",
          }}
          className="h-full w-full origin-left rounded-full bg-hero-gradient transition-transform duration-300"
        />
      </div>
    </div>
  );
}
