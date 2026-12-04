"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { RegisterForm } from "@/components/auth/register-form";
import { getDashboardPathForRole } from "@/lib/geo";

export function RegisterLayout({
  initialRole,
}: {
  initialRole: "MEMBER" | "STAFF";
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const didRedirectRef = useRef(false);

  useEffect(() => {
    if (!loading && user && !didRedirectRef.current) {
      didRedirectRef.current = true;
      router.replace(getDashboardPathForRole(user.role));
    }
  }, [loading, user, router]);

  return (
    <AuthSplitLayout mode="register">
      <RegisterForm initialRole={initialRole} />
    </AuthSplitLayout>
  );
}
