import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

let workerPromise;

async function getWorker() {
  if (!workerPromise) {
    const workerUrl = new URL("../dist/server/index.js", import.meta.url);
    workerUrl.searchParams.set("headers-test", `${process.pid}-${Date.now()}`);
    workerPromise = import(workerUrl.href).then((module) => module.default);
  }
  return workerPromise;
}

test("production responses include the configured security headers", async () => {
  const worker = await getWorker();
  const response = await worker.fetch(
    new Request("https://attendance.example/login"),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    { waitUntil() {}, passThroughOnException() {} },
  );

  const csp = response.headers.get("content-security-policy") ?? "";
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(
    response.headers.get("referrer-policy"),
    "strict-origin-when-cross-origin",
  );
  assert.match(response.headers.get("permissions-policy") ?? "", /camera=\(\)/);
  assert.match(
    response.headers.get("strict-transport-security") ?? "",
    /max-age=31536000/,
  );
});

test("IP login limiter is durable, atomic, service-only, and account-independent", async () => {
  const [migration, loginRoute, securityHelper] = await Promise.all([
    readFile(
      new URL(
        "../supabase/migrations/20260721143000_security_controls.sql",
        import.meta.url,
      ),
      "utf8",
    ),
    readFile(new URL("../app/api/auth/login/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/auth/security.ts", import.meta.url), "utf8"),
  ]);

  assert.match(migration, /create table if not exists public\.login_rate_limits/i);
  assert.match(migration, /alter table public\.login_rate_limits enable row level security/i);
  assert.match(migration, /for update/i);
  assert.match(
    migration,
    /revoke all on function public\.consume_login_rate_limit[\s\S]*from public, anon, authenticated/i,
  );
  assert.match(
    migration,
    /grant execute on function public\.consume_login_rate_limit[\s\S]*to service_role/i,
  );
  assert.doesNotMatch(migration, /p_login_id/i);

  const limiterCall = loginRoute.indexOf("consumeLoginRateLimit(request)");
  const parseCall = loginRoute.indexOf("request.json()");
  const accountLookup = loginRoute.indexOf('.from("app_users")');
  assert.ok(limiterCall >= 0 && limiterCall < parseCall);
  assert.ok(limiterCall < accountLookup);
  assert.match(loginRoute, /status:\s*429/);
  assert.match(loginRoute, /"Retry-After"/);

  assert.match(securityHelper, /x-vercel-forwarded-for/);
  assert.match(securityHelper, /process\.env\.VERCEL === "1"/);
  assert.match(securityHelper, /name: "HMAC", hash: "SHA-256"/);
  assert.match(securityHelper, /IP_HASH_SECRET/);
  assert.doesNotMatch(securityHelper, /ip_hash:\s*getTrustedClientAddress/);
});

test("authentication and authorization security events are audited", async () => {
  const [loginRoute, logoutRoute, reportRoute, helper] = await Promise.all([
    readFile(new URL("../app/api/auth/login/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/logout/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/reports/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/auth/security.ts", import.meta.url), "utf8"),
  ]);

  assert.match(loginRoute, /auth\.login_failed/);
  assert.match(loginRoute, /auth\.login_rate_limited/);
  assert.match(logoutRoute, /auth\.logout/);
  assert.match(reportRoute, /auditAuthorizationDenied/);
  assert.match(helper, /action:\s*"authorization\.denied"/);
  assert.match(helper, /ip_hash:\s*ipHash/);
});
