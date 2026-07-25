import "server-only";

import { getSupabaseServerClient } from "@/lib/supabase/server";

export const SESSION_COOKIE_NAME = "attend_session";
const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

export type SessionUser = {
  id: string;
  loginId: string;
  displayName: string;
  role: "student" | "admin";
  passwordChangeRequired: boolean;
};

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/u, "");
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function getCookie(request: Request, name: string) {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) {
    return null;
  }

  for (const part of cookieHeader.split(";")) {
    const [key, ...valueParts] = part.trim().split("=");
    if (key === name) {
      return decodeURIComponent(valueParts.join("="));
    }
  }
  return null;
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;
  if (origin) {
    return origin === requestOrigin;
  }

  // Some clients omit Origin. Modern browsers still send Fetch Metadata, so a
  // missing Origin must not turn a cross-site mutation into an allowed request.
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite) {
    return fetchSite === "same-origin" || fetchSite === "none";
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).origin === requestOrigin;
    } catch {
      return false;
    }
  }

  // Preserve support for non-browser clients where none of these browser
  // headers exist; cookie/session authorization is still required afterwards.
  return true;
}

export function createSessionCookie(token: string) {
  return [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
  ].join("; ");
}

export function clearSessionCookie() {
  return [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "Max-Age=0",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
  ].join("; ");
}

export type SessionMaterial = {
  token: string;
  tokenHash: string;
  expiresAt: string;
  userAgent: string | null;
};

// ログイン以外の一般用途向けにセッションの素材（トークン・ハッシュ・有効期限）
// を生成する。ログイン経路は TOCTOU 対策のため DB 関数 issue_login_session に
// これらを渡してアトミックに発行する。
export async function generateSessionMaterial(
  request: Request,
): Promise<SessionMaterial> {
  const token = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256(token);
  const expiresAt = new Date(
    Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  ).toISOString();
  const userAgent = request.headers.get("user-agent")?.slice(0, 500) ?? null;
  return { token, tokenHash, expiresAt, userAgent };
}

export async function createSession(userId: string, request: Request) {
  const { token, tokenHash, expiresAt, userAgent } =
    await generateSessionMaterial(request);
  const supabase = getSupabaseServerClient();

  // セッション発行時点の credential_version をスナップショットとして保存する。
  const { data: account, error: accountError } = await supabase
    .from("app_users")
    .select("credential_version")
    .eq("id", userId)
    .eq("status", "active")
    .maybeSingle();

  if (accountError || !account) {
    throw new Error("セッションを作成できませんでした。");
  }

  const { error } = await supabase.from("app_sessions").insert({
    user_id: userId,
    token_hash: tokenHash,
    expires_at: expiresAt,
    user_agent: userAgent,
    credential_version: account.credential_version,
  });

  if (error) {
    throw new Error("セッションを作成できませんでした。");
  }

  return token;
}

export async function getSessionUserFromToken(token: string | null) {
  if (!token) {
    return null;
  }

  const tokenHash = await sha256(token);
  const now = new Date().toISOString();
  const supabase = getSupabaseServerClient();
  const { data: session, error: sessionError } = await supabase
    .from("app_sessions")
    .select("id,user_id,last_seen_at,credential_version")
    .eq("token_hash", tokenHash)
    .is("revoked_at", null)
    .gt("expires_at", now)
    .maybeSingle();

  if (sessionError || !session) {
    return null;
  }

  const { data: user, error: userError } = await supabase
    .from("app_users")
    .select(
      "id,login_id,display_name,role,status,password_change_required,credential_version",
    )
    .eq("id", session.user_id)
    .eq("status", "active")
    .maybeSingle();

  if (userError || !user) {
    return null;
  }

  // セッション発行時の credential_version と現在値が一致する場合のみ有効。
  // 不一致（停止・権限変更・パスワード再設定/変更で世代が進んだ）なら失効扱い。
  if (session.credential_version !== user.credential_version) {
    return null;
  }

  const lastSeen = new Date(session.last_seen_at).getTime();
  if (Date.now() - lastSeen > 15 * 60 * 1000) {
    await supabase
      .from("app_sessions")
      .update({ last_seen_at: now })
      .eq("id", session.id);
  }

  return {
    id: user.id,
    loginId: user.login_id,
    displayName: user.display_name,
    role: user.role,
    passwordChangeRequired: user.password_change_required,
  } as SessionUser;
}

export async function getSessionUser(request: Request) {
  return getSessionUserFromToken(getCookie(request, SESSION_COOKIE_NAME));
}

export function getBearerToken(request: Request) {
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/);
  return match?.[1] ?? null;
}

export async function getMobileSessionUser(request: Request) {
  return getSessionUserFromToken(getBearerToken(request));
}

export async function revokeSession(request: Request) {
  const token = getCookie(request, SESSION_COOKIE_NAME);
  if (!token) {
    return;
  }

  await revokeSessionToken(token);
}

export async function revokeSessionToken(token: string) {
  const tokenHash = await sha256(token);
  await getSupabaseServerClient()
    .from("app_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("token_hash", tokenHash)
    .is("revoked_at", null);
}
