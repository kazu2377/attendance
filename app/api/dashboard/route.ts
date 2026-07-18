import { getSessionUser } from "@/lib/auth/session";
import { getStudentDashboardData } from "@/lib/dashboard/student";
import {
  jsonResponse,
  passwordChangeRequiredResponse,
  unauthorizedResponse,
} from "@/lib/http/response";

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return unauthorizedResponse();
  }
  if (user.passwordChangeRequired) {
    return passwordChangeRequiredResponse();
  }

  if (user.role === "admin") {
    return jsonResponse({ user, admin: true });
  }

  try {
    return jsonResponse(await getStudentDashboardData(user));
  } catch (error) {
    return jsonResponse(
      {
        error:
          error instanceof Error
            ? error.message
            : "欠席情報を取得できませんでした。",
      },
      { status: 500 },
    );
  }
}
