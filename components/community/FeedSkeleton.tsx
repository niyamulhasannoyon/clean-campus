import { SkeletonBlock } from "@/components/ui/skeleton";

export function FeedPostCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="rounded-3xl border border-ledger-border bg-ledger-surface p-4 shadow-ledger"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <SkeletonBlock className="h-10 w-10 rounded-full" />
          <div className="space-y-1.5">
            <SkeletonBlock className="h-3.5 w-28" />
            <SkeletonBlock className="h-3 w-36" />
          </div>
        </div>
        <SkeletonBlock className="h-6 w-16 rounded-full" />
      </div>
      <div className="mt-3 space-y-2">
        <SkeletonBlock className="h-4 w-3/4" />
        <SkeletonBlock className="h-3 w-full" />
        <SkeletonBlock className="h-3 w-2/3" />
      </div>
      <SkeletonBlock className="mt-3 aspect-[16/10] w-full rounded-2xl" />
      <div className="mt-3 grid grid-cols-4 gap-2 border-t border-ledger-border/70 pt-3">
        <SkeletonBlock className="h-10 rounded-xl" />
        <SkeletonBlock className="h-10 rounded-xl" />
        <SkeletonBlock className="h-10 rounded-xl" />
        <SkeletonBlock className="h-10 rounded-xl" />
      </div>
    </div>
  );
}

export function FeedSkeleton() {
  return (
    <div className="space-y-3.5">
      <FeedPostCardSkeleton />
      <FeedPostCardSkeleton />
      <FeedPostCardSkeleton />
    </div>
  );
}
