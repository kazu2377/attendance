import { AppHeader } from "@/app/components/app-header";
import { AdminReportManager } from "@/app/components/admin-report-manager";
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
                <span className="eyebrow">REPORT MANAGEMENT</span>
                <h2>届出一覧</h2>
              </div>
              <p className="admin-count">利用中の生徒 {data.studentCount}名</p>
            </div>
            <AdminReportManager reports={data.reports} />
            <div className="training-settings">
              <div className="settings-copy">
                <span className="eyebrow">AUDIT TRAIL</span>
                <h2>最近の管理操作</h2>
                <p>
                  承認、却下、修正、取消は変更前後の内容と理由を保存します。
                </p>
              </div>
              <div className="audit-list">
                {data.auditLogs.length === 0 ? (
                  <p>管理操作の履歴はまだありません。</p>
                ) : (
                  data.auditLogs.slice(0, 8).map((log) => (
                    <article key={log.id}>
                      <div>
                        <strong>{auditActionLabel(log.action)}</strong>
                        <span>{log.actorName}</span>
                      </div>
                      <time dateTime={log.createdAt}>
                        {new Intl.DateTimeFormat("ja-JP", {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "Asia/Tokyo",
                        }).format(new Date(log.createdAt))}
                      </time>
                    </article>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function auditActionLabel(action: string) {
  const labels: Record<string, string> = {
    "attendance_report.created": "届出を作成",
    "attendance_report.confirmed": "届出を確認",
    "attendance_report.public_confirmed": "公欠を承認",
    "attendance_report.public_rejected": "公欠を却下",
    "attendance_report.adjusted": "届出を修正",
    "attendance_report.cancelled": "届出を取消",
  };
  return labels[action] ?? action;
}
