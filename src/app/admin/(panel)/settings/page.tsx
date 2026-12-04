import type { Metadata } from "next";
import { requirePageRole } from "@/lib/auth/guard";
import { getSettings } from "@/lib/settings";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/admin/page-header";
import { SettingsForm } from "@/components/admin/settings-form";
import { StatusPill } from "@/components/admin/status-pill";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requirePageRole("ADMIN", "/admin/login");
  const settings = await getSettings();
  const smtp = env().SMTP_HOST;
  return (
    <>
      <PageHeader
        title="Settings"
        description="Site-wide behaviour. Changes are audit-logged."
        actions={
          <StatusPill tone={smtp ? "ok" : "warn"} label={smtp ? `SMTP: ${smtp}` : "SMTP not configured (dev outbox)"} />
        }
      />
      <SettingsForm initial={settings} />
    </>
  );
}
