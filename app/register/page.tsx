import { redirect } from "next/navigation";
import { RegisterLayout } from "@/components/auth/register-layout";
import { getDashboardPathForRole } from "@/lib/geo";
import { getAuthenticatedServerUser } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const user = await getAuthenticatedServerUser();
  if (user) {
    redirect(getDashboardPathForRole(user.role));
  }

  const params = await searchParams;
  const initialRole = params.role === "STAFF" ? "STAFF" : "MEMBER";

  return <RegisterLayout initialRole={initialRole} />;
}
