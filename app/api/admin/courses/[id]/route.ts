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

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

type CourseRow = {
  id: string;
  name: string;
  default_duration_months: number;
  default_absence_limit_days: number | string;
  active: boolean;
  created_at: string;
  updated_at: string;
};

function serializeCourse(row: CourseRow) {
  return {
    id: row.id,
    name: row.name,
    defaultDurationMonths: row.default_duration_months,
    defaultAbsenceLimitDays: Number(row.default_absence_limit_days),
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!assertSameOrigin(request)) {
    return jsonResponse({ error: "不正なリクエストです。" }, { status: 403 });
  }

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return jsonResponse({ error: "コースが見つかりません。" }, { status: 404 });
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
      "admin_course_management",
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

  // 指定されたフィールドのみ更新する（PATCH セマンティクス）。
  let name: string | null = null;
  if (body.name !== undefined) {
    if (typeof body.name !== "string") {
      return jsonResponse(
        { error: "コース名が不正です。" },
        { status: 400 },
      );
    }
    const trimmed = body.name.trim();
    if (trimmed.length === 0 || trimmed.length > 100) {
      return jsonResponse(
        { error: "コース名は1〜100文字で入力してください。" },
        { status: 400 },
      );
    }
    name = trimmed;
  }

  let defaultDurationMonths: number | null = null;
  if (body.defaultDurationMonths !== undefined) {
    const value = Number(body.defaultDurationMonths);
    if (!Number.isInteger(value) || value < 1 || value > 60) {
      return jsonResponse(
        { error: "訓練期間は1〜60の整数で入力してください。" },
        { status: 400 },
      );
    }
    defaultDurationMonths = value;
  }

  let defaultAbsenceLimitDays: number | null = null;
  if (body.defaultAbsenceLimitDays !== undefined) {
    const value = Number(body.defaultAbsenceLimitDays);
    if (
      !Number.isFinite(value) ||
      value <= 0 ||
      value > 366 ||
      !Number.isInteger(value * 2)
    ) {
      return jsonResponse(
        { error: "欠席上限は0より大きく366以下・0.5刻みで入力してください。" },
        { status: 400 },
      );
    }
    defaultAbsenceLimitDays = value;
  }

  let active: boolean | null = null;
  if (body.active !== undefined) {
    if (typeof body.active !== "boolean") {
      return jsonResponse(
        { error: "利用状態の指定が不正です。" },
        { status: 400 },
      );
    }
    active = body.active;
  }

  if (
    name === null &&
    defaultDurationMonths === null &&
    defaultAbsenceLimitDays === null &&
    active === null
  ) {
    return jsonResponse(
      { error: "変更する項目がありません。" },
      { status: 400 },
    );
  }

  const { data, error } = await supabase.rpc("update_training_course", {
    p_actor_user_id: user.id,
    p_course_id: id,
    p_name: name,
    p_default_duration_months: defaultDurationMonths,
    p_default_absence_limit_days: defaultAbsenceLimitDays,
    p_active: active,
  });

  if (error) {
    if (error.code === "42501") {
      await auditAuthorizationDenied(
        request,
        "admin_course_management",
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
        ? "このコース名はすでに使用されています。"
        : error.code === "42501"
          ? "管理者権限が必要です。"
          : error.code === "P0002"
            ? "コースが見つかりません。"
            : "コースを更新できませんでした。入力内容を確認してください。";
    return jsonResponse({ error: message }, { status });
  }

  const course = serializeCourse(data as CourseRow);
  return jsonResponse({
    course,
    message: `${course.name}を更新しました。`,
  });
}
