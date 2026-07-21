import "server-only";

import { getSupabaseServerClient } from "@/lib/supabase/server";

type AdminUserRow = {
  id: string;
  login_id: string;
  display_name: string;
  role: string;
  status: string;
  password_change_required: boolean;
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
  training_enrollment_id: string;
  user_id: string;
  course_name_snapshot: string;
  start_date: string;
  end_date: string;
  actual_absence_days: number | string;
  judged_absence_days: number;
  remaining_absence_days: number | string;
  absence_limit_days: number | string;
  reached_withdrawal_line: boolean;
};

type AdminEnrollmentRow = {
  id: string;
  user_id: string;
  course_id: string;
  course_name_snapshot: string;
  duration_months: number;
  start_date: string;
  end_date: string;
  absence_limit_days: number | string;
  status: string;
  updated_at: string;
};

type AdminCourseRow = {
  id: string;
  name: string;
  default_duration_months: number;
  default_absence_limit_days: number | string;
  active: boolean;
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

export type AdminCourse = {
  id: string;
  name: string;
  defaultDurationMonths: number;
  defaultAbsenceLimitDays: number;
};

export type AdminStudent = {
  id: string;
  loginId: string;
  displayName: string;
  status: string;
  enrollmentId: string | null;
  courseId: string | null;
  courseName: string | null;
  durationMonths: number | null;
  startDate: string | null;
  endDate: string | null;
  absenceLimitDays: number | null;
  actualAbsenceDays: number;
  judgedAbsenceDays: number;
  reachedWithdrawalLine: boolean;
  enrollmentUpdatedAt: string | null;
};

export type AdminDashboardData = {
  pendingCount: number;
  warningCount: number;
  withdrawalCount: number;
  studentCount: number;
  courses: AdminCourse[];
  students: AdminStudent[];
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
    coursesResult,
    enrollmentsResult,
    reportsResult,
    summaryResult,
    pendingCountResult,
    auditResult,
  ] = await Promise.all([
    supabase
      .from("app_users")
      .select(
        "id,login_id,display_name,role,status,password_change_required",
      )
      .order("display_name"),
    supabase
      .from("training_courses")
      .select(
        "id,name,default_duration_months,default_absence_limit_days,active",
      )
      .eq("active", true)
      .order("name"),
    supabase
      .from("training_enrollments")
      .select(
        "id,user_id,course_id,course_name_snapshot,duration_months,start_date,end_date,absence_limit_days,status,updated_at",
      )
      .eq("status", "active")
      .order("created_at", { ascending: false }),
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
        "training_enrollment_id,user_id,course_name_snapshot,start_date,end_date,actual_absence_days,judged_absence_days,remaining_absence_days,absence_limit_days,reached_withdrawal_line",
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
      .in("action", [
        "attendance_report.confirmed",
        "attendance_report.public_confirmed",
        "attendance_report.public_rejected",
        "attendance_report.adjusted",
        "attendance_report.cancelled",
        "student.created",
        "student.enrollment_updated",
        "auth.login_failed",
        "auth.login_rate_limited",
        "auth.logout",
        "authorization.denied",
        "auth.initial_password_changed",
        "user.suspended",
        "user.graduated",
        "user.withdrawn",
        "user.role_changed",
        "user.password_reset",
        "course.created",
        "course.updated",
        "course.deactivated",
        "course.reactivated",
      ])
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (
    usersResult.error ||
    coursesResult.error ||
    enrollmentsResult.error ||
    reportsResult.error ||
    summaryResult.error ||
    pendingCountResult.error ||
    auditResult.error
  ) {
    throw new Error("管理情報を取得できませんでした。");
  }

  const users = (usersResult.data ?? []) as AdminUserRow[];
  const courses = (coursesResult.data ?? []) as AdminCourseRow[];
  const enrollments = (enrollmentsResult.data ?? []) as AdminEnrollmentRow[];
  const reports = (reportsResult.data ?? []) as unknown as AdminReportRow[];
  const summaries = (summaryResult.data ?? []) as AdminSummaryRow[];
  const auditLogs = (auditResult.data ?? []) as AdminAuditRow[];
  const userMap = new Map(users.map((user) => [user.id, user]));
  const summaryMap = new Map(
    summaries.map((summary) => [summary.training_enrollment_id, summary]),
  );
  const enrollmentMap = new Map(
    enrollments.map((enrollment) => [enrollment.user_id, enrollment]),
  );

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
    courses: courses.map((course) => ({
      id: course.id,
      name: course.name,
      defaultDurationMonths: course.default_duration_months,
      defaultAbsenceLimitDays: Number(course.default_absence_limit_days),
    })),
    students: users
      .filter((user) => user.role === "student")
      .map((student) => {
        const enrollment = enrollmentMap.get(student.id);
        const summary = enrollment
          ? summaryMap.get(enrollment.id)
          : undefined;
        return {
          id: student.id,
          loginId: student.login_id,
          displayName: student.display_name,
          status: student.status,
          passwordChangeRequired: student.password_change_required,
          enrollmentId: enrollment?.id ?? null,
          courseId: enrollment?.course_id ?? null,
          courseName: enrollment?.course_name_snapshot ?? null,
          durationMonths: enrollment?.duration_months ?? null,
          startDate: enrollment?.start_date ?? null,
          endDate: enrollment?.end_date ?? null,
          absenceLimitDays: enrollment
            ? Number(enrollment.absence_limit_days)
            : null,
          actualAbsenceDays: Number(summary?.actual_absence_days ?? 0),
          judgedAbsenceDays: Number(summary?.judged_absence_days ?? 0),
          reachedWithdrawalLine:
            summary?.reached_withdrawal_line ?? false,
          enrollmentUpdatedAt: enrollment?.updated_at ?? null,
        };
      })
      .sort((left, right) =>
        left.displayName.localeCompare(right.displayName, "ja"),
      ),
    reports: reports.map((report) => {
      const user = userMap.get(report.user_id);
      const activeEnrollment = enrollmentMap.get(report.user_id);
      const summary = activeEnrollment
        ? summaryMap.get(activeEnrollment.id)
        : undefined;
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
