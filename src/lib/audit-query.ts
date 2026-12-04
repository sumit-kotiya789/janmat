import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";

/** Filters shared by the audit log page and its CSV export. */
export const auditQuerySchema = z.object({
  q: z.string().trim().max(100).catch(""),
  entity: z.enum(["", "User", "Election", "EmailTemplate", "SiteSetting"]).catch(""),
  role: z.enum(["", "ADMIN", "STAFF", "CREATOR", "SYSTEM"]).catch(""),
  from: z.iso.date().or(z.literal("")).catch(""),
  to: z.iso.date().or(z.literal("")).catch(""),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});
export type AuditQuery = z.infer<typeof auditQuerySchema>;

export function auditWhere(q: AuditQuery): Prisma.AuditLogWhereInput {
  return {
    ...(q.entity ? { entityType: q.entity } : {}),
    ...(q.role ? { actorRole: q.role } : {}),
    ...(q.from || q.to
      ? {
          createdAt: {
            ...(q.from ? { gte: new Date(`${q.from}T00:00:00Z`) } : {}),
            ...(q.to ? { lt: new Date(new Date(`${q.to}T00:00:00Z`).getTime() + 86_400_000) } : {}),
          },
        }
      : {}),
    ...(q.q
      ? {
          OR: [
            { action: { contains: q.q, mode: "insensitive" } },
            { entityId: q.q },
            { actor: { name: { contains: q.q, mode: "insensitive" } } },
            { actor: { email: { contains: q.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
}

/** RFC 4180 cell, with spreadsheet formula injection neutralised (=, +, -, @, tab, CR prefixes). */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : typeof v === "string" ? v : JSON.stringify(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
