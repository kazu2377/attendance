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
  return !origin || origin === new URL(request.url).origin;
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

export async function createSession(userId: string, request: Request) {
  const token = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256(token);
  const expiresAt = new Date(
    Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  ).toISOString();
  const userAgent = request.headers.get("user-agent")?.slice(0, 500) ?? null;
  const supabase = getSupabaseServerClient();

  const { error } = await supabase.from("app_sessions").insert({
    user_id: userId,
    token_hash: tokenHash,
    expires_at: expiresAt,
    user_agent: userAgent,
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
    .select("id,user_id,last_seen_at")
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
      "id,login_id,display_name,role,status,password_change_required",
    )
    .eq("id", session.user_id)
    .eq("status", "active")
    .maybeSingle();

  if (userError || !user) {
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

export async function revokeSession(request: Request) {
  const token = getCookie(request, SESSION_COOKIE_NAME);
  if (!token) {
    return;
  }

  const tokenHash = await sha256(token);
  await getSupabaseServerClient()
    .from("app_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("token_hash", tokenHash)
    .is("revoked_at", null);
}
