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

const ACTIONS = new Set([
  "confirm",
  "confirm_public",
  "reject_public",
  "adjust",
  "cancel",
]);
const REPORT_TYPES = new Set([
  "absent",
  "late",
  "early_leave",
  "public_absence",
]);
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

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
      "admin_attendance_report",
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

  const reportId = typeof body.reportId === "string" ? body.reportId : "";
  const action = typeof body.action === "string" ? body.action : "";
  const changeReason =
    typeof body.changeReason === "string"
      ? body.changeReason.trim().slice(0, 500)
      : "";

  if (
    !UUID_PATTERN.test(reportId) ||
    !ACTIONS.has(action) ||
    changeReason.length === 0
  ) {
    return jsonResponse({ error: "入力内容を確認してください。" }, { status: 400 });
  }

  const attendanceDate =
    typeof body.attendanceDate === "string" ? body.attendanceDate : null;
  const reportType =
    typeof body.reportType === "string" ? body.reportType : null;
  const reason =
    typeof body.reason === "string" ? body.reason.trim().slice(0, 100) : null;
  const note =
    typeof body.note === "string" ? body.note.trim().slice(0, 500) : null;
  const periods = Array.isArray(body.periods)
    ? [...new Set(body.periods.filter(Number.isInteger).map(Number))].sort(
        (left, right) => left - right,
      )
    : null;

  if (
    action === "adjust" &&
    (!attendanceDate ||
      !/^\d{4}-\d{2}-\d{2}$/u.test(attendanceDate) ||
      !reportType ||
      !REPORT_TYPES.has(reportType) ||
      !reason ||
      !periods ||
      periods.length === 0 ||
      periods.some((period) => period < 1 || period > 6))
  ) {
    return jsonResponse(
      { error: "修正内容を確認してください。" },
      { status: 400 },
    );
  }

  const { data, error } = await supabase.rpc("manage_attendance_report", {
    p_actor_user_id: user.id,
    p_report_id: reportId,
    p_action: action,
    p_change_reason: changeReason,
    p_attendance_date: action === "adjust" ? attendanceDate : null,
    p_report_type: action === "adjust" ? reportType : null,
    p_reason: action === "adjust" ? reason : null,
    p_note: action === "adjust" ? note || null : null,
    p_periods: action === "adjust" ? periods : null,
  });

  if (error) {
    if (error.code === "42501") {
      await auditAuthorizationDenied(
        request,
        "admin_attendance_report",
        user.id,
      );
    }
    const status =
      error.code === "P0002"
        ? 404
        : error.code === "23505"
          ? 409
          : error.code === "42501"
            ? 403
            : 400;
    const message =
      error.code === "23505"
        ? "同じ日・同じ時限の届出がすでにあります。"
        : error.code === "P0002"
          ? "対象の届出が見つかりません。"
          : "管理操作を完了できませんでした。状態と入力内容を確認してください。";
    return jsonResponse({ error: message }, { status });
  }

  const messages: Record<string, string> = {
    confirm: "届出を確認済みにしました。",
    confirm_public: "公欠を承認しました。",
    reject_public: "公欠を却下し、通常欠席として集計しました。",
    adjust: "届出を修正しました。",
    cancel: "届出を取り消しました。",
  };

  return jsonResponse({ result: data, message: messages[action] });
}
