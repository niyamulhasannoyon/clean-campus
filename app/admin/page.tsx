import { AdminDashboard } from "@/components/dashboard/admin-dashboard";
import { RoleGuard } from "@/components/dashboard/role-guard";

export default function AdminPage() {
  return (
    <RoleGuard requiredRole="ADMIN" fullWidth>
      <AdminDashboard />
    </RoleGuard>
  );
}
