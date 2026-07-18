import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  getSessionUserFromToken,
  SESSION_COOKIE_NAME,
  type SessionUser,
} from "@/lib/auth/session";

export async function getCurrentSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
  return getSessionUserFromToken(token);
}

export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getCurrentSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function requireStudent(): Promise<SessionUser> {
  const user = await requireSessionUser();
  if (user.passwordChangeRequired) {
    redirect("/password/change");
  }
  if (user.role !== "student") {
    redirect("/admin");
  }
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireSessionUser();
  if (user.passwordChangeRequired) {
    redirect("/password/change");
  }
  if (user.role !== "admin") {
    redirect("/dashboard");
  }
  return user;
}
