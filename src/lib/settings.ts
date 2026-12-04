import { z } from "zod";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

/** Admin-editable site settings. Each key is stored as its own SiteSetting row. */
export const settingsSchema = z.object({
  siteName: z.string().trim().min(2).max(40).catch("Janmat"),
  registrationsOpen: z.boolean().catch(true),
  // Mobile carriers in India put many phones behind one IPv4 address (CGNAT), so 1 would block real voters.
  defaultMaxVotesPerIp: z.number().int().min(1).max(10000).catch(5),
  minSecondsOnPage: z.number().int().min(0).max(120).catch(3),
  notifyStaffOnSubmission: z.boolean().catch(true),
  staffNotificationEmails: z.array(z.email()).max(20).catch([]),
  announcement: z.string().trim().max(200).catch(""),
});
export type SiteSettings = z.infer<typeof settingsSchema>;

export const settingsUpdateSchema = z
  .object({
    siteName: z.string().trim().min(2).max(40),
    registrationsOpen: z.boolean(),
    defaultMaxVotesPerIp: z.coerce.number().int().min(1).max(10000),
    minSecondsOnPage: z.coerce.number().int().min(0).max(120),
    notifyStaffOnSubmission: z.boolean(),
    staffNotificationEmails: z.array(z.email("Enter valid email addresses")).max(20),
    announcement: z.string().trim().max(200),
  })
  .partial();

export async function getSettings(): Promise<SiteSettings> {
  const rows = await db.siteSetting.findMany();
  return settingsSchema.parse(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}

export async function updateSettings(patch: z.infer<typeof settingsUpdateSchema>) {
  const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
  await db.$transaction(
    entries.map(([key, value]) =>
      db.siteSetting.upsert({
        where: { key },
        create: { key, value: value as Prisma.InputJsonValue },
        update: { value: value as Prisma.InputJsonValue },
      }),
    ),
  );
}
