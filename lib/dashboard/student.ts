import "server-only";

import type { SessionUser } from "@/lib/auth/session";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type ReportRow = {
  id: string;
  attendance_date: string;
  report_type: string;
  reason: string;
  note: string | null;
  status: string;
  submitted_at: string;
  attendance_report_periods: Array<{ period_number: number }>;
};

export type StudentReport = {
  id: string;
  attendanceDate: string;
  reportType: string;
  reason: string;
  note: string | null;
  status: string;
  submittedAt: string;
  periods: number[];
  absenceDays: number;
};

export type StudentDashboardData = {
  user: SessionUser;
  enrollment: null | {
    id: string;
    courseName: string;
    durationMonths: number;
    startDate: string;
    endDate: string;
    absenceLimitDays: number;
  };
  summary?: {
    actualAbsenceDays: number;
    judgedAbsenceDays: number;
    remainingAbsenceDays: number;
    reachedWithdrawalLine: boolean;
  };
  reports: StudentReport[];
};

export async function getStudentDashboardData(
  user: SessionUser,
): Promise<StudentDashboardData> {
  const supabase = getSupabaseServerClient();
  const { data: enrollment, error: enrollmentError } = await supabase
    .from("training_enrollments")
    .select(
      "id,course_name_snapshot,duration_months,start_date,end_date,absence_limit_days,status",
    )
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (enrollmentError) {
    throw new Error("訓練情報を取得できませんでした。");
  }

  if (!enrollment) {
    return { user, enrollment: null, reports: [] };
  }

  const [summaryResult, reportsResult, dailyResult] = await Promise.all([
    supabase
      .from("training_absence_summary")
      .select(
        "actual_absence_days,judged_absence_days,remaining_absence_days,reached_withdrawal_line",
      )
      .eq("training_enrollment_id", enrollment.id)
      .maybeSingle(),
    supabase
      .from("attendance_reports")
      .select(
        "id,attendance_date,report_type,reason,note,status,submitted_at,attendance_report_periods(period_number)",
      )
      .eq("user_id", user.id)
      .eq("training_enrollment_id", enrollment.id)
      .order("attendance_date", { ascending: false })
      .order("submitted_at", { ascending: false })
      .limit(100),
    supabase
      .from("attendance_daily_totals")
      .select("attendance_date,absence_days")
      .eq("training_enrollment_id", enrollment.id),
  ]);

  if (summaryResult.error || reportsResult.error || dailyResult.error) {
    throw new Error("欠席情報を取得できませんでした。");
  }

  const dailyTotals = new Map(
    (dailyResult.data ?? []).map((row) => [
      row.attendance_date,
      Number(row.absence_days),
    ]),
  );
  const reports = ((reportsResult.data ?? []) as unknown as ReportRow[]).map((report) => ({
    id: report.id,
    attendanceDate: report.attendance_date,
    reportType: report.report_type,
    reason: report.reason,
    note: report.note,
    status: report.status,
    submittedAt: report.submitted_at,
    periods: report.attendance_report_periods
      .map((period) => period.period_number)
      .sort((left, right) => left - right),
    absenceDays:
      report.report_type === "public_absence"
        ? 0
        : (dailyTotals.get(report.attendance_date) ?? 0),
  }));

  const summary = summaryResult.data ?? {
    actual_absence_days: 0,
    judged_absence_days: 0,
    remaining_absence_days: Number(enrollment.absence_limit_days),
    reached_withdrawal_line: false,
  };

  return {
    user,
    enrollment: {
      id: enrollment.id,
      courseName: enrollment.course_name_snapshot,
      durationMonths: enrollment.duration_months,
      startDate: enrollment.start_date,
      endDate: enrollment.end_date,
      absenceLimitDays: Number(enrollment.absence_limit_days),
    },
    summary: {
      actualAbsenceDays: Number(summary.actual_absence_days),
      judgedAbsenceDays: Number(summary.judged_absence_days),
      remainingAbsenceDays: Number(summary.remaining_absence_days),
      reachedWithdrawalLine: summary.reached_withdrawal_line,
    },
    reports,
  };
}
