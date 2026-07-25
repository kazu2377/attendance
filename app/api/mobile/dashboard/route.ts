import { getMobileSessionUser } from "@/lib/auth/session";
import { getStudentDashboardData } from "@/lib/dashboard/student";
import {
  jsonResponse,
  passwordChangeRequiredResponse,
  unauthorizedResponse,
} from "@/lib/http/response";

export async function GET(request: Request) {
  const user = await getMobileSessionUser(request);
  if (!user) {
    return unauthorizedResponse();
  }
  if (user.passwordChangeRequired) {
    return passwordChangeRequiredResponse();
  }
  if (user.role !== "student") {
    return jsonResponse(
      { error: "このアプリは受講生アカウント専用です。" },
      { status: 403 },
    );
  }

  try {
    return jsonResponse(await getStudentDashboardData(user));
  } catch (error) {
    return jsonResponse(
      {
        error:
          error instanceof Error
            ? error.message
            : "出席情報を取得できませんでした。",
      },
      { status: 500 },
    );
  }
}
