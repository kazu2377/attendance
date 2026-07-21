import {
  assertSameOrigin,
  clearSessionCookie,
  getSessionUser,
  revokeSession,
} from "@/lib/auth/session";
import {
  writeSecurityAudit,
} from "@/lib/auth/security";
import { jsonResponse } from "@/lib/http/response";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return jsonResponse({ error: "不正なリクエストです。" }, { status: 403 });
  }

  const user = await getSessionUser(request);
  await revokeSession(request);
  if (user) {
    await writeSecurityAudit(request, {
      actorUserId: user.id,
      action: "auth.logout",
      resourceType: "authentication",
    });
  }
  return jsonResponse(
    { ok: true },
    {
      headers: {
        "Set-Cookie": clearSessionCookie(),
      },
    },
  );
}
