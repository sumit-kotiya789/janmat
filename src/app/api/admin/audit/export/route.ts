import { db } from "@/lib/db";
import { handler } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { auditQuerySchema, auditWhere, csvCell } from "@/lib/audit-query";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/request";

const MAX_ROWS = 50_000;
const BATCH = 1000;

/** CSV of the (filtered) audit log, streamed in batches. Capped at 50k rows per export. */
export const GET = handler(async (req) => {
  const admin = await requireRole("ADMIN");
  const q = auditQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const where = auditWhere(q);
  await audit({
    actor: admin,
    action: "audit.export",
    entityType: "AuditLog",
    metadata: { filters: q },
    ip: clientIp(req.headers),
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode("\uFEFFtime,actor,actor_email,role,action,entity_type,entity_id,metadata\r\n"));
      let cursor: string | undefined;
      let sent = 0;
      try {
        while (sent < MAX_ROWS) {
          const rows = await db.auditLog.findMany({
            where,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: BATCH,
            ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
            include: { actor: { select: { name: true, email: true } } },
          });
          if (!rows.length) break;
          const chunk = rows
            .map((r) =>
              [
                r.createdAt.toISOString(),
                r.actor?.name ?? (r.actorRole === "SYSTEM" ? "System" : ""),
                r.actor?.email ?? "",
                r.actorRole ?? "",
                r.action,
                r.entityType,
                r.entityId ?? "",
                r.metadata ?? "",
              ]
                .map(csvCell)
                .join(","),
            )
            .join("\r\n");
          controller.enqueue(encoder.encode(chunk + "\r\n"));
          sent += rows.length;
          cursor = rows.at(-1)!.id;
          if (rows.length < BATCH) break;
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(stream, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-log-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
