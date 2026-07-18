import { redirect } from "next/navigation";
import { PasswordChangeForm } from "@/app/components/password-change-form";
import { requireSessionUser } from "@/lib/auth/current-user";

export const dynamic = "force-dynamic";

export default async function PasswordChangePage() {
  const user = await requireSessionUser();
  if (!user.passwordChangeRequired) {
    redirect(user.role === "admin" ? "/admin" : "/dashboard");
  }

  return <PasswordChangeForm displayName={user.displayName} />;
}
