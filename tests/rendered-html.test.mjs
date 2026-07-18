import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${path}`, {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the Next.js login screen", async () => {
  const response = await render("/login");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html lang="ja">/i);
  assert.match(html, /<title>Attend \| 欠席管理<\/title>/i);
  assert.match(html, /おかえりなさい/);
  assert.match(html, /学籍番号または管理者ID/);
  assert.doesNotMatch(html, /src="\/mockup\/index\.html"/i);
  assert.doesNotMatch(html, /attend-demo/i);
});

test("protected role routes redirect anonymous users to login", async () => {
  for (const path of [
    "/dashboard",
    "/history",
    "/reports/new",
    "/admin",
    "/password/change",
  ]) {
    const response = await render(path);
    assert.ok(
      [302, 303, 307, 308].includes(response.status),
      `${path} should redirect, received ${response.status}`,
    );
    assert.equal(new URL(response.headers.get("location")).pathname, "/login");
  }
});

test("keeps Supabase access server-only and the absence rule in SQL", async () => {
  const [
    serverClient,
    migration,
    adminMigration,
    studentRegistrationMigration,
    envExample,
    reportsRoute,
    adminReportsRoute,
    adminStudentsRoute,
    passwordRoute,
    passwordMigration,
    currentUser,
    session,
    reportForm,
    historyPage,
    studentPage,
    adminPage,
    passwordPage,
  ] =
    await Promise.all([
      readFile(
        new URL("../lib/supabase/server.ts", import.meta.url),
        "utf8",
      ),
      readFile(
        new URL(
          "../supabase/migrations/20260717000000_initial_attendance_schema.sql",
          import.meta.url,
        ),
        "utf8",
      ),
      readFile(
        new URL(
          "../supabase/migrations/20260718093000_admin_report_management.sql",
          import.meta.url,
        ),
        "utf8",
      ),
      readFile(
        new URL(
          "../supabase/migrations/20260718113000_admin_student_registration.sql",
          import.meta.url,
        ),
        "utf8",
      ),
      readFile(new URL("../.env.example", import.meta.url), "utf8"),
      readFile(new URL("../app/api/reports/route.ts", import.meta.url), "utf8"),
      readFile(
        new URL(
          "../app/api/admin/reports/actions/route.ts",
          import.meta.url,
        ),
        "utf8",
      ),
      readFile(
        new URL("../app/api/admin/students/route.ts", import.meta.url),
        "utf8",
      ),
      readFile(
        new URL("../app/api/auth/password/route.ts", import.meta.url),
        "utf8",
      ),
      readFile(
        new URL(
          "../supabase/migrations/20260718150000_initial_password_change.sql",
          import.meta.url,
        ),
        "utf8",
      ),
      readFile(
        new URL("../lib/auth/current-user.ts", import.meta.url),
        "utf8",
      ),
      readFile(new URL("../lib/auth/session.ts", import.meta.url), "utf8"),
      readFile(
        new URL("../app/components/report-form.tsx", import.meta.url),
        "utf8",
      ),
      readFile(new URL("../app/history/page.tsx", import.meta.url), "utf8"),
      readFile(new URL("../app/dashboard/page.tsx", import.meta.url), "utf8"),
      readFile(new URL("../app/admin/page.tsx", import.meta.url), "utf8"),
      readFile(
        new URL("../app/password/change/page.tsx", import.meta.url),
        "utf8",
      ),
    ]);

  assert.match(serverClient, /import "server-only"/);
  assert.match(serverClient, /process\.env\.SUPABASE_URL/);
  assert.match(serverClient, /process\.env\.SUPABASE_SECRET_KEY/);
  assert.match(serverClient, /process\.env\.SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(serverClient, /persistSession:\s*false/);
  assert.doesNotMatch(serverClient, /NEXT_PUBLIC_/);
  assert.doesNotMatch(envExample, /NEXT_PUBLIC_/);

  assert.match(
    migration,
    /count\(distinct periods\.period_number\) between 1 and 3 then 0\.5/i,
  );
  assert.match(
    migration,
    /count\(distinct periods\.period_number\) >= 4 then 1\.0/i,
  );
  assert.match(migration, /ceil\(coalesce\(sum\(daily\.absence_days\)/i);
  assert.match(
    migration,
    /alter table public\.app_users enable row level security/i,
  );
  assert.match(
    migration,
    /revoke all on table public\.app_users from anon, authenticated/i,
  );
  assert.match(reportsRoute, /getSessionUser\(request\)/);
  assert.match(reportsRoute, /user\.role !== "student"/);
  assert.match(reportsRoute, /"create_attendance_report"/);
  assert.doesNotMatch(reportsRoute, /export async function (PATCH|DELETE)/);
  assert.match(adminReportsRoute, /assertSameOrigin\(request\)/);
  assert.match(adminReportsRoute, /user\.role !== "admin"/);
  assert.match(adminReportsRoute, /"manage_attendance_report"/);
  assert.match(adminStudentsRoute, /assertSameOrigin\(request\)/);
  assert.match(adminStudentsRoute, /user\.role !== "admin"/);
  assert.match(adminStudentsRoute, /hashPassword\(password\)/);
  assert.match(adminStudentsRoute, /"create_student_with_enrollment"/);
  assert.match(passwordRoute, /assertSameOrigin\(request\)/);
  assert.match(passwordRoute, /getSessionUser\(request\)/);
  assert.match(passwordRoute, /verifyPassword\(/);
  assert.match(passwordRoute, /hashPassword\(newPassword\)/);
  assert.match(passwordRoute, /"change_initial_password"/);
  assert.match(passwordRoute, /clearSessionCookie\(\)/);
  assert.match(
    adminMigration,
    /role = 'admin'\s+and status = 'active'/i,
  );
  assert.match(adminMigration, /for update;/i);
  assert.match(
    adminMigration,
    /insert into public\.attendance_report_revisions/i,
  );
  assert.match(adminMigration, /insert into public\.audit_logs/i);
  assert.match(
    adminMigration,
    /report_type = 'absent',\s+status = 'public_rejected'/i,
  );
  assert.match(
    studentRegistrationMigration,
    /role = 'admin'\s+and status = 'active'/i,
  );
  assert.match(
    studentRegistrationMigration,
    /insert into public\.app_users/i,
  );
  assert.match(
    studentRegistrationMigration,
    /insert into public\.training_enrollments/i,
  );
  assert.match(
    studentRegistrationMigration,
    /'student\.created'/i,
  );
  assert.doesNotMatch(
    studentRegistrationMigration,
    /jsonb_build_object\([^)]*password_hash/is,
  );
  assert.match(
    passwordMigration,
    /password_change_required boolean not null default false/i,
  );
  assert.match(
    passwordMigration,
    /update public\.app_users[\s\S]*role = 'student'[\s\S]*password_changed_at is null/i,
  );
  assert.match(
    passwordMigration,
    /insert into public\.app_users[\s\S]*password_change_required[\s\S]*true/i,
  );
  assert.match(
    passwordMigration,
    /create or replace function public\.change_initial_password/i,
  );
  assert.match(passwordMigration, /status = 'active'[\s\S]*for update/i);
  assert.match(
    passwordMigration,
    /v_user\.password_hash <> p_current_password_hash/i,
  );
  assert.match(
    passwordMigration,
    /password_change_required = false/i,
  );
  assert.match(
    passwordMigration,
    /update public\.app_sessions[\s\S]*revoked_at = now\(\)/i,
  );
  assert.match(
    passwordMigration,
    /'auth\.initial_password_changed'/i,
  );
  assert.doesNotMatch(
    passwordMigration,
    /jsonb_build_object\([^)]*password_hash/is,
  );
  assert.match(session, /password_change_required/);
  assert.match(currentUser, /redirect\("\/password\/change"\)/);
  assert.match(reportForm, /setShowConfirmation\(false\)/);
  assert.match(
    reportForm,
    /window\.location\.assign\("\/history\?submitted=1"\)/,
  );
  assert.doesNotMatch(reportForm, /router\.refresh\(\)/);
  assert.match(historyPage, /query\.submitted === "1"/);
  assert.match(historyPage, /欠席届を提出しました/);
  assert.match(passwordPage, /requireSessionUser\(\)/);
  assert.match(passwordPage, /user\.passwordChangeRequired/);
  assert.match(studentPage, /requireStudent\(\)/);
  assert.match(adminPage, /requireAdmin\(\)/);
  assert.doesNotMatch(studentPage, /getAdminDashboardData|ADMIN CONSOLE/);
  assert.doesNotMatch(adminPage, /getStudentDashboardData/);
});
