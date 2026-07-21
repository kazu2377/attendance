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

async function requireAdminActor(request: Request) {
  if (!assertSameOrigin(request)) {
    return {
      error: jsonResponse(
        { error: "不正なリクエストです。" },
        { status: 403 },
      ),
    };
  }

  const user = await getSessionUser(request);
  if (!user) {
    return { error: unauthorizedResponse() };
  }
  if (user.passwordChangeRequired) {
    return { error: passwordChangeRequiredResponse() };
  }

  const supabase = getSupabaseServerClient();
  if (user.role !== "admin") {
    await auditAuthorizationDenied(
      request,
      "admin_course_management",
      user.id,
    );
    return {
      error: jsonResponse(
        { error: "管理者権限が必要です。" },
        { status: 403 },
      ),
    };
  }

  return { user, supabase };
}

export async function GET(request: Request) {
  const context = await requireAdminActor(request);
  if (context.error) {
    return context.error;
  }

  const { data, error } = await context.supabase
    .from("training_courses")
    .select(
      "id,name,default_duration_months,default_absence_limit_days,active,created_at,updated_at",
    )
    .order("active", { ascending: false })
    .order("name", { ascending: true });

  if (error) {
    return jsonResponse(
      { error: "コース一覧を取得できませんでした。" },
      { status: 500 },
    );
  }

  return jsonResponse({
    courses: (data ?? []).map((row) => serializeCourse(row as CourseRow)),
  });
}

export async function POST(request: Request) {
  const context = await requireAdminActor(request);
  if (context.error) {
    return context.error;
  }
  const { user, supabase } = context;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "入力内容が不正です。" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const defaultDurationMonths = Number(body.defaultDurationMonths);
  const defaultAbsenceLimitDays = Number(body.defaultAbsenceLimitDays);

  if (
    name.length === 0 ||
    name.length > 100 ||
    !Number.isInteger(defaultDurationMonths) ||
    defaultDurationMonths < 1 ||
    defaultDurationMonths > 60 ||
    !Number.isFinite(defaultAbsenceLimitDays) ||
    defaultAbsenceLimitDays <= 0 ||
    defaultAbsenceLimitDays > 366 ||
    !Number.isInteger(defaultAbsenceLimitDays * 2)
  ) {
    return jsonResponse(
      { error: "登録内容を確認してください。" },
      { status: 400 },
    );
  }

  const { data, error } = await supabase.rpc("create_training_course", {
    p_actor_user_id: user.id,
    p_name: name,
    p_default_duration_months: defaultDurationMonths,
    p_default_absence_limit_days: defaultAbsenceLimitDays,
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
          : 400;
    const message =
      error.code === "23505"
        ? "このコース名はすでに使用されています。"
        : error.code === "42501"
          ? "管理者権限が必要です。"
          : "コースを登録できませんでした。入力内容を確認してください。";
    return jsonResponse({ error: message }, { status });
  }

  return jsonResponse(
    {
      course: serializeCourse(data as CourseRow),
      message: `${name}を登録しました。`,
    },
    { status: 201 },
  );
}
