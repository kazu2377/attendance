import { AppHeader } from "@/app/components/app-header";
import { AdminReportManager } from "@/app/components/admin-report-manager";
import { AdminStudentRegistration } from "@/app/components/admin-student-registration";
import { AdminUserManager } from "@/app/components/admin-user-manager";
import { AdminCourseManager } from "@/app/components/admin-course-manager";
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
              <AdminStudentRegistration courses={data.courses} />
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
                <small>管理者の対応待ち</small>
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
            <div className="split-heading student-management-heading">
              <div>
                <span className="eyebrow">STUDENT MANAGEMENT</span>
                <h2>受講生と訓練条件</h2>
              </div>
              <p className="admin-count">
                登録済み {data.students.length}名・利用中 {data.studentCount}名
              </p>
            </div>
            <AdminUserManager students={data.students} courses={data.courses} />
            <div className="split-heading">
              <div>
                <span className="eyebrow">REPORT MANAGEMENT</span>
                <h2>届出一覧</h2>
              </div>
              <p className="admin-count">利用中の生徒 {data.studentCount}名</p>
            </div>
            <AdminReportManager reports={data.reports} />
            <AdminCourseManager />
            <div className="training-settings">
              <div className="settings-copy">
                <span className="eyebrow">AUDIT TRAIL</span>
                <h2>最近の操作とセキュリティイベント</h2>
                <p>
                  管理操作に加え、ログイン失敗、ログアウト、権限拒否も保存します。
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
    "student.created": "生徒と訓練条件を登録",
    "student.enrollment_updated": "訓練条件を変更",
    "auth.login": "ログイン",
    "auth.login_failed": "ログイン失敗",
    "auth.login_rate_limited": "ログイン試行を制限",
    "auth.logout": "ログアウト",
    "authorization.denied": "権限のない操作を拒否",
    "auth.initial_password_changed": "初回パスワードを変更",
    "user.suspended": "受講生を利用停止",
    "user.graduated": "受講生を修了",
    "user.withdrawn": "受講生を退校",
    "user.role_changed": "権限を変更",
    "user.password_reset": "パスワードを再設定",
    "course.created": "コースを登録",
    "course.updated": "コースを変更",
    "course.deactivated": "コースを利用停止",
    "course.reactivated": "コースを再開",
    "attendance_intervention.completed": "欠席警告への対応を記録",
    "attendance_intervention.reopened": "欠席警告を未対応に戻す",
  };
  return labels[action] ?? action;
}
