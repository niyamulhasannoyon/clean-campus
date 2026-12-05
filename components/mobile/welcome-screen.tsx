"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { NativeWelcome } from "@/components/mobile/native-welcome";
import { SkeletonBlock } from "@/components/ui/skeleton";
import { getDashboardPathForRole } from "@/lib/geo";
import { isNativePlatform } from "@/lib/native";

function WelcomeSkeleton() {
  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-ledger-surface text-ledger-ink">
      <header className="pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 pb-3 pt-5 sm:px-8 sm:pt-7">
          <SkeletonBlock className="h-6 w-32 rounded-lg" />
          <SkeletonBlock className="h-6 w-16 rounded-lg" />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[29rem] flex-1 flex-col justify-center px-6 py-8">
        <SkeletonBlock className="mb-7 h-10 w-48 rounded-xl" />
        <div className="flex flex-col gap-4">
          <SkeletonBlock className="h-[7.5rem] w-full rounded-[1.375rem]" />
          <SkeletonBlock className="h-[7.5rem] w-full rounded-[1.375rem]" />
        </div>
      </main>
      <footer className="px-6 pb-[max(2.25rem,env(safe-area-inset-bottom,0px))] pt-3 text-center">
        <SkeletonBlock className="mx-auto h-6 w-48 rounded-lg" />
      </footer>
    </div>
  );
}

export function WelcomeScreen({
  apkVersion = null,
}: {
  apkVersion?: string | null;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const didRedirectRef = useRef(false);
  const [isNative, setIsNative] = useState(false);

  useEffect(() => {
    setIsNative(isNativePlatform());
  }, []);

  useEffect(() => {
    if (!loading && user && !didRedirectRef.current) {
      didRedirectRef.current = true;
      router.replace(getDashboardPathForRole(user.role));
    }
  }, [loading, user, router]);

  if (loading || user) {
    return <WelcomeSkeleton />;
  }

  return <NativeWelcome isNative={isNative} apkVersion={apkVersion} />;
}
