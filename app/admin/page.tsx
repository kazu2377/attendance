import { AppHeader } from "@/app/components/app-header";
import { AdminReportManager } from "@/app/components/admin-report-manager";
import { AdminStudentRegistration } from "@/app/components/admin-student-registration";
import { requireAdmin } from "@/lib/auth/current-user";
import { formatDays } from "@/lib/attendance/display";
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
            <div className="split-heading student-management-heading">
              <div>
                <span className="eyebrow">STUDENT MANAGEMENT</span>
                <h2>受講生と訓練条件</h2>
              </div>
              <p className="admin-count">
                登録済み {data.students.length}名・利用中 {data.studentCount}名
              </p>
            </div>
            <div className="student-admin-list">
              {data.students.length === 0 ? (
                <div className="empty-admin-row">
                  登録済みの受講生はいません。
                </div>
              ) : (
                data.students.map((student) => (
                  <article
                    className={
                      student.reachedWithdrawalLine ? "danger-row" : undefined
                    }
                    key={student.id}
                  >
                    <div className="student-cell">
                      <span className="student-avatar">
                        {student.displayName.slice(0, 1)}
                      </span>
                      <p>
                        <strong>{student.displayName}</strong>
                        <small>{student.loginId}</small>
                        {student.passwordChangeRequired ? (
                          <small className="course-caption">
                            初回パスワード変更待ち
                          </small>
                        ) : null}
                      </p>
                    </div>
                    <div>
                      <span className="row-label">コース</span>
                      <strong>{student.courseName ?? "訓練条件未設定"}</strong>
                      {student.durationMonths ? (
                        <small className="course-caption">
                          {student.durationMonths}か月
                        </small>
                      ) : null}
                    </div>
                    <div>
                      <span className="row-label">訓練期間</span>
                      <strong>
                        {student.startDate && student.endDate
                          ? `${student.startDate} 〜 ${student.endDate}`
                          : "—"}
                      </strong>
                    </div>
                    <div>
                      <span className="row-label">欠席</span>
                      <strong className="number">
                        {formatDays(student.actualAbsenceDays)} /{" "}
                        {student.absenceLimitDays === null
                          ? "—"
                          : formatDays(student.absenceLimitDays)}
                        日
                      </strong>
                      <small className="course-caption">
                        判定 {student.judgedAbsenceDays}日
                      </small>
                    </div>
                    <span
                      className={`badge ${
                        student.status === "active"
                          ? "badge-success"
                          : "badge-muted"
                      }`}
                    >
                      {studentStatusLabel(student.status)}
                    </span>
                  </article>
                ))
              )}
            </div>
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
                  届出管理と生徒登録の実行者・対象・変更内容を保存します。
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
    "auth.initial_password_changed": "初回パスワードを変更",
  };
  return labels[action] ?? action;
}

function studentStatusLabel(status: string) {
  const labels: Record<string, string> = {
    active: "利用中",
    suspended: "利用停止",
    graduated: "修了",
    withdrawn: "退校",
  };
  return labels[status] ?? status;
}
