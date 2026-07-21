import { hashPassword } from "@/lib/auth/password";
import {
  assertSameOrigin,
  getSessionUser,
} from "@/lib/auth/session";
import { auditAuthorizationDenied } from "@/lib/auth/security";
import {
  jsonResponse,
  passwordChangeRequiredResponse,
  unauthorizedResponse,
} from "@/lib/http/response";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const LOGIN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{2,49}$/u;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function isValidDate(value: string) {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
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
    await auditAuthorizationDenied(
      request,
      "admin_student_registration",
      user.id,
    );
    return jsonResponse(
      { error: "管理者権限が必要です。" },
      { status: 403 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "入力内容が不正です。" }, { status: 400 });
  }

  const loginId =
    typeof body.loginId === "string" ? body.loginId.trim() : "";
  const displayName =
    typeof body.displayName === "string" ? body.displayName.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const courseId =
    typeof body.courseId === "string" ? body.courseId.trim() : "";
  const durationMonths = Number(body.durationMonths);
  const startDate =
    typeof body.startDate === "string" ? body.startDate.trim() : "";
  const endDate =
    typeof body.endDate === "string" ? body.endDate.trim() : "";
  const absenceLimitDays = Number(body.absenceLimitDays);

  if (
    !LOGIN_ID_PATTERN.test(loginId) ||
    displayName.length === 0 ||
    displayName.length > 100 ||
    password.length < 10 ||
    password.length > 200 ||
    !/[A-Za-z]/u.test(password) ||
    !/\d/u.test(password) ||
    !UUID_PATTERN.test(courseId) ||
    !Number.isInteger(durationMonths) ||
    durationMonths < 1 ||
    durationMonths > 60 ||
    !isValidDate(startDate) ||
    !isValidDate(endDate) ||
    endDate < startDate ||
    !Number.isFinite(absenceLimitDays) ||
    absenceLimitDays <= 0 ||
    absenceLimitDays > 366 ||
    !Number.isInteger(absenceLimitDays * 2)
  ) {
    return jsonResponse(
      { error: "登録内容を確認してください。" },
      { status: 400 },
    );
  }

  const passwordHash = await hashPassword(password);
  const { data, error } = await supabase.rpc(
    "create_student_with_enrollment",
    {
      p_actor_user_id: user.id,
      p_login_id: loginId,
      p_display_name: displayName,
      p_password_hash: passwordHash,
      p_course_id: courseId,
      p_duration_months: durationMonths,
      p_start_date: startDate,
      p_end_date: endDate,
      p_absence_limit_days: absenceLimitDays,
    },
  );

  if (error) {
    if (error.code === "42501") {
      await auditAuthorizationDenied(
        request,
        "admin_student_registration",
        user.id,
      );
    }
    const status =
      error.code === "23505"
        ? 409
        : error.code === "42501"
          ? 403
          : error.code === "P0002"
            ? 404
            : 400;
    const message =
      error.code === "23505"
        ? "この受講生IDはすでに使用されています。"
        : error.code === "P0002"
          ? "選択したコースが見つからないか、現在利用できません。"
          : error.code === "42501"
            ? "管理者権限が必要です。"
            : "生徒を登録できませんでした。入力内容を確認してください。";
    return jsonResponse({ error: message }, { status });
  }

  return jsonResponse(
    {
      result: data,
      message: `${displayName}さんを登録しました。`,
    },
    { status: 201 },
  );
}
