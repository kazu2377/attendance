import { redirect } from "next/navigation";
import { getCurrentSessionUser } from "@/lib/auth/current-user";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getCurrentSessionUser();
  if (!user) {
    redirect("/login");
  }
  redirect(
    user.passwordChangeRequired
      ? "/password/change"
      : user.role === "admin"
        ? "/admin"
        : "/dashboard",
  );
}
