import { RoleGuard } from "@/components/dashboard/role-guard";
import { StaffDashboard } from "@/components/dashboard/staff-dashboard";

export default function StaffDashboardPage() {
  return (
    <RoleGuard requiredRole="STAFF">
      <StaffDashboard />
    </RoleGuard>
  );
}
