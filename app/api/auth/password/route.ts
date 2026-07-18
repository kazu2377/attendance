import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  assertSameOrigin,
  clearSessionCookie,
  getSessionUser,
} from "@/lib/auth/session";
import {
  jsonResponse,
  unauthorizedResponse,
} from "@/lib/http/response";
import { getSupabaseServerClient } from "@/lib/supabase/server";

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
  if (!user.passwordChangeRequired) {
    return jsonResponse(
      { error: "初期パスワードの変更は完了しています。" },
      { status: 409 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "入力内容が不正です。" }, { status: 400 });
  }

  const currentPassword =
    typeof body.currentPassword === "string"
      ? body.currentPassword.slice(0, 200)
      : "";
  const newPassword =
    typeof body.newPassword === "string"
      ? body.newPassword.slice(0, 200)
      : "";
  const newPasswordConfirmation =
    typeof body.newPasswordConfirmation === "string"
      ? body.newPasswordConfirmation.slice(0, 200)
      : "";

  if (
    !currentPassword ||
    !isValidNewPassword(newPassword) ||
    newPassword !== newPasswordConfirmation
  ) {
    return jsonResponse(
      {
        error:
          "新しいパスワードは10文字以上で英字と数字を含め、確認欄と一致させてください。",
      },
      { status: 400 },
    );
  }

  const supabase = getSupabaseServerClient();
  const { data: account, error: accountError } = await supabase
    .from("app_users")
    .select("password_hash,password_change_required")
    .eq("id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (accountError || !account || !account.password_change_required) {
    return jsonResponse(
      { error: "パスワード変更を開始できませんでした。再度ログインしてください。" },
      { status: 409 },
    );
  }

  const currentPasswordMatches = await verifyPassword(
    currentPassword,
    account.password_hash,
  );
  if (!currentPasswordMatches) {
    return jsonResponse(
      { error: "現在のパスワードが正しくありません。" },
      { status: 401 },
    );
  }
  if (await verifyPassword(newPassword, account.password_hash)) {
    return jsonResponse(
      { error: "現在とは異なるパスワードを設定してください。" },
      { status: 400 },
    );
  }

  const newPasswordHash = await hashPassword(newPassword);
  const { error } = await supabase.rpc("change_initial_password", {
    p_user_id: user.id,
    p_current_password_hash: account.password_hash,
    p_new_password_hash: newPasswordHash,
  });

  if (error) {
    return jsonResponse(
      {
        error:
          error.code === "40001"
            ? "アカウント情報が更新されています。再度ログインしてください。"
            : "パスワードを変更できませんでした。",
      },
      { status: error.code === "40001" ? 409 : 400 },
    );
  }

  return jsonResponse(
    {
      ok: true,
      message:
        "パスワードを変更しました。新しいパスワードで再度ログインしてください。",
    },
    {
      headers: {
        "Set-Cookie": clearSessionCookie(),
      },
    },
  );
}
