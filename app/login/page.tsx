import { redirect } from "next/navigation";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { LoginForm } from "@/components/auth/login-form";
import { getDashboardPathForRole } from "@/lib/geo";
import { getAuthenticatedServerUser } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

function getSafeNextPath(raw?: string): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ admin?: string; next?: string }>;
}) {
  const params = await searchParams;
  const safeNext = getSafeNextPath(params.next);

  const user = await getAuthenticatedServerUser();
  if (user) {
    redirect(safeNext ?? getDashboardPathForRole(user.role));
  }

  const showAdminAccess = params.admin === "1";

  return (
    <AuthSplitLayout mode="login">
      <LoginForm showAdminAccess={showAdminAccess} nextPath={safeNext} />
    </AuthSplitLayout>
  );
}
