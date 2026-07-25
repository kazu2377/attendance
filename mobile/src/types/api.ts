export type ReportType = 'absent' | 'late' | 'early_leave' | 'public_absence';

export type SessionUser = {
  id: string;
  loginId: string;
  displayName: string;
  role: 'student';
  passwordChangeRequired: boolean;
};

export type StudentReport = {
  id: string;
  attendanceDate: string;
  reportType: ReportType;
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

export type LoginResponse = {
  token: string;
  expiresAt: string;
  user: Omit<SessionUser, 'id'>;
};

export type SubmitReportInput = {
  attendanceDate: string;
  reportType: ReportType;
  reason: string;
  note: string;
  periods: number[];
};

export const reportTypeLabels: Record<ReportType, string> = {
  absent: '欠席',
  late: '遅刻',
  early_leave: '早退',
  public_absence: '公欠',
};

export const reportStatusLabels: Record<string, string> = {
  submitted: '受付済み',
  confirmed: '確認済み',
  adjusted: '管理者修正',
  cancelled: '取消済み',
  public_pending: '公欠確認待ち',
  public_confirmed: '公欠確認済み',
  public_rejected: '公欠却下',
};
