import { AppHeader } from "@/app/components/app-header";
import { ReportForm } from "@/app/components/report-form";
import { requireStudent } from "@/lib/auth/current-user";
import { getStudentDashboardData } from "@/lib/dashboard/student";

export const dynamic = "force-dynamic";

export default async function NewReportPage() {
  const user = await requireStudent();
  const data = await getStudentDashboardData(user);

  return (
    <div className="app-shell">
      <AppHeader user={user} active="report" />
      <main id="main">
        {data.enrollment && data.summary ? (
          <ReportForm
            startDate={data.enrollment.startDate}
            endDate={data.enrollment.endDate}
            remainingDays={data.summary.remainingAbsenceDays}
          />
        ) : (
          <div className="empty-state container">
            <span className="eyebrow">TRAINING SETTINGS</span>
            <h1>欠席届を提出できません</h1>
            <p>有効な訓練条件が設定されていません。管理者へ確認してください。</p>
          </div>
        )}
      </main>
    </div>
  );
}
