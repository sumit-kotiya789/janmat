import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BackofficeLoginPage } from "@/components/auth/backoffice-login-page";
import { getStaffUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Admin sign in" };

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const user = await getStaffUser();
  if (user?.role === "ADMIN" && !sp.error) redirect("/admin");
  const notice = sp.reset
    ? "Password saved. Sign in to continue."
    : sp.error || user
      ? "This panel needs an admin account."
      : undefined;
  return <BackofficeLoginPage panel="admin" notice={notice} />;
}
