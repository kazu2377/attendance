import {
  getBearerToken,
  getMobileSessionUser,
  revokeSessionToken,
} from "@/lib/auth/session";
import { writeSecurityAudit } from "@/lib/auth/security";
import { jsonResponse, unauthorizedResponse } from "@/lib/http/response";

export async function POST(request: Request) {
  const token = getBearerToken(request);
  if (!token) {
    return unauthorizedResponse();
  }

  const user = await getMobileSessionUser(request);
  await revokeSessionToken(token);
  if (user) {
    await writeSecurityAudit(request, {
      actorUserId: user.id,
      action: "auth.logout",
      resourceType: "authentication",
      metadata: { client: "mobile" },
    });
  }

  return jsonResponse({ ok: true });
}
