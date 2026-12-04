import { db } from "@/lib/db";
import { saltedHash } from "@/lib/crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { AuthUser } from "@/lib/rbac";

type Tx = Pick<typeof db, "auditLog">;

export type AuditEntry = {
  actor?: Pick<AuthUser, "id" | "role"> | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  /** convention: { before, after, ...context } for changes */
  metadata?: Record<string, unknown>;
  ip?: string;
};

/** Append-only record of privileged actions. Pass a transaction client to make it atomic with the change. */
export async function audit(entry: AuditEntry, tx: Tx = db) {
  await tx.auditLog.create({
    data: {
      actorId: entry.actor?.id ?? null,
      actorRole: entry.actor?.role ?? "SYSTEM",
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      metadata: (entry.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      ipHash: entry.ip ? saltedHash("audit-ip", entry.ip) : null,
    },
  });
}
