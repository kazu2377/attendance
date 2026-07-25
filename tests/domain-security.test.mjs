import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  absenceConversion,
  formatDays,
  formatPeriods,
} from "../lib/attendance/display.ts";

// These tests must never discover credentials from a developer/CI environment
// and accidentally send audit or rate-limit writes to an external Supabase DB.
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SECRET_KEY;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;

const VALID_UUID = "123e4567-e89b-42d3-a456-426614174000";

let workerPromise;

async function getWorker() {
  if (!workerPromise) {
    const workerUrl = new URL("../dist/server/index.js", import.meta.url);
    workerUrl.searchParams.set("security-test", `${process.pid}-${Date.now()}`);
    workerPromise = import(workerUrl.href).then((module) => module.default);
  }
  return workerPromise;
}

async function request(path, init = {}) {
  const worker = await getWorker();
  const originalConsoleError = console.error;
  console.error = (...arguments_) => {
    if (arguments_[0] !== "Security audit insert failed.") {
      originalConsoleError(...arguments_);
    }
  };
  try {
    return await worker.fetch(
      new Request(`http://localhost${path}`, init),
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
  } finally {
    console.error = originalConsoleError;
  }
}

async function assertJsonError(response, expectedStatus, expectedMessage) {
  assert.equal(response.status, expectedStatus);
  assert.match(
    response.headers.get("content-type") ?? "",
    /^application\/json\b/i,
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { error: expectedMessage });
}

test("absence conversion covers all period-count boundaries", () => {
  for (const count of [1, 2, 3]) {
    assert.equal(absenceConversion("absent", count), 0.5);
    assert.equal(absenceConversion("late", count), 0.5);
    assert.equal(absenceConversion("early_leave", count), 0.5);
  }

  for (const count of [4, 5, 6]) {
    assert.equal(absenceConversion("absent", count), 1);
    assert.equal(absenceConversion("late", count), 1);
    assert.equal(absenceConversion("early_leave", count), 1);
  }

  assert.equal(absenceConversion("absent", 0), 0);
  for (const count of [0, 1, 3, 4, 6]) {
    assert.equal(absenceConversion("public_absence", count), 0);
  }
});

test("attendance display helpers preserve half days and period selection", () => {
  assert.equal(formatDays(0), "0");
  assert.equal(formatDays(0.5), "0.5");
  assert.equal(formatDays(11), "11");
  assert.equal(formatPeriods([]), "未選択");
  assert.equal(formatPeriods([3]), "3限");
  assert.equal(formatPeriods([1, 2, 3]), "1–3限");
  assert.equal(formatPeriods([1, 3, 6]), "1・3・6限");
});

test("anonymous users cannot read or mutate protected APIs", async () => {
  const cases = [
    ["/api/dashboard", { method: "GET" }],
    ["/api/reports", { method: "POST", body: "{}" }],
    ["/api/auth/password", { method: "POST", body: "{}" }],
    ["/api/mobile/dashboard", { method: "GET" }],
    ["/api/mobile/reports", { method: "POST", body: "{}" }],
    ["/api/mobile/auth/password", { method: "POST", body: "{}" }],
    ["/api/mobile/auth/logout", { method: "POST", body: "{}" }],
    ["/api/admin/reports/actions", { method: "POST", body: "{}" }],
    ["/api/admin/students", { method: "POST", body: "{}" }],
    ["/api/admin/users", { method: "POST", body: "{}" }],
    ["/api/admin/courses", { method: "GET" }],
    ["/api/admin/courses", { method: "POST", body: "{}" }],
    [
      `/api/admin/enrollments/${VALID_UUID}`,
      { method: "PATCH", body: "{}" },
    ],
    [
      `/api/admin/courses/${VALID_UUID}`,
      { method: "PATCH", body: "{}" },
    ],
  ];

  for (const [path, init] of cases) {
    const response = await request(path, {
      ...init,
      headers: init.body ? { "content-type": "application/json" } : undefined,
    });
    await assertJsonError(response, 401, "ログインが必要です。");
  }
});

test("cross-origin mutations are rejected without requiring a valid session", async () => {
  const cases = [
    "/api/auth/login",
    "/api/auth/logout",
    "/api/auth/password",
    "/api/reports",
    "/api/admin/reports/actions",
    "/api/admin/students",
    "/api/admin/users",
    "/api/admin/courses",
  ];

  for (const path of cases) {
    const response = await request(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://attacker.example",
      },
      body: "{}",
    });
    await assertJsonError(response, 403, "不正なリクエストです。");
  }

  const patchResponse = await request(`/api/admin/courses/${VALID_UUID}`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      origin: "https://attacker.example",
    },
    body: "{}",
  });
  await assertJsonError(patchResponse, 403, "不正なリクエストです。");

  const enrollmentPatchResponse = await request(
    `/api/admin/enrollments/${VALID_UUID}`,
    {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        origin: "https://attacker.example",
      },
      body: "{}",
    },
  );
  await assertJsonError(
    enrollmentPatchResponse,
    403,
    "不正なリクエストです。",
  );
});

