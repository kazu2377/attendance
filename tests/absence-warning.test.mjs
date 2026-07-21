import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  absenceWarningLevels,
  getAbsenceWarningState,
} from "../lib/attendance/warnings.ts";

// Never allow this test process to write audit events to an external DB.
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SECRET_KEY;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;

const VALID_ENROLLMENT_ID = "123e4567-e89b-42d3-a456-426614174000";

let workerPromise;

async function getWorker() {
  if (!workerPromise) {
    const workerUrl = new URL("../dist/server/index.js", import.meta.url);
    workerUrl.searchParams.set("warning-test", `${process.pid}-${Date.now()}`);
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
      { waitUntil() {}, passThroughOnException() {} },
    );
  } finally {
    console.error = originalConsoleError;
  }
}

test("55 training days produces exact 5%, 10%, 15%, and 20% thresholds", () => {
  const state = getAbsenceWarningState(0, 11);

  assert.deepEqual(
    state.thresholds.map(({ trainingRatio, thresholdDays }) => ({
      trainingRatio,
      thresholdDays,
    })),
    [
      { trainingRatio: 0.05, thresholdDays: 2.75 },
      { trainingRatio: 0.1, thresholdDays: 5.5 },
      { trainingRatio: 0.15, thresholdDays: 8.25 },
      { trainingRatio: 0.2, thresholdDays: 11 },
    ],
  );
});

test("each warning starts at the boundary and not immediately below it", () => {
  const cases = [
    { threshold: 2.75, previousRatio: null, reachedRatio: 0.05 },
    { threshold: 5.5, previousRatio: 0.05, reachedRatio: 0.1 },
    { threshold: 8.25, previousRatio: 0.1, reachedRatio: 0.15 },
    { threshold: 11, previousRatio: 0.15, reachedRatio: 0.2 },
  ];

  for (const { threshold, previousRatio, reachedRatio } of cases) {
    const immediatelyBelow = getAbsenceWarningState(threshold - 0.001, 11);
    assert.equal(
      immediatelyBelow.currentLevel?.trainingRatio ?? null,
      previousRatio,
      `${threshold}日未満では次の段階へ進めない`,
    );

    const exactlyAt = getAbsenceWarningState(threshold, 11);
    assert.equal(exactlyAt.currentLevel?.trainingRatio, reachedRatio);
  }
});

test("20% withdrawal is false below 11 days and true exactly at 11 days", () => {
  assert.notEqual(
    getAbsenceWarningState(10.999, 11).currentLevel?.trainingRatio,
    0.2,
  );
  assert.equal(
    getAbsenceWarningState(11, 11).currentLevel?.trainingRatio,
    0.2,
  );
});

test("warning calculation rejects invalid or negative inputs", () => {
  for (const [absenceDays, absenceLimitDays] of [
    [-0.5, 11],
    [0, 0],
    [0, -1],
    [Number.NaN, 11],
    [0, Number.POSITIVE_INFINITY],
  ]) {
    assert.deepEqual(getAbsenceWarningState(absenceDays, absenceLimitDays), {
      currentLevel: null,
      reachedLevels: [],
      thresholds: [],
    });
  }
});

test("student warning UI uses actual absence days rather than rounded-up judgment days", async () => {
  const dashboard = await readFile(
    new URL("../app/dashboard/page.tsx", import.meta.url),
    "utf8",
  );
  const warningCall = dashboard.match(
    /getAbsenceWarningState\(\s*([^,]+),\s*enrollment\.absenceLimitDays,?\s*\)/,
  );

  assert.ok(warningCall, "dashboard must calculate the current warning level");
  assert.equal(warningCall[1].trim(), "summary.actualAbsenceDays");
  assert.doesNotMatch(warningCall[0], /judgedAbsenceDays/);
});

