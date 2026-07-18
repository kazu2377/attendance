import { AppHeader } from "@/app/components/app-header";
import {
  formatDays,
  formatPeriods,
  reportStatusLabels,
  reportTypeLabels,
} from "@/lib/attendance/display";
import { requireAdmin } from "@/lib/auth/current-user";
import { getAdminDashboardData } from "@/lib/dashboard/admin";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requireAdmin();
  const data = await getAdminDashboardData();

  return (
    <div className="app-shell">
      <AppHeader user={user} active="admin" />
      <main id="main">
        <div className="admin-hero">
          <div className="container">
            <span className="eyebrow eyebrow-dark">ADMIN CONSOLE</span>
            <div className="admin-hero-row">
              <div>
                <h1>管理ダッシュボード</h1>
                <p>
                  届出の確認と、退校ラインに近い生徒の状況を確認できます。
                </p>
              </div>
              <button
                className="button button-primary"
                type="button"
                disabled
                title="ユーザー登録は次の実装段階です"
              >
                ユーザーを登録
              </button>
            </div>
            <div className="admin-metrics">
              <article>
                <span>未確認の届出</span>
                <strong className="number">{data.pendingCount}</strong>
                <small>確認待ち</small>
              </article>
              <article>
                <span>要注意</span>
                <strong className="number">{data.warningCount}</strong>
                <small>残り2日以下</small>
              </article>
              <article>
                <span>退校ライン到達</span>
                <strong className="number semantic-down">
                  {data.withdrawalCount}
                </strong>
                <small>確認が必要です</small>
              </article>
            </div>
          </div>
        </div>
        <div className="content-band">
          <div className="container">
            <div className="split-heading">
              <div>
                <span className="eyebrow">REQUIRES ATTENTION</span>
                <h2>確認が必要な届出</h2>
              </div>
              <p className="admin-count">利用中の生徒 {data.studentCount}名</p>
            </div>
            <div className="admin-list">
              {data.reports.length === 0 ? (
                <div className="empty-admin-row">
                  現在、確認待ちの届出はありません。
                </div>
              ) : (
                data.reports.map((report) => (
                  <article
                    className={`admin-row${
                      report.reachedWithdrawalLine ? " danger-row" : ""
                    }`}
                    key={report.id}
                  >
                    <div className="student-cell">
                      <span className="student-avatar">
                        {report.studentName.slice(0, 1)}
                      </span>
                      <p>
                        <strong>{report.studentName}</strong>
                        <small>{report.loginId}</small>
                      </p>
                    </div>
                    <div>
                      <span className="row-label">届出</span>
                      <strong>
                        {report.attendanceDate}・
                        {reportTypeLabels[report.reportType] ??
                          report.reportType}
                        ・{formatPeriods(report.periods)}
                      </strong>
                      <small className="course-caption">
                        {reportStatusLabels[report.status] ?? report.status}
                      </small>
                    </div>
                    <div>
                      <span className="row-label">実欠席</span>
                      <strong className="number">
                        {formatDays(report.actualAbsenceDays)}日
                      </strong>
                    </div>
                    <div>
                      <span className="row-label">判定</span>
                      <strong
                        className={`number${
                          report.reachedWithdrawalLine ? " semantic-down" : ""
                        }`}
                      >
                        {report.judgedAbsenceDays} /{" "}
                        {formatDays(report.absenceLimitDays)}日
                      </strong>
                    </div>
                    <div className="row-actions">
                      <button
                        className="button button-secondary"
                        type="button"
                        disabled
                        title="修正機能は次の実装段階です"
                      >
                        修正
                      </button>
                      <button
                        className="button button-primary"
                        type="button"
                        disabled
                        title="確認機能は次の実装段階です"
                      >
                        確認
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
            <div className="training-settings">
              <div className="settings-copy">
                <span className="eyebrow">NEXT IMPLEMENTATION</span>
                <h2>管理操作は次の段階です</h2>
                <p>
                  この画面は管理者として認証された場合だけ、サーバーから返されます。届出の修正・取消、公欠確認、ユーザーと訓練条件の変更は次の実装で追加します。
                </p>
              </div>
              <div className="settings-form settings-placeholder">
                <strong>現在は安全な閲覧専用</strong>
                <p>
                  管理操作用のServer Actionと監査履歴を実装してから、各操作ボタンを有効にします。
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
