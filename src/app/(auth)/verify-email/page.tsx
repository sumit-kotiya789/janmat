import type { Metadata } from "next";
import { VerifyEmailPanel } from "@/components/auth/verify-email-panel";
import { getCreatorUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Verify your email" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const user = await getCreatorUser();
  return (
    <VerifyEmailPanel
      token={typeof token === "string" ? token : undefined}
      email={user?.email}
      alreadyVerified={!token && Boolean(user?.emailVerified)}
    />
  );
}
