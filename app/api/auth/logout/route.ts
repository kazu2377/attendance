import {
  assertSameOrigin,
  clearSessionCookie,
  revokeSession,
} from "@/lib/auth/session";
import { jsonResponse } from "@/lib/http/response";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return jsonResponse({ error: "不正なリクエストです。" }, { status: 403 });
  }

  await revokeSession(request);
  return jsonResponse(
    { ok: true },
    {
      headers: {
        "Set-Cookie": clearSessionCookie(),
      },
    },
  );
}
