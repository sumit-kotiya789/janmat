import { z } from "zod";
import { db } from "@/lib/db";
import { handler, notFound, ok, readJson } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { emailTemplateSchema } from "@/lib/validators";
import { DEFAULT_TEMPLATES, TEMPLATE_KEYS, type TemplateKey } from "@/emails/templates";
import { renderEmail, sendTemplateRaw } from "@/lib/mail";
import { sanitizeEmailHtml } from "@/lib/mail/template-html";
import { enforceRateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/request";

function keyOf(raw: string): TemplateKey {
  if (!(TEMPLATE_KEYS as string[]).includes(raw)) throw notFound("That template");
  return raw as TemplateKey;
}

/** Save an override. */
export const PUT = handler<{ key: string }>(async (req, { params }) => {
  const admin = await requireRole("ADMIN");
  const key = keyOf((await params).key);
  const input = await readJson(req, emailTemplateSchema);
  const bodyHtml = sanitizeEmailHtml(input.bodyHtml);
  const before = await db.emailTemplate.findUnique({ where: { key } });
  await db.emailTemplate.upsert({
    where: { key },
    create: { key, subject: input.subject, bodyHtml },
    update: { subject: input.subject, bodyHtml },
  });
  await audit({
    actor: admin,
    action: "email_template.update",
    entityType: "EmailTemplate",
    entityId: key,
    metadata: {
      before: before ? { subject: before.subject, bodyHtml: before.bodyHtml } : "default",
      after: { subject: input.subject, bodyHtml },
    },
    ip: clientIp(req.headers),
  });
  return ok({ bodyHtml });
});

/** Reset to the built-in default. */
export const DELETE = handler<{ key: string }>(async (req, { params }) => {
  const admin = await requireRole("ADMIN");
  const key = keyOf((await params).key);
  const before = await db.emailTemplate.findUnique({ where: { key } });
  await db.emailTemplate.deleteMany({ where: { key } });
  await audit({
    actor: admin,
    action: "email_template.reset",
    entityType: "EmailTemplate",
    entityId: key,
    metadata: { before: before ? { subject: before.subject, bodyHtml: before.bodyHtml } : "default", after: "default" },
    ip: clientIp(req.headers),
  });
  return ok({ subject: DEFAULT_TEMPLATES[key].subject, bodyHtml: DEFAULT_TEMPLATES[key].bodyHtml });
});

const actionSchema = emailTemplateSchema.extend({ action: z.enum(["preview", "test"]) });

/** Render a draft with sample data (preview) or email it to the signed-in admin (test). */
export const POST = handler<{ key: string }>(async (req, { params }) => {
  const admin = await requireRole("ADMIN");
  const key = keyOf((await params).key);
  const { action, subject, bodyHtml } = await readJson(req, actionSchema);
  const draft = { subject, bodyHtml: sanitizeEmailHtml(bodyHtml) };
  const sample = DEFAULT_TEMPLATES[key].sample;
  if (action === "preview") {
    const rendered = await renderEmail(draft, sample);
    return ok({ subject: rendered.subject, html: rendered.html });
  }
  await enforceRateLimit(`tpl-test:${admin.id}`, 10, 10 * 60_000, "Too many test emails. Try again shortly.");
  await sendTemplateRaw(draft, admin.email, sample, `test:${key}`);
  return ok({ to: admin.email });
});
