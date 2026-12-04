"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import { toast } from "sonner";
import type { z } from "zod";
import { Input } from "@/components/ui/input";
import { Field, fieldProps, handleFormError } from "@/components/forms/field";
import { PasswordInput, PasswordMeter } from "@/components/forms/password-input";
import { SubmitButton } from "@/components/forms/submit-button";
import { api } from "@/lib/api-client";
import {
  backofficeLoginSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validators";

export function AuthHeading({ title, subtitle }: { title: string; subtitle?: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="mb-8 space-y-2"
    >
      <h1 className="font-display text-5xl leading-none font-extrabold">{title}</h1>
      {subtitle ? <p className="text-muted-foreground">{subtitle}</p> : null}
    </motion.div>
  );
}

const inputCls = "h-11 rounded-xl";

// ─── Creator login ─────────────────────────────────────────────────────
export function LoginForm({ notice }: { notice?: string }) {
  const router = useRouter();
  const form = useForm<z.input<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const res = await api<{ redirect: string }>("/api/auth/login", { body: values });
      toast.success("Welcome back");
      router.push(res.redirect);
      router.refresh();
    } catch (err) {
      handleFormError(form, err);
    }
  });

  return (
    <>
      <AuthHeading
        title="Sign in"
        subtitle={
          <>
            New here?{" "}
            <Link href="/register" className="text-primary font-semibold hover:underline">
              Create an organiser account
            </Link>
          </>
        }
      />
      {notice ? <p className="bg-secondary mb-6 rounded-xl px-4 py-3 text-sm">{notice}</p> : null}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input
            {...form.register("email")}
            {...fieldProps("email", errors.email?.message)}
            type="email"
            autoComplete="email"
            className={inputCls}
          />
        </Field>
        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
          aside={
            <Link href="/forgot-password" className="text-primary text-xs font-medium hover:underline">
              Forgot password?
            </Link>
          }
        >
          <PasswordInput
            {...form.register("password")}
            {...fieldProps("password", errors.password?.message)}
            autoComplete="current-password"
          />
        </Field>
        <SubmitButton loading={isSubmitting} className="w-full">
          Sign in
        </SubmitButton>
      </form>
    </>
  );
}

// ─── Register ──────────────────────────────────────────────────────────
export function RegisterForm() {
  const router = useRouter();
  const form = useForm<z.input<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const password = useWatch({ control: form.control, name: "password" }) ?? "";

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const res = await api<{ redirect: string }>("/api/auth/register", { body: values });
      toast.success("Account created — check your inbox");
      router.push(res.redirect);
      router.refresh();
    } catch (err) {
      handleFormError(form, err);
    }
  });

  return (
    <>
      <AuthHeading
        title="Run an election"
        subtitle={
          <>
            Already have an account?{" "}
            <Link href="/login" className="text-primary font-semibold hover:underline">
              Sign in
            </Link>
          </>
        }
      />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Field label="Your name" htmlFor="name" error={errors.name?.message}>
          <Input
            {...form.register("name")}
            {...fieldProps("name", errors.name?.message)}
            autoComplete="name"
            className={inputCls}
          />
        </Field>
        <Field label="Email" htmlFor="email" error={errors.email?.message} hint="We'll send a confirmation link here.">
          <Input
            {...form.register("email")}
            {...fieldProps("email", errors.email?.message, true)}
            type="email"
            autoComplete="email"
            className={inputCls}
          />
        </Field>
        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
          hint="10+ characters with letters and numbers."
        >
          <PasswordInput
            {...form.register("password")}
            {...fieldProps("password", errors.password?.message, true)}
            autoComplete="new-password"
          />
        </Field>
        <PasswordMeter value={password} />
        <SubmitButton loading={isSubmitting} className="w-full">
          Create account
        </SubmitButton>
        <p className="text-muted-foreground text-xs">
          Voters never need an account. This one is for people who organise elections.
        </p>
      </form>
    </>
  );
}

