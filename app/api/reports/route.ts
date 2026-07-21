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

const REPORT_TYPES = new Set([
  "absent",
  "late",
  "early_leave",
  "public_absence",
]);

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
  if (user.role !== "student") {
    await auditAuthorizationDenied(request, "attendance_report", user.id);
    return jsonResponse(
      { error: "生徒アカウントのみ提出できます。" },
      { status: 403 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "入力内容が不正です。" }, { status: 400 });
  }

  const attendanceDate =
    typeof body.attendanceDate === "string" ? body.attendanceDate : "";
  const reportType =
    typeof body.reportType === "string" ? body.reportType : "";
  const reason =
    typeof body.reason === "string" ? body.reason.trim().slice(0, 100) : "";
  const note =
    typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  const periods = Array.isArray(body.periods)
    ? [...new Set(body.periods.filter(Number.isInteger).map(Number))].sort(
        (left, right) => left - right,
      )
    : [];

  if (
    !/^\d{4}-\d{2}-\d{2}$/u.test(attendanceDate) ||
    !REPORT_TYPES.has(reportType) ||
    reason.length === 0 ||
    periods.length === 0 ||
    periods.some((period) => period < 1 || period > 6)
  ) {
    return jsonResponse({ error: "入力内容を確認してください。" }, { status: 400 });
  }

  const { data, error } = await getSupabaseServerClient().rpc(
    "create_attendance_report",
    {
      p_user_id: user.id,
      p_attendance_date: attendanceDate,
      p_report_type: reportType,
      p_reason: reason,
      p_note: note || null,
      p_periods: periods,
    },
  );

  if (error) {
    const duplicate = error.code === "23505";
    return jsonResponse(
      {
        error: duplicate
          ? "同じ日・同じ時限の届出がすでにあります。"
          : "欠席届を保存できませんでした。日付と訓練期間を確認してください。",
      },
      { status: duplicate ? 409 : 400 },
    );
  }

  return jsonResponse({ id: data }, { status: 201 });
}
