"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { Brand } from "@/components/site/brand";
import {
  HeroLedgerSkeleton,
  ListingCardSkeleton,
} from "@/components/ui/skeleton";
import { getDashboardPathForRole } from "@/lib/geo";
import type { UserRole } from "@/types/auth";

export function RoleGuard({
  requiredRole,
  fullWidth = false,
  children,
}: {
  requiredRole: UserRole;
  fullWidth?: boolean;
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const redirectedRef = useRef(false);

  useEffect(() => {
    if (loading || redirectedRef.current) return;
    if (!user) {
      redirectedRef.current = true;
      router.replace(requiredRole === "ADMIN" ? "/login?admin=1" : "/login");
      return;
    }
    if (user.role !== requiredRole) {
      redirectedRef.current = true;
      router.replace(getDashboardPathForRole(user.role));
    }
  }, [loading, user, requiredRole, router]);

  if (loading || !user || user.role !== requiredRole) {
    if (fullWidth) {
      return (
        <div className="min-h-[100dvh] bg-ledger-recessed p-6">
          <div className="mx-auto max-w-7xl space-y-6">
            <div className="flex h-14 items-center justify-between border-b border-ledger-border pb-3">
              <Brand compact href="/" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <HeroLedgerSkeleton />
              <HeroLedgerSkeleton />
              <HeroLedgerSkeleton />
              <HeroLedgerSkeleton />
            </div>
            <ListingCardSkeleton />
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-[100dvh] bg-ledger-canvas md:flex md:items-center md:justify-center md:bg-ledger-recessed md:px-4 md:py-6">
        <main className="mx-auto flex min-h-[100dvh] w-full max-w-[430px] flex-col bg-ledger-canvas px-5 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-8 max-md:rounded-none max-md:border-0 md:h-[min(844px,calc(100dvh-3rem))] md:min-h-0 md:rounded-2xl md:border md:border-ledger-border md:p-6">
          <div className="flex h-14 items-center justify-between border-b border-ledger-border pb-2">
            <Brand compact href="/" />
          </div>
          <div className="mt-5 space-y-4">
            <HeroLedgerSkeleton />
            <ListingCardSkeleton />
            <ListingCardSkeleton />
          </div>
        </main>
      </div>
    );
  }

  return <>{children}</>;
}
