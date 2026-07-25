export type ReportType = 'absent' | 'late' | 'early_leave' | 'public_absence';

export type AttendanceReport = {
  id: string;
  date: string;
  type: ReportType;
  reason: string;
  periods: number[];
  status: 'confirmed' | 'pending' | 'approved';
  absenceDays: number;
};

export const student = {
  displayName: '山田 太郎',
  loginId: 'ST-2026-0142',
  courseName: 'Web制作実践コース',
  period: '2026年4月1日〜2026年9月30日',
};

export const attendanceSummary = {
  actualAbsenceDays: 3.5,
  judgedAbsenceDays: 4,
  absenceLimitDays: 11,
  remainingAbsenceDays: 7.5,
};

export const reports: AttendanceReport[] = [
  {
    id: 'report-1',
    date: '2026-07-18',
    type: 'late',
    reason: '電車遅延のため',
    periods: [1],
    status: 'confirmed',
    absenceDays: 0.5,
  },
  {
    id: 'report-2',
    date: '2026-07-07',
    type: 'public_absence',
    reason: '就職面接のため',
    periods: [3, 4],
    status: 'approved',
    absenceDays: 0,
  },
  {
    id: 'report-3',
    date: '2026-06-23',
    type: 'absent',
    reason: '体調不良のため',
    periods: [1, 2, 3, 4, 5, 6],
    status: 'confirmed',
    absenceDays: 1,
  },
  {
    id: 'report-4',
    date: '2026-06-12',
    type: 'early_leave',
    reason: '通院のため',
    periods: [5, 6],
    status: 'confirmed',
    absenceDays: 0.5,
  },
];

export const reportTypeLabels: Record<ReportType, string> = {
  absent: '欠席',
  late: '遅刻',
  early_leave: '早退',
  public_absence: '公欠',
};

export const statusLabels: Record<AttendanceReport['status'], string> = {
  confirmed: '確認済み',
  pending: '確認待ち',
  approved: '承認済み',
};
