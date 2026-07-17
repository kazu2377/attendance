import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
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

test("server-renders the attendance mockup shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html lang="ja">/i);
  assert.match(html, /<title>Attend \| 欠席管理<\/title>/i);
  assert.match(html, /src="\/mockup\/index\.html"/i);
  assert.match(html, /title="Attend 欠席管理モックアップ"/i);
});

test("keeps Supabase access server-only and the absence rule in SQL", async () => {
  const [serverClient, migration, envExample, reportsRoute, mockupApp] =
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
      readFile(new URL("../.env.example", import.meta.url), "utf8"),
      readFile(new URL("../app/api/reports/route.ts", import.meta.url), "utf8"),
      readFile(new URL("../public/mockup/app.js", import.meta.url), "utf8"),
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
  assert.match(mockupApp, /api\("\/api\/reports"/);
  assert.doesNotMatch(mockupApp, /localStorage|sessionStorage/);
});
