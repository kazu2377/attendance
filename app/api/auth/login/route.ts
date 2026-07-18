import { verifyPassword } from "@/lib/auth/password";
import {
  assertSameOrigin,
  createSession,
  createSessionCookie,
} from "@/lib/auth/session";
import { jsonResponse } from "@/lib/http/response";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const DUMMY_PASSWORD_HASH =
  "argon2id$v=19$m=19456,t=2,p=1$7tIV0g1vohk-13o7Ppzsbw$ZaSWLtVhmQb5Nsn0J_p1nLp4r8aPeRZjGWQAFkLebUE";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return jsonResponse({ error: "不正なリクエストです。" }, { status: 403 });
  }

  let body: { loginId?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: "IDまたはパスワードが正しくありません。" },
      { status: 400 },
    );
  }

  const loginId =
    typeof body.loginId === "string" ? body.loginId.trim().slice(0, 100) : "";
  const password =
    typeof body.password === "string" ? body.password.slice(0, 200) : "";
  const supabase = getSupabaseServerClient();
  const { data: user, error } = await supabase
    .from("app_users")
    .select(
      "id,login_id,password_hash,display_name,role,status,failed_login_count,locked_until,password_change_required",
    )
    .eq("login_id", loginId)
    .maybeSingle();

  if (error) {
    return jsonResponse(
      { error: "ログイン処理に失敗しました。" },
      { status: 500 },
    );
  }

  const passwordMatches = await verifyPassword(
    password,
    user?.password_hash ?? DUMMY_PASSWORD_HASH,
  );
  const locked =
    Boolean(user?.locked_until) &&
    new Date(user!.locked_until).getTime() > Date.now();
  const validUser =
    user && user.status === "active" && passwordMatches && !locked;

  if (!validUser) {
    if (user && !locked) {
      const failedCount = user.failed_login_count + 1;
      await supabase
        .from("app_users")
        .update({
          failed_login_count: failedCount,
          locked_until:
            failedCount >= 5
              ? new Date(Date.now() + 15 * 60 * 1000).toISOString()
              : null,
        })
        .eq("id", user.id);
    }

    return jsonResponse(
      { error: "IDまたはパスワードが正しくありません。" },
      { status: locked ? 429 : 401 },
    );
  }

  await supabase
    .from("app_users")
    .update({
      failed_login_count: 0,
      locked_until: null,
      last_login_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  const token = await createSession(user.id, request);
  await supabase.from("audit_logs").insert({
    actor_user_id: user.id,
    action: "auth.login",
    resource_type: "app_session",
    metadata: {},
  });

  return jsonResponse(
    {
      user: {
        loginId: user.login_id,
        displayName: user.display_name,
        role: user.role,
        passwordChangeRequired: user.password_change_required,
      },
    },
    {
      headers: {
        "Set-Cookie": createSessionCookie(token),
      },
    },
  );
}
