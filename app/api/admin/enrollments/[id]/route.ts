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

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function isValidDate(value: string) {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!assertSameOrigin(request)) {
    await auditAuthorizationDenied(request, "admin_enrollment_management");
    return jsonResponse({ error: "不正なリクエストです。" }, { status: 403 });
  }

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return jsonResponse(
      { error: "訓練条件が見つかりません。" },
      { status: 404 },
    );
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
      "admin_enrollment_management",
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

  const targetUserId =
    typeof body.targetUserId === "string" ? body.targetUserId.trim() : "";
  const courseId =
    typeof body.courseId === "string" ? body.courseId.trim() : "";
  const durationMonths = Number(body.durationMonths);
  const startDate =
    typeof body.startDate === "string" ? body.startDate.trim() : "";
  const endDate =
    typeof body.endDate === "string" ? body.endDate.trim() : "";
  const absenceLimitDays = Number(body.absenceLimitDays);
  const changeReason =
    typeof body.changeReason === "string"
      ? body.changeReason.trim().slice(0, 501)
      : "";
  const expectedUpdatedAt =
    typeof body.expectedUpdatedAt === "string"
      ? body.expectedUpdatedAt.trim().slice(0, 64)
      : "";

  if (
    !UUID_PATTERN.test(targetUserId) ||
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
    !Number.isInteger(absenceLimitDays * 2) ||
    changeReason.length === 0 ||
    changeReason.length > 500 ||
    expectedUpdatedAt.length === 0 ||
    Number.isNaN(Date.parse(expectedUpdatedAt))
  ) {
    return jsonResponse(
      {
        error:
          "訓練条件を確認してください。期間は1〜60か月、欠席上限は0.5〜366日・0.5日刻みで、変更理由が必要です。",
      },
      { status: 400 },
    );
  }

  const { data, error } = await supabase.rpc("update_training_enrollment", {
    p_actor_user_id: user.id,
    p_enrollment_id: id,
    p_target_user_id: targetUserId,
    p_course_id: courseId,
    p_duration_months: durationMonths,
    p_start_date: startDate,
    p_end_date: endDate,
    p_absence_limit_days: absenceLimitDays,
    p_change_reason: changeReason,
    p_expected_updated_at: expectedUpdatedAt,
  });

  if (error) {
    const status =
      error.code === "42501"
        ? 403
        : error.code === "P0002"
          ? 404
          : error.code === "40001" || error.code === "23514"
            ? 409
            : 400;
    const message =
      error.code === "42501"
        ? "管理者権限が必要です。"
        : error.code === "P0002"
          ? "対象の訓練条件またはコースが見つかりません。"
          : error.code === "40001"
            ? "他の管理者が先に訓練条件を変更しました。画面を更新してからやり直してください。"
            : error.code === "23514"
              ? "変更後の訓練期間外に既存の届出があります。届出を確認してから期間を変更してください。"
              : "訓練条件を更新できませんでした。入力内容を確認してください。";
    return jsonResponse({ error: message }, { status });
  }

  return jsonResponse({
    enrollment: data,
    message: "訓練条件を更新しました。",
  });
}
