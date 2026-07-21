import Link from "next/link";
import { AppHeader } from "@/app/components/app-header";
import {
  formatDays,
  formatPeriods,
  reportStatusLabels,
  reportTypeLabels,
} from "@/lib/attendance/display";
import { getAbsenceWarningState } from "@/lib/attendance/warnings";
import { requireStudent } from "@/lib/auth/current-user";
import { getStudentDashboardData } from "@/lib/dashboard/student";

export const dynamic = "force-dynamic";

function statusClass(status: string) {
  if (status === "adjusted" || status === "cancelled") return "badge badge-muted";
  if (status === "confirmed" || status === "public_confirmed") {
    return "badge badge-success";
  }
  return "badge";
}

export default async function DashboardPage() {
  const user = await requireStudent();
  const data = await getStudentDashboardData(user);

  if (!data.enrollment || !data.summary) {
    return (
      <div className="app-shell">
        <AppHeader user={user} active="dashboard" />
        <main>
          <div className="empty-state container">
            <span className="eyebrow">TRAINING SETTINGS</span>
            <h1>訓練条件がまだ設定されていません</h1>
            <p>コース、訓練期間、欠席上限について管理者へ確認してください。</p>
          </div>
        </main>
      </div>
    );
  }

  const { enrollment, summary, reports } = data;
  const warningState = getAbsenceWarningState(
    summary.actualAbsenceDays,
    enrollment.absenceLimitDays,
  );
  const progress =
    enrollment.absenceLimitDays > 0
      ? Math.min(
          100,
          (summary.actualAbsenceDays / enrollment.absenceLimitDays) * 100,
        )
      : 0;
  const today = new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "long",
    timeZone: "Asia/Tokyo",
  }).format(new Date());

  return (
    <div className="app-shell">
      <AppHeader user={user} active="dashboard" />
      <main id="main">
        <section>
          <div className="dashboard-hero">
            <div className="hero-inner">
              <div className="hero-copy">
                <div className="hero-topline">
                  <span className="eyebrow eyebrow-dark">
                    {enrollment.courseName}・{enrollment.durationMonths}か月
                  </span>
                  <span
                    className={`status-badge status-safe${
                      summary.reachedWithdrawalLine ? " semantic-down" : ""
                    }`}
                  >
                    <i />{" "}
                    {summary.reachedWithdrawalLine
                      ? "退校ライン到達"
                      : "出席継続中"}
                  </span>
                </div>
                <h1>
                  退校ラインまで、
                  <br />
                  <strong>
                    {summary.reachedWithdrawalLine
                      ? "ライン到達"
                      : `あと${formatDays(summary.remainingAbsenceDays)}日`}
                  </strong>
                </h1>
                <p>
                  現在の実欠席は
                  <strong>{formatDays(summary.actualAbsenceDays)}日</strong>
                  です。参考値の「切り上げ時」は
                  <strong>{summary.judgedAbsenceDays}日</strong>
                  で、警告と退校基準は実欠席日数で判定します。
                </p>
                <div className="hero-actions">
                  <Link
                    className="button button-primary button-large"
                    href="/reports/new"
                  >
                    欠席届を出す
                  </Link>
                  <Link className="button button-dark" href="/history">
                    履歴を見る
                  </Link>
                </div>
              </div>
              <div className="status-stack" aria-label="欠席状況の概要">
                <article className="status-card status-card-back">
                  <span className="card-label">訓練期間の上限</span>
                  <strong className="number">
                    {formatDays(enrollment.absenceLimitDays)}日
                  </strong>
                  <small>管理者設定</small>
                </article>
                <article className="status-card">
                  <div className="card-title-row">
                    <span className="card-label">現在の欠席</span>
                  </div>
                  <strong className="number number-xl">
                    <span>{formatDays(summary.actualAbsenceDays)}</span>
                    <span>日</span>
                  </strong>
                  <div
                    className="progress-track"
                    role="progressbar"
                    aria-label="欠席上限の使用率"
                    aria-valuemin={0}
                    aria-valuemax={enrollment.absenceLimitDays}
                    aria-valuenow={summary.actualAbsenceDays}
                  >
                    <i style={{ width: `${progress}%` }} />
                  </div>
                  <div className="progress-labels">
                    <span>
                      {formatDays(summary.actualAbsenceDays)} /{" "}
                      {formatDays(enrollment.absenceLimitDays)}日
                    </span>
                    <span>{Math.round(progress)}%</span>
                  </div>
                  <div className="calculation-note">
                    <span>切り上げ時</span>
                    <strong className="number">
                      ⌈ {formatDays(summary.actualAbsenceDays)} ⌉ ={" "}
                      {summary.judgedAbsenceDays}日
                    </strong>
                  </div>
                </article>
              </div>
            </div>
          </div>
          <div className="content-band">
            <div className="container">
              {warningState.currentLevel ? (
                <aside
                  className={`absence-warning absence-warning-${warningState.currentLevel.key}`}
                  role="alert"
                  aria-labelledby="absence-warning-title"
                >
                  <div className="absence-warning-mark" aria-hidden="true">
                    !
                  </div>
                  <div>
                    <span className="eyebrow">ATTENDANCE NOTICE</span>
                    <h2 id="absence-warning-title">
                      {warningState.currentLevel.shortLabel}の対象です
                    </h2>
                    <p>{warningState.currentLevel.studentMessage}</p>
                  </div>
                  <dl>
                    <div>
                      <dt>実欠席</dt>
                      <dd className="number">
                        {formatDays(summary.actualAbsenceDays)}日
                      </dd>
                    </div>
                    <div>
                      <dt>今回の基準</dt>
                      <dd className="number">
                        {formatDays(
                          warningState.currentLevel.thresholdDays,
                        )}
                        日以上
                      </dd>
                    </div>
                  </dl>
                </aside>
              ) : null}
              <div className="section-heading">
                <div>
                  <span className="eyebrow">YOUR ATTENDANCE</span>
                  <h2>現在の出席状況</h2>
                </div>
                <p>{today}・全6時限</p>
              </div>
              <div className="metric-grid">
                <article className="metric-card">
                  <div className="metric-icon icon-blue">期</div>
                  <span>訓練期間</span>
                  <strong className="number">
                    <span>{enrollment.durationMonths}</span>
                    <span>か月</span>
                  </strong>
                  <small>
                    {enrollment.startDate}〜{enrollment.endDate}
                  </small>
                </article>
                <article className="metric-card">
                  <div className="metric-icon">欠</div>
                  <span>実欠席</span>
                  <strong className="number">
                    <span>{formatDays(summary.actualAbsenceDays)}</span>
                    <span>日</span>
                  </strong>
                  <small>訓練期間内の合計</small>
                </article>
                <article className="metric-card">
                  <div className="metric-icon">判</div>
                  <span>切り上げ時</span>
                  <strong className="number">
                    <span>{summary.judgedAbsenceDays}</span>
                    <span>日</span>
                  </strong>
                  <small>小数点以下切り上げ</small>
                </article>
                <article className="metric-card">
                  <div className="metric-icon">残</div>
                  <span>残り</span>
                  <strong className="number number-blue">
                    <span>{formatDays(summary.remainingAbsenceDays)}</span>
                    <span>日</span>
                  </strong>
                  <small>設定上限まで</small>
                </article>
              </div>
            </div>
          </div>
          <div className="content-band surface-soft">
            <div className="container">
              <div className="split-heading">
                <div>
                  <span className="eyebrow">RECENT ACTIVITY</span>
                  <h2>最近の届出</h2>
                </div>
                <Link className="button button-secondary" href="/history">
                  すべて見る
                </Link>
              </div>
              <div className="table-card">
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>日付</th>
                        <th>区分</th>
                        <th>対象時限</th>
                        <th>換算</th>
                        <th>状態</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reports.length === 0 ? (
                        <tr>
                          <td colSpan={5}>まだ届出はありません。</td>
                        </tr>
                      ) : (
                        reports.slice(0, 3).map((report) => (
                          <tr key={report.id}>
                            <td>
                              <strong>
                                {report.attendanceDate.replaceAll("-", ".")}
                              </strong>
                              <small>{report.reason}</small>
                            </td>
                            <td>
                              {reportTypeLabels[report.reportType] ??
                                report.reportType}
                            </td>
                            <td className="number">
                              {formatPeriods(report.periods)}
                            </td>
                            <td className="number">
                              {report.reportType === "public_absence"
                                ? "対象外"
                                : `${formatDays(report.absenceDays)}日`}
                            </td>
                            <td>
                              <span className={statusClass(report.status)}>
                                {reportStatusLabels[report.status] ??
                                  report.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <p className="rule-note">
                <span aria-hidden="true">i</span>
                1〜3時限の欠席は0.5日、4時限以上の欠席は1.0日です。同じ日の欠席時限は合算して判定します。
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