test("logout clears the browser session even when no session exists", async () => {
  const response = await request("/api/auth/logout", { method: "POST" });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });

  const cookie = response.headers.get("set-cookie") ?? "";
  assert.match(cookie, /^attend_session=;/);
  assert.match(cookie, /Max-Age=0/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
});

test("SQL summary keeps daily deduplication, judged ceiling, and actual withdrawal threshold", async () => {
  const [migration, interventionMigration] = await Promise.all([
    readFile(
      new URL(
        "../supabase/migrations/20260717000000_initial_attendance_schema.sql",
        import.meta.url,
      ),
      "utf8",
    ),
    readFile(
      new URL(
        "../supabase/migrations/20260721150000_attendance_interventions.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  ]);

  assert.match(
    migration,
    /count\(distinct periods\.period_number\)::integer as absent_period_count/i,
  );
  assert.match(
    migration,
    /between 1 and 3 then 0\.5::numeric[\s\S]*>= 4 then 1\.0::numeric/i,
  );
  assert.match(
    migration,
    /reports\.status <> 'cancelled'[\s\S]*reports\.report_type <> 'public_absence'/i,
  );
  assert.match(
    migration,
    /group by[\s\S]*reports\.training_enrollment_id,[\s\S]*reports\.user_id,[\s\S]*reports\.attendance_date/i,
  );
  assert.match(
    migration,
    /ceil\(coalesce\(sum\(daily\.absence_days\), 0\.0\)\)::integer as judged_absence_days/i,
  );
  assert.match(
    interventionMigration,
    /coalesce\(sum\(daily\.absence_days\), 0\.0\)\s*>= enrollments\.absence_limit_days[\s\S]*as reached_withdrawal_line/i,
  );
  assert.doesNotMatch(
    interventionMigration,
    /ceil\(coalesce\(sum\(daily\.absence_days\), 0\.0\)\)[\s\S]{0,100}>= enrollments\.absence_limit_days/i,
  );
});

test("student ownership is derived from the session, never from request input", async () => {
  const [reportsRoute, mobileReportsRoute, studentDashboard, reportRpc] =
    await Promise.all([
    readFile(new URL("../app/api/reports/route.ts", import.meta.url), "utf8"),
    readFile(
      new URL("../app/api/mobile/reports/route.ts", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../lib/dashboard/student.ts", import.meta.url), "utf8"),
    readFile(
      new URL(
        "../supabase/migrations/20260717083000_auth_seed_and_report_rpc.sql",
        import.meta.url,
      ),
      "utf8",
    ),
    ]);

  assert.match(reportsRoute, /p_user_id:\s*user\.id/);
  assert.doesNotMatch(reportsRoute, /p_user_id:\s*body\./);
  assert.match(mobileReportsRoute, /p_user_id:\s*user\.id/);
  assert.doesNotMatch(mobileReportsRoute, /p_user_id:\s*body\./);
  assert.match(
    studentDashboard,
    /from\("training_enrollments"\)[\s\S]*\.eq\("user_id", user\.id\)/,
  );
  assert.match(
    studentDashboard,
    /from\("attendance_reports"\)[\s\S]*\.eq\("user_id", user\.id\)[\s\S]*\.eq\("training_enrollment_id", enrollment\.id\)/,
  );
  assert.match(
    reportRpc,
    /where user_id = p_user_id[\s\S]*and status = 'active'[\s\S]*p_attendance_date between start_date and end_date/i,
  );
  assert.match(
    reportRpc,
    /reports\.user_id = p_user_id[\s\S]*reports\.attendance_date = p_attendance_date/i,
  );
});

test("mobile APIs require bearer sessions and never fall back to browser cookies", async () => {
  const [session, dashboardRoute, reportsRoute, passwordRoute, logoutRoute] =
    await Promise.all([
      readFile(new URL("../lib/auth/session.ts", import.meta.url), "utf8"),
      readFile(
        new URL("../app/api/mobile/dashboard/route.ts", import.meta.url),
        "utf8",
      ),
      readFile(
        new URL("../app/api/mobile/reports/route.ts", import.meta.url),
        "utf8",
      ),
      readFile(
        new URL("../app/api/mobile/auth/password/route.ts", import.meta.url),
        "utf8",
      ),
      readFile(
        new URL("../app/api/mobile/auth/logout/route.ts", import.meta.url),
        "utf8",
      ),
    ]);

  assert.match(session, /\^Bearer \(\[A-Za-z0-9_-\]\{43\}\)\$/);
  assert.match(session, /getMobileSessionUser[\s\S]*getSessionUserFromToken/);

  for (const route of [
    dashboardRoute,
    reportsRoute,
    passwordRoute,
    logoutRoute,
  ]) {
    assert.match(route, /getMobileSessionUser/);
    assert.doesNotMatch(route, /\bgetSessionUser\(request\)/);
  }
});

test("privileged RPCs enforce active-admin checks, auditing, and service-only execution", async () => {
  const [reportManagement, lifecycle, courseManagement] = await Promise.all([
    readFile(
      new URL(
        "../supabase/migrations/20260718093000_admin_report_management.sql",
        import.meta.url,
      ),
      "utf8",
    ),
    readFile(
      new URL(
        "../supabase/migrations/20260720120000_credential_version_and_lifecycle.sql",
        import.meta.url,
      ),
      "utf8",
    ),
    readFile(
      new URL(
        "../supabase/migrations/20260720130000_course_management.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  ]);

  for (const sql of [reportManagement, lifecycle, courseManagement]) {
    assert.match(
      sql,
      /role = 'admin'\s+and status = 'active'/i,
      "each privileged migration must re-check active-admin status in SQL",
    );
    assert.match(sql, /insert into public\.audit_logs/i);
    assert.match(
      sql,
      /revoke all on function[\s\S]*from public, anon, authenticated/i,
    );
    assert.match(sql, /grant execute on function[\s\S]*to service_role/i);
  }

  assert.match(
    reportManagement,
    /insert into public\.attendance_report_revisions/i,
  );
  assert.match(lifecycle, /p_actor_user_id = p_target_user_id/i);
  assert.match(lifecycle, /cannot remove the last active admin/i);
  assert.match(
    lifecycle,
    /credential_version = credential_version \+ 1/i,
  );
  assert.match(
    lifecycle,
    /update public\.app_sessions[\s\S]*revoked_at = now\(\)[\s\S]*user_id = p_target_user_id/i,
  );
});

test("enrollment updates enforce actor, owner, active-record, and concurrency boundaries", async () => {
  const [route, migration] = await Promise.all([
    readFile(
      new URL("../app/api/admin/enrollments/[id]/route.ts", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL(
        "../supabase/migrations/20260721110000_update_training_enrollment.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  ]);

  assert.match(route, /p_actor_user_id:\s*user\.id/);
  assert.match(route, /p_enrollment_id:\s*id/);
  assert.match(route, /p_target_user_id:\s*targetUserId/);
  assert.doesNotMatch(route, /p_actor_user_id:\s*body\./);

  assert.match(migration, /role = 'admin'\s+and status = 'active'/i);
  assert.match(
    migration,
    /where id = p_enrollment_id\s+and user_id = p_target_user_id\s+and status = 'active'\s+for update/i,
  );
  assert.match(
    migration,
    /v_before\.updated_at is distinct from p_expected_updated_at/i,
  );
  assert.match(
    migration,
    /where training_enrollment_id = v_before\.id[\s\S]*attendance_date < p_start_date[\s\S]*attendance_date > p_end_date/i,
  );
  assert.match(migration, /'student\.enrollment_updated'/i);
  assert.match(
    migration,
    /'target_user_id', p_target_user_id[\s\S]*'change_reason', trim\(p_change_reason\)[\s\S]*'before', to_jsonb\(v_before\)[\s\S]*'after', to_jsonb\(v_after\)/i,
  );
  assert.match(
    migration,
    /revoke all on function public\.update_training_enrollment\([\s\S]*from public, anon, authenticated/i,
  );
  assert.match(
    migration,
    /grant execute on function public\.update_training_enrollment\([\s\S]*to service_role/i,
  );
});
