import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading, ResetPasswordForm } from "@/components/auth/auth-forms";
import { peekPasswordToken } from "@/lib/auth/tokens";

export const metadata: Metadata = { title: "Choose a password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; invite?: string }>;
}) {
  const { token } = await searchParams;
  const info = typeof token === "string" && token.length >= 20 ? await peekPasswordToken(token) : null;

  if (!info || info.state !== "ok") {
    const reason =
      info?.state === "expired"
        ? "This link has expired."
        : info?.state === "used"
          ? "This link has already been used."
          : "This link isn't valid.";
    return (
      <>
        <AuthHeading title="Link not valid" subtitle={`${reason} Request a fresh one and try again.`} />
        <Link href="/forgot-password" className="text-primary font-semibold hover:underline">
          Send me a new link
        </Link>
      </>
    );
  }

  return <ResetPasswordForm token={token!} invite={info.purpose === "INVITE"} name={info.user?.name} />;
}
