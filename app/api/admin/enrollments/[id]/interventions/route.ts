import {
  assertSameOrigin,
  getSessionUser,
} from "@/lib/auth/session";
import {
  jsonResponse,
  passwordChangeRequiredResponse,
  unauthorizedResponse,
} from "@/lib/http/response";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const ALLOWED_STAGES = new Set([
  "notice_5",
  "warning_10",
  "warning_15",
  "withdrawal_20",
]);
const ALLOWED_ACTIONS = new Set(["complete", "reopen"]);

async function requireAdmin(request: Request, enrollmentId: string) {
  const user = await getSessionUser(request);
  if (!user) {
    return { response: unauthorizedResponse() } as const;
  }
  if (user.passwordChangeRequired) {
    return { response: passwordChangeRequiredResponse() } as const;
  }
  if (user.role !== "admin") {
    await getSupabaseServerClient().from("audit_logs").insert({
      actor_user_id: user.id,
      action: "authorization.denied",
      resource_type: "admin_attendance_intervention",
      resource_id: enrollmentId,
      metadata: {
        route: `/api/admin/enrollments/${enrollmentId}/interventions`,
      },
    });
    return {
      response: jsonResponse(
        { error: "管理者権限が必要です。" },
        { status: 403 },
      ),
    } as const;
  }
  return { user } as const;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return jsonResponse(
      { error: "訓練条件が見つかりません。" },
      { status: 404 },
    );
  }

  const authorization = await requireAdmin(request, id);
  if ("response" in authorization) {
    return authorization.response;
  }

  const { data, error } = await getSupabaseServerClient()
    .from("training_attendance_intervention_status")
    .select(
      "training_enrollment_id,user_id,stage,threshold_percent,actual_absence_days,judged_absence_days,absence_limit_days,estimated_training_days,threshold_absence_days,absence_rate_percent,reached,current_snapshot_handled,handled_at,handled_by_user_id,latest_event_id,latest_event_action,latest_event_note,latest_event_at",
    )
    .eq("training_enrollment_id", id)
    .order("threshold_percent");

  if (error) {
    return jsonResponse(
      { error: "対応状況を取得できませんでした。" },
      { status: 500 },
    );
  }
  if (!data || data.length === 0) {
    return jsonResponse(
      { error: "訓練条件が見つかりません。" },
      { status: 404 },
    );
  }

  return jsonResponse({ interventions: data });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!assertSameOrigin(request)) {
    return jsonResponse({ error: "不正なリクエストです。" }, { status: 403 });
  }

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return jsonResponse(
      { error: "訓練条件が見つかりません。" },
      { status: 404 },
    );
  }

  const authorization = await requireAdmin(request, id);
  if ("response" in authorization) {
    return authorization.response;
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "入力内容が不正です。" }, { status: 400 });
  }

  const targetUserId =
    typeof body.targetUserId === "string" ? body.targetUserId.trim() : "";
  const stage = typeof body.stage === "string" ? body.stage.trim() : "";
  const action = typeof body.action === "string" ? body.action.trim() : "";
  const note =
    typeof body.note === "string" ? body.note.trim().slice(0, 501) : "";

  if (
    !UUID_PATTERN.test(targetUserId) ||
    !ALLOWED_STAGES.has(stage) ||
    !ALLOWED_ACTIONS.has(action) ||
    note.length === 0 ||
    note.length > 500
  ) {
    return jsonResponse(
      {
        error:
          "対応内容を確認してください。段階・操作・500文字以内の対応記録が必要です。",
      },
      { status: 400 },
    );
  }

  const { data, error } = await getSupabaseServerClient().rpc(
    "manage_attendance_intervention",
    {
      p_actor_user_id: authorization.user.id,
      p_enrollment_id: id,
      p_target_user_id: targetUserId,
      p_stage: stage,
      p_action: action,
      p_note: note,
    },
  );

  if (error) {
    const status =
      error.code === "42501"
        ? 403
        : error.code === "P0002"
          ? 404
          : error.code === "23514"
            ? 409
            : 400;
    const message =
      error.code === "42501"
        ? "管理者権限が必要です。"
        : error.code === "P0002"
          ? "対象の受講生または訓練条件が見つかりません。"
          : error.code === "23514"
            ? "この段階にはまだ到達していないため、対応済みにできません。"
            : "対応状況を更新できませんでした。入力内容を確認してください。";
    return jsonResponse({ error: message }, { status });
  }

  const result = data as {
    changed?: boolean;
    current_snapshot_handled?: boolean;
  };
  const message = result.changed
    ? result.current_snapshot_handled
      ? "現在の欠席状況に対する対応を記録しました。"
      : "対応済みを解除し、再対応が必要な状態に戻しました。"
    : result.current_snapshot_handled
      ? "現在の欠席状況はすでに対応済みです。"
      : "現在の欠席状況は未対応の状態です。";

  return jsonResponse({ result, message });
}
