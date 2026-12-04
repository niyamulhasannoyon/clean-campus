import { CreateReportScreen } from "@/components/dashboard/create-report-screen";
import { RoleGuard } from "@/components/dashboard/role-guard";

export default function MemberReportCreatePage() {
  return (
    <RoleGuard requiredRole="MEMBER">
      <CreateReportScreen />
    </RoleGuard>
  );
}
