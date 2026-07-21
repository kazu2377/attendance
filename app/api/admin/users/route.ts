import { hashPassword } from "@/lib/auth/password";
import { assertSameOrigin, getSessionUser } from "@/lib/auth/session";
import { auditAuthorizationDenied } from "@/lib/auth/security";
import {
  jsonResponse,
  passwordChangeRequiredResponse,
  unauthorizedResponse,
} from "@/lib/http/response";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

const STATUS_ACTIONS = new Set(["suspend", "graduate", "withdraw"]);
const ALL_ACTIONS = new Set([
  "suspend",
  "graduate",
  "withdraw",
  "set_role",
  "reset_password",
]);
const ALLOWED_ROLES = new Set(["student", "admin"]);

function isValidNewPassword(password: string) {
  return (
    password.length >= 10 &&
    password.length <= 200 &&
    /[A-Za-z]/u.test(password) &&
    /\d/u.test(password)
  );
}

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return jsonResponse({ error: "不正なリクエストです。" }, { status: 403 });
  }

  const user = await getSessionUser(request);
  if (!user) {
    return unauthorizedResponse();
  }
  if (user.passwordChangeRequired) {
    return passwordChangeRequiredResponse();
  }

  const supabase = getSupabaseServerClient();
  if (user.role !== "admin") {
    await auditAuthorizationDenied(request, "admin_user_lifecycle", user.id);
    return jsonResponse({ error: "管理者権限が必要です。" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "入力内容が不正です。" }, { status: 400 });
  }

  const targetUserId =
    typeof body.targetUserId === "string" ? body.targetUserId.trim() : "";
  const action = typeof body.action === "string" ? body.action.trim() : "";
  const role = typeof body.role === "string" ? body.role.trim() : "";
  const newPassword =
    typeof body.newPassword === "string" ? body.newPassword.slice(0, 200) : "";

  // 入力検証（既存 route と同水準の allowlist / UUID / パスワード強度）。
  if (!UUID_PATTERN.test(targetUserId) || !ALL_ACTIONS.has(action)) {
    return jsonResponse({ error: "操作内容を確認してください。" }, { status: 400 });
  }
  if (action === "set_role" && !ALLOWED_ROLES.has(role)) {
    return jsonResponse({ error: "権限の指定が不正です。" }, { status: 400 });
  }
  if (action === "reset_password" && !isValidNewPassword(newPassword)) {
    return jsonResponse(
      {
        error:
          "新しいパスワードは10文字以上で英字と数字を含めてください。",
      },
      { status: 400 },
    );
  }

  // 自己操作ガードは DB 関数側でも強制しているが、無駄な RPC を避けるため
  // ここでも早期に弾く（実行管理者の締め出し事故防止）。
  if (targetUserId === user.id) {
    return jsonResponse(
      { error: "自分自身のアカウントは操作できません。" },
      { status: 400 },
    );
  }

  const passwordHash =
    action === "reset_password" ? await hashPassword(newPassword) : null;

  const { data, error } = await supabase.rpc("manage_user_account", {
    p_actor_user_id: user.id,
    p_target_user_id: targetUserId,
    p_action: action,
    p_role: STATUS_ACTIONS.has(action) || action === "reset_password"
      ? null
      : role || null,
    p_password_hash: passwordHash,
  });

  if (error) {
    if (error.code === "42501") {
      await auditAuthorizationDenied(request, "admin_user_lifecycle", user.id);
    }
    // 42501: 権限不足 / 自己操作 / 最後の admin 保護、P0002: 対象不明、
    // 22023: 不正な入力値。
    const status =
      error.code === "42501"
        ? 403
        : error.code === "P0002"
          ? 404
          : 400;
    const message =
      error.code === "42501"
        ? "この操作は許可されていません（権限不足、または最後の管理者は変更できません）。"
        : error.code === "P0002"
          ? "対象のユーザーが見つかりません。"
          : "操作を実行できませんでした。入力内容を確認してください。";
    return jsonResponse({ error: message }, { status });
  }

  return jsonResponse({
    result: data,
    message: "ユーザー情報を更新し、対象の全セッションを失効しました。",
  });
}
