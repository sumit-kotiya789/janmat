import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/guard";
import { DEFAULT_TEMPLATES, TEMPLATE_KEYS } from "@/emails/templates";
import { PageHeader, DataTable, th, td, tr } from "@/components/admin/page-header";
import { StatusPill } from "@/components/admin/status-pill";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Email templates" };

export default async function EmailTemplatesPage() {
  await requirePageRole("ADMIN", "/admin/login");
  const overrides = new Map((await db.emailTemplate.findMany()).map((t) => [t.key, t]));
  return (
    <>
      <PageHeader
        title="Email templates"
        description="Edit the wording of every email the platform sends. Variables in {{double braces}} are filled in automatically."
      />
      <DataTable>
        <thead>
          <tr>
            <th className={th}>Template</th>
            <th className={th}>Subject</th>
            <th className={th}>Status</th>
          </tr>
        </thead>
        <tbody>
          {TEMPLATE_KEYS.map((key) => {
            const def = DEFAULT_TEMPLATES[key];
            const o = overrides.get(key);
            return (
              <tr key={key} className={tr}>
                <td className={td}>
                  <Link href={`/admin/email-templates/${key}`} className="font-medium hover:underline">
                    {def.label}
                  </Link>
                  <p className="text-muted-foreground text-xs">{def.description}</p>
                </td>
                <td className={`${td} text-muted-foreground`}>{o?.subject ?? def.subject}</td>
                <td className={td}>
                  {o ? (
                    <>
                      <StatusPill tone="info" label="Customised" />
                      <p className="text-muted-foreground mt-0.5 text-xs">{formatDateTime(o.updatedAt)}</p>
                    </>
                  ) : (
                    <StatusPill tone="muted" label="Default" />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </DataTable>
    </>
  );
}
