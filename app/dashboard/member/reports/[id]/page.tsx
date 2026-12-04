import { MemberReportDetail } from "@/components/dashboard/member-report-detail";
import { RoleGuard } from "@/components/dashboard/role-guard";

export default async function MemberReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <RoleGuard requiredRole="MEMBER">
      <MemberReportDetail reportId={id} />
    </RoleGuard>
  );
}
