"use client";

import {
  ClipboardList,
  PlusCircle,
  User as UserIcon,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { CreateCleaningReportForm } from "@/components/dashboard/create-cleaning-report-form";
import { useLanguage } from "@/components/i18n/language-provider";
import { MobileAppShell } from "@/components/mobile/app-shell";

type MemberNavTab = "feed" | "report" | "my_reports" | "profile";

export function CreateReportScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const { t } = useLanguage();

  const handleTabChange = (tab: MemberNavTab) => {
    if (tab === "report") return;
    if (tab === "feed") {
      router.push("/dashboard/member");
      return;
    }
    router.push(`/dashboard/member?tab=${tab}`);
  };

  return (
    <MobileAppShell<MemberNavTab>
      title={t.member.createReportTitle}
      subtitle={user?.departmentOrHall}
      activeTab="report"
      onTabChange={handleTabChange}
      tabs={[
        { id: "feed", label: t.nav.feed, icon: Users },
        { id: "report", label: t.nav.report, icon: PlusCircle },
        { id: "my_reports", label: t.nav.myReports, icon: ClipboardList },
        { id: "profile", label: t.nav.profile, icon: UserIcon },
      ]}
    >
      <CreateCleaningReportForm />
    </MobileAppShell>
  );
}
