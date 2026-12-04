"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";
import { OtpInput } from "@/components/forms/otp-input";
import { SubmitButton } from "@/components/forms/submit-button";
import { CheckDraw } from "@/components/animation/check-draw";
import { AuthHeading } from "@/components/auth/auth-forms";
import { api, ApiError } from "@/lib/api-client";

type Props = { token?: string; email?: string; alreadyVerified?: boolean };

export function VerifyEmailPanel({ token, email: sessionEmail, alreadyVerified }: Props) {
  const router = useRouter();
  const [email, setEmail] = useState(sessionEmail ?? "");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ redirect: string } | null>(alreadyVerified ? { redirect: "/dashboard" } : null);
  const [cooldown, setCooldown] = useState(0);
  const tokenTried = useRef(false);

  async function verify(body: Record<string, string>) {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ redirect: string }>("/api/auth/verify-email", { body });
      setDone(res);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Verification failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  // Clicking the emailed link lands here with ?token=…; verify straight away.
  useEffect(() => {
    if (token && !tokenTried.current) {
      tokenTried.current = true;
      void verify({ token });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function resend() {
    try {
      const res = await api<{ message: string }>("/api/auth/resend-verification", {
        body: sessionEmail ? {} : { email },
      });
      toast.success(res.message);
      setCooldown(60);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send a new code.");
    }
  }

  if (done) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex flex-col items-start gap-5"
        role="status"
      >
        <CheckDraw className="size-20" />
        <AuthHeading title="Email confirmed" subtitle="You can now create campaigns and submit them for review." />
        <Link
          href={done.redirect}
          className="bg-primary text-primary-foreground inline-flex h-11 items-center rounded-xl px-5 text-sm font-semibold"
        >
          {done.redirect === "/dashboard" ? "Go to my campaigns" : "Sign in"}
        </Link>
      </motion.div>
    );
  }

  return (
    <>
      <div className="bg-secondary text-primary mb-6 flex size-14 items-center justify-center rounded-2xl">
        <MailCheck className="size-7" />
      </div>
      <AuthHeading
        title="Check your inbox"
        subtitle={
          sessionEmail ? (
            <>
              We sent a link and a 6-digit code to <strong className="text-foreground">{sessionEmail}</strong>. Click
              the link, or type the code here.
            </>
          ) : (
            "Enter your email and the 6-digit code from the message we sent."
          )
        }
      />
      <AnimatePresence>
        {token && busy ? (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-4 text-sm" role="status">
            Confirming your link…
          </motion.p>
        ) : null}
      </AnimatePresence>
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!/^\d{6}$/.test(otp)) return setError("Enter all 6 digits of the code.");
          void verify({ email, otp });
        }}
      >
        {!sessionEmail ? (
          <Field label="Email" htmlFor="email">
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 rounded-xl"
            />
          </Field>
        ) : null}
        <Field label="Verification code" htmlFor="otp" error={error ?? undefined}>
          <OtpInput value={otp} onChange={setOtp} invalid={Boolean(error)} />
        </Field>
        <SubmitButton loading={busy} className="w-full">
          Confirm email
        </SubmitButton>
      </form>
      <div className="mt-6 flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Didn&apos;t get it?</span>
        <button
          type="button"
          onClick={resend}
          disabled={cooldown > 0 || (!sessionEmail && !email)}
          className="text-primary font-semibold hover:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Send a new code"}
        </button>
      </div>
    </>
  );
}
