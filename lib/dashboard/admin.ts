import "server-only";

import { getSupabaseServerClient } from "@/lib/supabase/server";

type AdminUserRow = {
  id: string;
  login_id: string;
  display_name: string;
  role: string;
  status: string;
};

type AdminReportRow = {
  id: string;
  user_id: string;
  attendance_date: string;
  report_type: string;
  reason: string;
  note: string | null;
  status: string;
  submitted_at: string;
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

type AdminAuditRow = {
  id: number;
  actor_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type AdminReport = {
  id: string;
  userId: string;
  studentName: string;
  loginId: string;
  attendanceDate: string;
  reportType: string;
  reason: string;
  note: string | null;
  status: string;
  submittedAt: string;
  periods: number[];
  actualAbsenceDays: number;
  judgedAbsenceDays: number;
  absenceLimitDays: number;
  reachedWithdrawalLine: boolean;
};

export type AdminDashboardData = {
  pendingCount: number;
  warningCount: number;
  withdrawalCount: number;
  studentCount: number;
  reports: AdminReport[];
  auditLogs: Array<{
    id: number;
    actorName: string;
    action: string;
    resourceType: string;
    resourceId: string | null;
    metadata: Record<string, unknown>;
    createdAt: string;
  }>;
};

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const supabase = getSupabaseServerClient();
  const [
    usersResult,
    reportsResult,
    summaryResult,
    pendingCountResult,
    auditResult,
  ] = await Promise.all([
    supabase
      .from("app_users")
      .select("id,login_id,display_name,role,status")
      .order("display_name"),
    supabase
      .from("attendance_reports")
      .select(
        "id,user_id,attendance_date,report_type,reason,note,status,submitted_at,attendance_report_periods(period_number)",
      )
      .order("submitted_at", { ascending: false })
      .limit(100),
    supabase
      .from("training_absence_summary")
      .select(
        "user_id,actual_absence_days,judged_absence_days,remaining_absence_days,absence_limit_days,reached_withdrawal_line",
      ),
    supabase
      .from("attendance_reports")
      .select("id", { count: "exact", head: true })
      .in("status", ["submitted", "public_pending"]),
    supabase
      .from("audit_logs")
      .select(
        "id,actor_user_id,action,resource_type,resource_id,metadata,created_at",
      )
      .like("action", "attendance_report.%")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (
    usersResult.error ||
    reportsResult.error ||
    summaryResult.error ||
    pendingCountResult.error ||
    auditResult.error
  ) {
    throw new Error("管理情報を取得できませんでした。");
  }

  const users = (usersResult.data ?? []) as AdminUserRow[];
  const reports = (reportsResult.data ?? []) as AdminReportRow[];
  const summaries = (summaryResult.data ?? []) as AdminSummaryRow[];
  const auditLogs = (auditResult.data ?? []) as AdminAuditRow[];
  const userMap = new Map(users.map((user) => [user.id, user]));
  const summaryMap = new Map(summaries.map((summary) => [summary.user_id, summary]));

  return {
    pendingCount: pendingCountResult.count ?? 0,
    warningCount: summaries.filter(
      (summary) =>
        !summary.reached_withdrawal_line &&
        Number(summary.remaining_absence_days) <= 2,
    ).length,
    withdrawalCount: summaries.filter(
      (summary) => summary.reached_withdrawal_line,
    ).length,
    studentCount: users.filter(
      (user) => user.role === "student" && user.status === "active",
    ).length,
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
        reason: report.reason,
        note: report.note,
        status: report.status,
        submittedAt: report.submitted_at,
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
    auditLogs: auditLogs.map((log) => ({
      id: log.id,
      actorName: log.actor_user_id
        ? (userMap.get(log.actor_user_id)?.display_name ?? "不明なユーザー")
        : "システム",
      action: log.action,
      resourceType: log.resource_type,
      resourceId: log.resource_id,
      metadata: log.metadata,
      createdAt: log.created_at,
    })),
  };
}
