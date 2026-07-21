export const absenceWarningLevels = [
  {
    key: "notice_5",
    trainingRatio: 0.05,
    limitRatio: 0.25,
    shortLabel: "0.5割告知",
    actionLabel: "告知",
    studentMessage:
      "欠席が全訓練日数の5%に達しました。今後の出席予定を確認してください。",
  },
  {
    key: "warning_10",
    trainingRatio: 0.1,
    limitRatio: 0.5,
    shortLabel: "1割・第1回警告",
    actionLabel: "第1回警告通知書を交付",
    studentMessage:
      "欠席が全訓練日数の10%に達しました。第1回警告通知書の対象です。",
  },
  {
    key: "warning_15",
    trainingRatio: 0.15,
    limitRatio: 0.75,
    shortLabel: "1.5割・第2回警告",
    actionLabel: "第2回警告通知書を交付",
    studentMessage:
      "欠席が全訓練日数の15%に達しました。第2回警告通知書の対象です。",
  },
  {
    key: "withdrawal_20",
    trainingRatio: 0.2,
    limitRatio: 1,
    shortLabel: "2割・退校",
    actionLabel: "退校手続きを確認",
    studentMessage:
      "欠席が退校基準に達しました。至急、管理者へ確認してください。",
  },
] as const;

export type AbsenceWarningLevel = (typeof absenceWarningLevels)[number];
export type AbsenceWarningKey = AbsenceWarningLevel["key"];

export type AbsenceWarningState = {
  currentLevel: (AbsenceWarningLevel & { thresholdDays: number }) | null;
  reachedLevels: Array<AbsenceWarningLevel & { thresholdDays: number }>;
  thresholds: Array<AbsenceWarningLevel & { thresholdDays: number }>;
};

/**
 * 欠席上限は全訓練日数の20%として管理されるため、上限の25/50/75/100%
 * がそれぞれ全訓練日数の5/10/15/20%に相当する。
 */
export function getAbsenceWarningState(
  actualAbsenceDays: number,
  absenceLimitDays: number,
): AbsenceWarningState {
  if (
    !Number.isFinite(actualAbsenceDays) ||
    !Number.isFinite(absenceLimitDays) ||
    actualAbsenceDays < 0 ||
    absenceLimitDays <= 0
  ) {
    return { currentLevel: null, reachedLevels: [], thresholds: [] };
  }

  const thresholds = absenceWarningLevels.map((level) => ({
    ...level,
    thresholdDays: absenceLimitDays * level.limitRatio,
  }));
  const reachedLevels = thresholds.filter(
    (level) => actualAbsenceDays >= level.thresholdDays,
  );

  return {
    thresholds,
    reachedLevels,
    currentLevel: reachedLevels.at(-1) ?? null,
  };
}
