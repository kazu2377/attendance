import { verifyPassword } from "@/lib/auth/password";
import {
  assertSameOrigin,
  createSessionCookie,
  generateSessionMaterial,
} from "@/lib/auth/session";
import {
  consumeLoginRateLimit,
  writeSecurityAudit,
} from "@/lib/auth/security";
import { jsonResponse } from "@/lib/http/response";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const DUMMY_PASSWORD_HASH =
  "argon2id$v=19$m=19456,t=2,p=1$7tIV0g1vohk-13o7Ppzsbw$ZaSWLtVhmQb5Nsn0J_p1nLp4r8aPeRZjGWQAFkLebUE";

// LOGIN-ENUMERATION 対策: 認証に失敗する全経路（ID 不存在・パスワード不一致・
// ロック中・停止済み・ログイン中の資格情報変更）で、まったく同一の応答を返す。
// アカウントの存在有無やロック有無を応答差から推測できないようにする。
function authFailureResponse() {
  return jsonResponse(
    { error: "IDまたはパスワードが正しくありません。" },
    { status: 401 },
  );
}

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return jsonResponse({ error: "不正なリクエストです。" }, { status: 403 });
  }

  let rateLimit: Awaited<ReturnType<typeof consumeLoginRateLimit>>;
  try {
    rateLimit = await consumeLoginRateLimit(request);
  } catch {
    return jsonResponse(
      { error: "ログイン処理を一時的に利用できません。" },
      { status: 503, headers: { "Retry-After": "60" } },
    );
  }

  if (!rateLimit.allowed) {
    if (rateLimit.shouldAudit) {
      await writeSecurityAudit(request, {
        action: "auth.login_rate_limited",
        resourceType: "authentication",
        metadata: { retryAfterSeconds: rateLimit.retryAfterSeconds },
      });
    }
    return jsonResponse(
      { error: "ログイン試行が多すぎます。しばらく待ってからお試しください。" },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  let body: { loginId?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    await writeSecurityAudit(request, {
      action: "auth.login_failed",
      resourceType: "authentication",
      metadata: { category: "invalid_request" },
    });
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
      "id,login_id,password_hash,display_name,role,status,failed_login_count,locked_until,password_change_required,credential_version",
    )
    .eq("login_id", loginId)
    .maybeSingle();

  if (error) {
    return jsonResponse(
      { error: "ログイン処理に失敗しました。" },
      { status: 500 },
    );
  }

  // ダミーハッシュによる定時間照合は維持（存在するユーザーと同等の計算量）。
  const passwordMatches = await verifyPassword(
    password,
    user?.password_hash ?? DUMMY_PASSWORD_HASH,
  );
  // ロックは内部的な自衛としてのみ利用し、応答の差としては漏らさない。
  const locked =
    Boolean(user?.locked_until) &&
    new Date(user!.locked_until).getTime() > Date.now();
  const validUser =
    user && user.status === "active" && passwordMatches && !locked;

  if (!validUser) {
    // 失敗カウント・ロック自体は維持するが、応答は常に統一する。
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

    await writeSecurityAudit(request, {
      actorUserId: user?.id,
      action: "auth.login_failed",
      resourceType: "authentication",
      metadata: { category: "credentials" },
    });

    return authFailureResponse();
  }

  // LOGIN-TOCTOU 対策: セッション発行は DB 関数に集約。照合に使った
  // credential_version を渡し、関数側が対象行をロックして最新値と一致する
  // 場合のみ発行する。照合～発行の間に停止・権限変更・パスワード再設定が
  // 割り込んだ場合は 40001 で失敗し、古い資格情報のセッションを残さない。
  const material = await generateSessionMaterial(request);
  const { data: result, error: sessionError } = await supabase.rpc(
    "issue_login_session",
    {
      p_user_id: user.id,
      p_expected_credential_version: user.credential_version,
      p_token_hash: material.tokenHash,
      p_expires_at: material.expiresAt,
      p_user_agent: material.userAgent,
    },
  );

  if (sessionError || !result) {
    // 資格情報が発行直前に変化した（40001）・停止された（42501）場合も、
    // 列挙不可能な統一失敗応答に落とす。
    if (sessionError?.code === "40001" || sessionError?.code === "42501") {
      await writeSecurityAudit(request, {
        actorUserId: user.id,
        action: "auth.login_failed",
        resourceType: "authentication",
        metadata: { category: "credentials" },
      });
      return authFailureResponse();
    }
    return jsonResponse(
      { error: "ログイン処理に失敗しました。" },
      { status: 500 },
    );
  }

  const session = result as {
    login_id: string;
    display_name: string;
    role: "student" | "admin";
    password_change_required: boolean;
  };

  return jsonResponse(
    {
      user: {
        loginId: session.login_id,
        displayName: session.display_name,
        role: session.role,
        passwordChangeRequired: session.password_change_required,
      },
    },
    {
      headers: {
        "Set-Cookie": createSessionCookie(material.token),
      },
    },
  );
}