test("warning levels remain ordered and end at the withdrawal line", () => {
  assert.deepEqual(
    absenceWarningLevels.map((level) => level.key),
    ["notice_5", "warning_10", "warning_15", "withdrawal_20"],
  );
  assert.deepEqual(
    absenceWarningLevels.map((level) => level.trainingRatio),
    [0.05, 0.1, 0.15, 0.2],
  );
  assert.equal(absenceWarningLevels.at(-1)?.limitRatio, 1);
});

test("anonymous users cannot mark an intervention handled", async () => {
  for (const init of [
    { method: "GET" },
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    },
  ]) {
    const response = await request(
      `/api/admin/enrollments/${VALID_ENROLLMENT_ID}/interventions`,
      init,
    );

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: "ログインが必要です。" });
  }
});

test("cross-site intervention requests are rejected even without Origin", async () => {
  const response = await request(
    `/api/admin/enrollments/${VALID_ENROLLMENT_ID}/interventions`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "sec-fetch-site": "cross-site",
      },
      body: "{}",
    },
  );

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "不正なリクエストです。" });

  const mismatchedReferer = await request(
    `/api/admin/enrollments/${VALID_ENROLLMENT_ID}/interventions`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        referer: "https://attacker.example/form",
      },
      body: "{}",
    },
  );
  assert.equal(mismatchedReferer.status, 403);
  assert.deepEqual(await mismatchedReferer.json(), {
    error: "不正なリクエストです。",
  });
});

test("intervention route keeps actor identity server-derived and allowlists stages", async () => {
  const route = await readFile(
    new URL(
      "../app/api/admin/enrollments/[id]/interventions/route.ts",
      import.meta.url,
    ),
    "utf8",
  );

  assert.match(route, /user\.role !== "admin"/);
  assert.match(route, /action:\s*"authorization\.denied"/);
  assert.match(
    route,
    /const ALLOWED_STAGES = new Set\(\[\s*"notice_5",\s*"warning_10",\s*"warning_15",\s*"withdrawal_20",?\s*\]\)/,
  );
  assert.match(route, /const ALLOWED_ACTIONS = new Set\(\["complete", "reopen"\]\)/);
  assert.match(route, /!ALLOWED_STAGES\.has\(stage\)/);
  assert.match(route, /!ALLOWED_ACTIONS\.has\(action\)/);
  assert.match(route, /p_actor_user_id:\s*authorization\.user\.id/);
  assert.match(route, /p_enrollment_id:\s*id/);
  assert.match(route, /p_target_user_id:\s*targetUserId/);
  assert.doesNotMatch(route, /p_actor_user_id:\s*body\./);
});

test("admin checklist records and reopens only reached warning stages with a note", async () => {
  const component = await readFile(
    new URL(
      "../app/components/admin-intervention-checklist.tsx",
      import.meta.url,
    ),
    "utf8",
  );

  assert.match(
    component,
    /student\.interventions\.filter\(\(item\) => item\.reached\)/,
  );
  assert.match(component, /checked=\{item\.handled\}/);
  assert.match(
    component,
    /selected\?\.handled \? "reopen" : "complete"/,
  );
  assert.match(component, /targetUserId:\s*student\.id/);
  assert.match(component, /stage:\s*selected\.stage/);
  assert.match(component, /action:\s*desiredAction/);
  assert.match(component, /note,/);
  assert.match(component, /maxLength=\{500\}/);
  assert.match(component, /required/);
  assert.match(component, /router\.refresh\(\)/);
});

