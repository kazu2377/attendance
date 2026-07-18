import { redirect } from "next/navigation";
import { LoginForm } from "@/app/components/login-form";
import { getCurrentSessionUser } from "@/lib/auth/current-user";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ passwordChanged?: string }>;
}) {
  const user = await getCurrentSessionUser();
  if (user) {
    redirect(
      user.passwordChangeRequired
        ? "/password/change"
        : user.role === "admin"
          ? "/admin"
          : "/dashboard",
    );
  }
  const query = await searchParams;
  return <LoginForm passwordChanged={query.passwordChanged === "1"} />;
}
