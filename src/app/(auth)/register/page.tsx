import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm, AuthHeading } from "@/components/auth/auth-forms";
import { getCreatorUser } from "@/lib/auth/session";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Create an organiser account" };

export default async function RegisterPage() {
  if (await getCreatorUser()) redirect("/dashboard");
  if (!(await getSettings()).registrationsOpen) {
    return (
      <>
        <AuthHeading title="Sign-ups are paused" subtitle="New organiser accounts are temporarily closed." />
        <Link href="/login" className="text-primary font-semibold hover:underline">
          Sign in to an existing account
        </Link>
      </>
    );
  }
  return <RegisterForm />;
}
