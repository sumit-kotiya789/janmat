import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BackofficeLoginPage } from "@/components/auth/backoffice-login-page";
import { getStaffUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Staff sign in" };

export default async function StaffLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const user = await getStaffUser();
  if (user && !sp.error) redirect("/staff/queue");
  const notice = sp.reset
    ? "Password saved. Sign in to continue."
    : sp.error
      ? "That page needs a different account."
      : undefined;
  return <BackofficeLoginPage panel="staff" notice={notice} />;
}
