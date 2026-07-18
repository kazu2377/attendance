import "server-only";

import { getSupabaseServerClient } from "@/lib/supabase/server";

type AdminUserRow = {
  id: string;
  login_id: string;
  display_name: string;
  status: string;
};

type AdminReportRow = {
  id: string;
  user_id: string;
  attendance_date: string;
  report_type: string;
  status: string;
  attendance_report_periods: Array<{ period_number: number }>;
};

type AdminSummaryRow = {
  user_id: string;
  actual_absence_days: number | string;
  judged_absence_days: number;
  remaining_absence_days: number | string;
  absence_limit_days: number | string;
  reached_withdrawal_line: boolean;
};

export type AdminDashboardData = {
  pendingCount: number;
  warningCount: number;
  withdrawalCount: number;
  studentCount: number;
  reports: Array<{
    id: string;
    userId: string;
    studentName: string;
    loginId: string;
    attendanceDate: string;
    reportType: string;
    status: string;
    periods: number[];
    actualAbsenceDays: number;
    judgedAbsenceDays: number;
    absenceLimitDays: number;
    reachedWithdrawalLine: boolean;
  }>;
};

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const supabase = getSupabaseServerClient();
  const [usersResult, reportsResult, summaryResult] = await Promise.all([
    supabase
      .from("app_users")
      .select("id,login_id,display_name,status")
      .eq("role", "student")
      .order("display_name"),
    supabase
      .from("attendance_reports")
      .select(
        "id,user_id,attendance_date,report_type,status,attendance_report_periods(period_number)",
      )
      .in("status", ["submitted", "public_pending"])
      .order("submitted_at", { ascending: false })
      .limit(50),
    supabase
      .from("training_absence_summary")
      .select(
        "user_id,actual_absence_days,judged_absence_days,remaining_absence_days,absence_limit_days,reached_withdrawal_line",
      ),
  ]);

  if (usersResult.error || reportsResult.error || summaryResult.error) {
    throw new Error("管理情報を取得できませんでした。");
  }

  const users = (usersResult.data ?? []) as AdminUserRow[];
  const reports = (reportsResult.data ?? []) as AdminReportRow[];
  const summaries = (summaryResult.data ?? []) as AdminSummaryRow[];
  const userMap = new Map(users.map((user) => [user.id, user]));
  const summaryMap = new Map(summaries.map((summary) => [summary.user_id, summary]));

  return {
    pendingCount: reports.length,
    warningCount: summaries.filter(
      (summary) =>
        !summary.reached_withdrawal_line &&
        Number(summary.remaining_absence_days) <= 2,
    ).length,
    withdrawalCount: summaries.filter(
      (summary) => summary.reached_withdrawal_line,
    ).length,
    studentCount: users.filter((user) => user.status === "active").length,
    reports: reports.map((report) => {
      const user = userMap.get(report.user_id);
      const summary = summaryMap.get(report.user_id);
      return {
        id: report.id,
        userId: report.user_id,
        studentName: user?.display_name ?? "不明な生徒",
        loginId: user?.login_id ?? "—",
        attendanceDate: report.attendance_date,
        reportType: report.report_type,
        status: report.status,
        periods: report.attendance_report_periods
          .map((period) => period.period_number)
          .sort((left, right) => left - right),
        actualAbsenceDays: Number(summary?.actual_absence_days ?? 0),
        judgedAbsenceDays: Number(summary?.judged_absence_days ?? 0),
        absenceLimitDays: Number(summary?.absence_limit_days ?? 0),
        reachedWithdrawalLine:
          summary?.reached_withdrawal_line ?? false,
      };
    }),
  };
}
