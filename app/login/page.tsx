import { redirect } from "next/navigation";
import { LoginForm } from "@/app/components/login-form";
import { getCurrentSessionUser } from "@/lib/auth/current-user";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentSessionUser();
  if (user) {
    redirect(user.role === "admin" ? "/admin" : "/dashboard");
  }
  return <LoginForm />;
}
