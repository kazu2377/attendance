export const reportTypeLabels: Record<string, string> = {
  absent: "欠席",
  late: "遅刻",
  early_leave: "早退",
  public_absence: "公欠",
};

export const reportStatusLabels: Record<string, string> = {
  submitted: "受付済み",
  confirmed: "確認済み",
  adjusted: "管理者修正",
  cancelled: "取消済み",
  public_pending: "公欠確認待ち",
  public_confirmed: "公欠確認済み",
  public_rejected: "公欠却下",
};

export function formatDays(value: number) {
  return Number.isInteger(value)
    ? String(value)
    : value.toFixed(2).replace(/0+$/u, "").replace(/\.$/u, "");
}

export function formatPeriods(periods: number[]) {
  if (periods.length === 0) return "未選択";
  if (periods.length === 1) return `${periods[0]}限`;

  const consecutive = periods.every(
    (value, index) => index === 0 || value === periods[index - 1] + 1,
  );
  return consecutive
    ? `${periods[0]}–${periods.at(-1)}限`
    : `${periods.join("・")}限`;
}

export function absenceConversion(reportType: string, periodCount: number) {
  if (reportType === "public_absence" || periodCount === 0) return 0;
  return periodCount >= 4 ? 1 : 0.5;
}
