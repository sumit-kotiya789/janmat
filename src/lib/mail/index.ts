import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer, { type Transporter } from "nodemailer";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { emailLayout } from "@/emails/layout";
import { DEFAULT_TEMPLATES, type TemplateKey } from "@/emails/templates";
import { htmlToText, interpolate } from "@/lib/mail/render";

export type MailMessage = { to: string; subject: string; html: string; text: string; tag: string };

// ─── Transport ─────────────────────────────────────────────────────────
let transporter: Transporter | null | undefined;

function getTransport(): Transporter | null {
  if (transporter !== undefined) return transporter;
  const e = env();
  transporter = e.SMTP_HOST
    ? nodemailer.createTransport({
        host: e.SMTP_HOST,
        port: e.SMTP_PORT,
        secure: e.SMTP_SECURE,
        auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASS } : undefined,
      })
    : null;
  return transporter;
}

/** Dev mode (no SMTP_HOST): print to the console and drop a JSON copy into DEV_MAIL_DIR. */
async function devDeliver(msg: MailMessage) {
  const dir = path.resolve(env().DEV_MAIL_DIR);
  await mkdir(dir, { recursive: true });
  const file = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${msg.to.replace(/[^a-z0-9]/gi, "_")}.json`;
  // Write then rename so tools reading the outbox (tests, scripts) never see a half-written file.
  await writeFile(
    path.join(dir, `${file}.tmp`),
    JSON.stringify({ ...msg, createdAt: new Date().toISOString() }, null, 2),
  );
  await rename(path.join(dir, `${file}.tmp`), path.join(dir, file));
  const links = msg.text.match(/https?:\/\/\S+?(?=\)|\s|$)/g) ?? [];
  console.info(
    `[mail:dev] → ${msg.to} | ${msg.subject}${links.length ? `\n           ${links.join("\n           ")}` : ""}`,
  );
}

async function deliver(msg: MailMessage) {
  const t = getTransport();
  if (!t) return devDeliver(msg);
  await t.sendMail({ from: env().MAIL_FROM, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text });
}

// ─── Queue with retry ──────────────────────────────────────────────────
// ponytail: in-process queue; mail queued at shutdown is lost. Swap for a DB/Redis-backed job queue if that matters.
type Job = { msg: MailMessage; attempts: number };
const MAX_ATTEMPTS = 4;

class MailQueue {
  private jobs: Job[] = [];
  private running = false;

  enqueue(msg: MailMessage) {
    this.jobs.push({ msg, attempts: 0 });
    void this.drain();
  }

  private async drain() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.jobs.length) {
        const job = this.jobs.shift()!;
        try {
          await deliver(job.msg);
        } catch (err) {
          job.attempts += 1;
          if (job.attempts < MAX_ATTEMPTS) {
            const delay = 1000 * 2 ** job.attempts;
            console.warn(
              `[mail] ${job.msg.tag} → ${job.msg.to} failed (attempt ${job.attempts}), retrying in ${delay}ms`,
            );
            setTimeout(() => {
              this.jobs.push(job);
              void this.drain();
            }, delay).unref?.();
          } else {
            console.error(`[mail] giving up on ${job.msg.tag} → ${job.msg.to} after ${job.attempts} attempts`, err);
          }
        }
      }
    } finally {
      this.running = false;
    }
  }
}

const g = globalThis as unknown as { __mailQueue?: MailQueue };
const queue = (g.__mailQueue ??= new MailQueue());

// ─── Templates ─────────────────────────────────────────────────────────
export async function loadTemplate(key: TemplateKey) {
  const override = await db.emailTemplate.findUnique({ where: { key } });
  const def = DEFAULT_TEMPLATES[key];
  return { subject: override?.subject ?? def.subject, bodyHtml: override?.bodyHtml ?? def.bodyHtml };
}

export async function renderEmail(
  tpl: { subject: string; bodyHtml: string },
  vars: Record<string, string | number>,
): Promise<Omit<MailMessage, "to" | "tag">> {
  const { siteName } = await getSettings();
  const appUrl = env().APP_URL;
  const all = { siteName, appUrl, ...vars };
  const subject = interpolate(tpl.subject, all, false)
    .replace(/[\r\n]+/g, " ")
    .slice(0, 250);
  const body = interpolate(tpl.bodyHtml, all);
  return { subject, html: emailLayout(body, { preheader: subject, appUrl, siteName }), text: htmlToText(body) };
}

/** Render a (possibly admin-edited) template and queue it. Returns immediately. */
export async function sendTemplate(key: TemplateKey, to: string, vars: Record<string, string | number>) {
  const rendered = await renderEmail(await loadTemplate(key), vars);
  queue.enqueue({ ...rendered, to, tag: key });
}

/** Queue an arbitrary (e.g. draft) template, used for admin test sends. */
export async function sendTemplateRaw(
  tpl: { subject: string; bodyHtml: string },
  to: string,
  vars: Record<string, string | number>,
  tag: string,
) {
  queue.enqueue({ ...(await renderEmail(tpl, vars)), to, tag });
}

/** Sends one message per recipient so staff addresses are never exposed to each other. */
export async function notifyStaff(key: TemplateKey, vars: Record<string, string | number>) {
  const settings = await getSettings();
  if (!settings.notifyStaffOnSubmission) return;
  const staff = await db.user.findMany({
    where: { role: { in: ["STAFF", "ADMIN"] }, isActive: true, emailVerifiedAt: { not: null } },
    select: { email: true },
  });
  const recipients = new Set([...staff.map((s) => s.email), ...settings.staffNotificationEmails]);
  for (const to of recipients) await sendTemplate(key, to, vars);
}

export const appUrl = (p = "/") => new URL(p, env().APP_URL).toString();