// ─── Forgot password ───────────────────────────────────────────────────
export function ForgotPasswordForm() {
  const [sent, setSent] = useState<string | null>(null);
  const form = useForm<z.input<typeof forgotPasswordSchema>>({ resolver: zodResolver(forgotPasswordSchema) });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const res = await api<{ message: string }>("/api/auth/forgot-password", { body: values });
      setSent(res.message);
    } catch (err) {
      handleFormError(form, err);
    }
  });

  return (
    <>
      <AuthHeading title="Reset password" subtitle="Enter your email and we'll send you a link to choose a new one." />
      {sent ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="border-border bg-card space-y-4 rounded-2xl border p-6"
          role="status"
        >
          <p className="font-semibold">Check your inbox</p>
          <p className="text-muted-foreground text-sm">{sent}</p>
          <Link href="/login" className="text-primary text-sm font-semibold hover:underline">
            Back to sign in
          </Link>
        </motion.div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <Field label="Email" htmlFor="email" error={errors.email?.message}>
            <Input
              {...form.register("email")}
              {...fieldProps("email", errors.email?.message)}
              type="email"
              autoComplete="email"
              className={inputCls}
            />
          </Field>
          <SubmitButton loading={isSubmitting} className="w-full">
            Send reset link
          </SubmitButton>
          <Link href="/login" className="text-muted-foreground hover:text-foreground block text-center text-sm">
            Back to sign in
          </Link>
        </form>
      )}
    </>
  );
}

// ─── Reset password / accept invite ────────────────────────────────────
export function ResetPasswordForm({ token, invite, name }: { token: string; invite: boolean; name?: string }) {
  const router = useRouter();
  const form = useForm<z.input<typeof resetPasswordSchema>>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, password: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const password = useWatch({ control: form.control, name: "password" }) ?? "";

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const res = await api<{ redirect: string }>("/api/auth/reset-password", { body: values });
      toast.success(
        invite ? "Password set — you can sign in now" : "Password updated — sign in with your new password",
      );
      router.push(res.redirect);
    } catch (err) {
      handleFormError(form, err);
    }
  });

  return (
    <>
      <AuthHeading
        title={invite ? "Set your password" : "Choose a new password"}
        subtitle={invite && name ? `Welcome to the review team, ${name}.` : "You'll be signed out on other devices."}
      />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <input type="hidden" {...form.register("token")} />
        <Field
          label="New password"
          htmlFor="password"
          error={errors.password?.message ?? errors.token?.message}
          hint="10+ characters with letters and numbers."
        >
          <PasswordInput
            {...form.register("password")}
            {...fieldProps("password", errors.password?.message, true)}
            autoComplete="new-password"
          />
        </Field>
        <PasswordMeter value={password} />
        <SubmitButton loading={isSubmitting} className="w-full">
          {invite ? "Activate account" : "Save password"}
        </SubmitButton>
      </form>
    </>
  );
}

// ─── Staff / admin login ───────────────────────────────────────────────
export function BackofficeLoginForm({ panel, notice }: { panel: "staff" | "admin"; notice?: string }) {
  const router = useRouter();
  const form = useForm<z.input<typeof backofficeLoginSchema>>({
    resolver: zodResolver(backofficeLoginSchema),
    defaultValues: { panel, email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const res = await api<{ redirect: string }>("/api/backoffice/login", { body: values });
      router.push(res.redirect);
      router.refresh();
    } catch (err) {
      handleFormError(form, err);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {notice ? <p className="bg-secondary rounded-lg px-3 py-2 text-sm">{notice}</p> : null}
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input
          {...form.register("email")}
          {...fieldProps("email", errors.email?.message)}
          type="email"
          autoComplete="username"
          className="h-10"
        />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password?.message}>
        <PasswordInput
          {...form.register("password")}
          {...fieldProps("password", errors.password?.message)}
          autoComplete="current-password"
          className="h-10"
        />
      </Field>
      <SubmitButton loading={isSubmitting} className="h-10 w-full">
        Sign in to {panel === "admin" ? "admin" : "staff"} panel
      </SubmitButton>
      <Link href="/forgot-password" className="text-muted-foreground hover:text-foreground block text-center text-xs">
        Forgot password?
      </Link>
    </form>
  );
}
