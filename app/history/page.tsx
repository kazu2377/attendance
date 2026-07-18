import Link from "next/link";
import { AppHeader } from "@/app/components/app-header";
import { HistoryTable } from "@/app/components/history-table";
import { requireStudent } from "@/lib/auth/current-user";
import { getStudentDashboardData } from "@/lib/dashboard/student";

export const dynamic = "force-dynamic";

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ submitted?: string }>;
}) {
  const user = await requireStudent();
  const data = await getStudentDashboardData(user);
  const query = await searchParams;

  return (
    <div className="app-shell">
      <AppHeader user={user} active="history" />
      <main id="main">
        <div className="page-hero">
          <div className="container page-hero-inner">
            <div>
              <span className="eyebrow">YOUR HISTORY</span>
              <h1>届出の履歴</h1>
              <p>提出済みの記録を確認できます。本人による編集・取消はできません。</p>
            </div>
            <Link className="button button-primary" href="/reports/new">
              新しい欠席届
            </Link>
          </div>
        </div>
        <div className="content-band">
          <div className="container">
            {query.submitted === "1" ? (
              <p className="page-message" role="status">
                欠席届を提出しました。
              </p>
            ) : null}
            <HistoryTable reports={data.reports} />
          </div>
        </div>
      </main>
    </div>
  );
}
