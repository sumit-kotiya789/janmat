import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/guard";
import { DEFAULT_TEMPLATES, TEMPLATE_KEYS, type TemplateKey } from "@/emails/templates";
import { PageHeader } from "@/components/admin/page-header";
import { TemplateEditor } from "@/components/admin/template-editor";

export const metadata: Metadata = { title: "Edit email template" };

export default async function EditTemplatePage({ params }: { params: Promise<{ key: string }> }) {
  await requirePageRole("ADMIN", "/admin/login");
  const { key } = await params;
  if (!(TEMPLATE_KEYS as string[]).includes(key)) notFound();
  const def = DEFAULT_TEMPLATES[key as TemplateKey];
  const override = await db.emailTemplate.findUnique({ where: { key } });
  return (
    <>
      <Link
        href="/admin/email-templates"
        className="text-muted-foreground hover:text-foreground mb-4 inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> All templates
      </Link>
      <PageHeader title={def.label} description={def.description} />
      <TemplateEditor
        templateKey={key}
        initial={{ subject: override?.subject ?? def.subject, bodyHtml: override?.bodyHtml ?? def.bodyHtml }}
        customised={!!override}
        variables={Object.keys(def.sample)}
      />
    </>
  );
}