test("intervention SQL uses actual absence thresholds and append-only snapshots", async () => {
  const migration = await readFile(
    new URL(
      "../supabase/migrations/20260721150000_attendance_interventions.sql",
      import.meta.url,
    ),
    "utf8",
  );

  assert.match(
    migration,
    /coalesce\(sum\(daily\.absence_days\), 0\.0\)\s*>= enrollments\.absence_limit_days[\s\S]*as reached_withdrawal_line/i,
  );
  assert.doesNotMatch(
    migration,
    /ceil\(coalesce\(sum\(daily\.absence_days\), 0\.0\)\)[\s\S]{0,100}>= enrollments\.absence_limit_days/i,
  );
  assert.match(
    migration,
    /summary\.actual_absence_days\s*>= summary\.absence_limit_days\s*\* stages\.threshold_percent::numeric\s*\/ 20::numeric[\s\S]*as reached/i,
  );
  assert.match(
    migration,
    /values\s*\('notice_5'::text, 5::smallint\),\s*\('warning_10'::text, 10::smallint\),\s*\('warning_15'::text, 15::smallint\),\s*\('withdrawal_20'::text, 20::smallint\)/i,
  );

  assert.match(
    migration,
    /create table public\.attendance_intervention_events/i,
  );
  assert.match(
    migration,
    /revoke all on table public\.attendance_intervention_events\s+from public, anon, authenticated/i,
  );
  assert.match(
    migration,
    /grant select on table public\.attendance_intervention_events to service_role/i,
  );
  assert.doesNotMatch(
    migration,
    /grant\s+(?:insert|update|delete)[^;]*attendance_intervention_events/i,
  );
  assert.doesNotMatch(
    migration,
    /(?:update public\.attendance_intervention_events|delete from public\.attendance_intervention_events)/i,
  );

  // A changed absence total or limit must not inherit an older handled flag.
  assert.match(
    migration,
    /events\.snapshot_actual_absence_days = summary\.actual_absence_days\s+and events\.snapshot_absence_limit_days = summary\.absence_limit_days/i,
  );
  assert.match(
    migration,
    /snapshot_actual_absence_days = v_actual\s+and snapshot_absence_limit_days = v_limit/i,
  );
});

test("intervention RPC rejects non-admin actors, invalid stages, and other-student enrollment IDs", async () => {
  const migration = await readFile(
    new URL(
      "../supabase/migrations/20260721150000_attendance_interventions.sql",
      import.meta.url,
    ),
    "utf8",
  );

  assert.match(
    migration,
    /where id = p_actor_user_id\s+and role = 'admin'\s+and status = 'active'/i,
  );
  assert.match(
    migration,
    /if p_stage not in \(\s*'notice_5',\s*'warning_10',\s*'warning_15',\s*'withdrawal_20'\s*\)[\s\S]*invalid intervention stage/i,
  );
  assert.match(
    migration,
    /if p_action not in \('complete', 'reopen'\)[\s\S]*invalid intervention action/i,
  );
  assert.match(
    migration,
    /where id = p_enrollment_id\s+and user_id = p_target_user_id\s+and status = 'active'\s+for update/i,
  );
  assert.match(
    migration,
    /where training_enrollment_id = v_enrollment\.id\s+and user_id = p_target_user_id/i,
  );
  assert.match(
    migration,
    /if p_action = 'complete' and not v_reached then[\s\S]*intervention stage has not been reached/i,
  );
});

test("intervention completion and reopen are idempotent, audited append-only events", async () => {
  const migration = await readFile(
    new URL(
      "../supabase/migrations/20260721150000_attendance_interventions.sql",
      import.meta.url,
    ),
    "utf8",
  );

  assert.match(
    migration,
    /if \(p_action = 'complete' and not v_current_handled\)\s+or \(p_action = 'reopen' and v_current_handled\)[\s\S]*insert into public\.attendance_intervention_events/i,
  );
  assert.match(
    migration,
    /insert into public\.audit_logs[\s\S]*'attendance_intervention\.completed'[\s\S]*'attendance_intervention\.reopened'/i,
  );
  assert.match(migration, /'changed', v_changed/i);
  assert.match(migration, /'note', trim\(p_note\)/i);
  assert.match(
    migration,
    /revoke all on function public\.manage_attendance_intervention\([\s\S]*from public, anon, authenticated/i,
  );
  assert.match(
    migration,
    /grant execute on function public\.manage_attendance_intervention\([\s\S]*to service_role/i,
  );
});
