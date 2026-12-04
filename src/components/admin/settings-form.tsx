"use client";

import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Field, fieldProps, handleFormError } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { api } from "@/lib/api-client";
import type { SiteSettings } from "@/lib/settings";

/** Form-side shape: the email list is edited as text, one address per line or comma-separated. */
const formSchema = z.object({
  siteName: z.string().trim().min(2, "At least 2 characters").max(40),
  registrationsOpen: z.boolean(),
  defaultMaxVotesPerIp: z.number({ error: "Enter a number" }).int().min(1).max(10000),
  minSecondsOnPage: z.number({ error: "Enter a number" }).int().min(0).max(120),
  notifyStaffOnSubmission: z.boolean(),
  staffNotificationEmails: z
    .string()
    .max(2000)
    .refine((v) => splitEmails(v).every((e) => z.email().safeParse(e).success), "One or more addresses look wrong")
    .refine((v) => splitEmails(v).length <= 20, "Up to 20 addresses"),
  announcement: z.string().trim().max(200),
});
type FormValues = z.infer<typeof formSchema>;

function splitEmails(v: string) {
  return v
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function SettingsForm({ initial }: { initial: SiteSettings }) {
  const router = useRouter();
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { ...initial, staffNotificationEmails: initial.staffNotificationEmails.join("\n") },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      const res = await api<{ settings: SiteSettings }>("/api/admin/settings", {
        method: "PUT",
        body: { ...v, staffNotificationEmails: splitEmails(v.staffNotificationEmails) },
      });
      form.reset({ ...res.settings, staffNotificationEmails: res.settings.staffNotificationEmails.join("\n") });
      toast.success("Settings saved");
      router.refresh();
    } catch (err) {
      handleFormError(form, err);
    }
  });

  const toggle = (name: "registrationsOpen" | "notifyStaffOnSubmission", label: string, hint: string) => (
    <div className="border-border flex items-start justify-between gap-4 rounded-lg border p-3">
      <div>
        <label htmlFor={name} className="text-sm font-medium">
          {label}
        </label>
        <p className="text-muted-foreground text-xs">{hint}</p>
      </div>
      <Controller
        control={form.control}
        name={name}
        render={({ field }) => <Switch id={name} checked={field.value} onCheckedChange={field.onChange} />}
      />
    </div>
  );

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-2xl space-y-8">
      <section className="space-y-4">
        <h2 className="text-sm font-semibold">Site</h2>
        <Field label="Site name" htmlFor="siteName" error={errors.siteName?.message} hint="Used in emails.">
          <Input
            {...form.register("siteName")}
            {...fieldProps("siteName", errors.siteName?.message, true)}
            className="h-10"
          />
        </Field>
        <Field
          label="Announcement banner"
          htmlFor="announcement"
          error={errors.announcement?.message}
          hint="Shown at the top of public pages. Leave empty to hide."
        >
          <Input
            {...form.register("announcement")}
            {...fieldProps("announcement", errors.announcement?.message, true)}
            className="h-10"
          />
        </Field>
        {toggle(
          "registrationsOpen",
          "Allow new organiser sign-ups",
          "Voting is unaffected; this only blocks new accounts.",
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-semibold">Voting</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Default votes per network"
            htmlFor="defaultMaxVotesPerIp"
            error={errors.defaultMaxVotesPerIp?.message}
            hint="For new elections. Adjustable per election."
          >
            <Input
              type="number"
              {...form.register("defaultMaxVotesPerIp", { valueAsNumber: true })}
              {...fieldProps("defaultMaxVotesPerIp", errors.defaultMaxVotesPerIp?.message, true)}
              className="h-10"
            />
          </Field>
          <Field
            label="Minimum seconds on the ballot"
            htmlFor="minSecondsOnPage"
            error={errors.minSecondsOnPage?.message}
            hint="Votes sent faster than this are treated as bots."
          >
            <Input
              type="number"
              {...form.register("minSecondsOnPage", { valueAsNumber: true })}
              {...fieldProps("minSecondsOnPage", errors.minSecondsOnPage?.message, true)}
              className="h-10"
            />
          </Field>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-semibold">Email</h2>
        {toggle(
          "notifyStaffOnSubmission",
          "Email reviewers about new submissions",
          "Every active staff member and admin gets one email per submission.",
        )}
        <Field
          label="Extra notification addresses"
          htmlFor="staffNotificationEmails"
          error={errors.staffNotificationEmails?.message}
          hint="Also notified about submissions. One per line."
        >
          <Textarea
            rows={3}
            {...form.register("staffNotificationEmails")}
            {...fieldProps("staffNotificationEmails", errors.staffNotificationEmails?.message, true)}
          />
        </Field>
        <p className="text-muted-foreground text-xs">
          SMTP connection details come from environment variables (SMTP_HOST, SMTP_PORT, …) so secrets never live in the
          database. Without SMTP_HOST, emails are written to the dev outbox and logged.
        </p>
      </section>

      <SubmitButton loading={isSubmitting} disabled={!isDirty} className="h-10">
        Save settings
      </SubmitButton>
    </form>
  );
}
