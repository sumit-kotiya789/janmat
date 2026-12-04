import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/auth-forms";
import { getCreatorUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string; error?: string }>;
}) {
  if (await getCreatorUser()) redirect("/dashboard");
  const sp = await searchParams;
  const notice = sp.reset
    ? "Password saved. Sign in with your new password."
    : sp.error === "forbidden"
      ? "That page needs a different account."
      : undefined;
  return <LoginForm notice={notice} />;
}
