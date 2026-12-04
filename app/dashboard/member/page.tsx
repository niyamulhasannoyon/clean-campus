import { MemberDashboard } from "@/components/dashboard/member-dashboard";
import { RoleGuard } from "@/components/dashboard/role-guard";

export default function MemberDashboardPage() {
  return (
    <RoleGuard requiredRole="MEMBER">
      <MemberDashboard />
    </RoleGuard>
  );
}
