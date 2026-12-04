import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/guard";
import { auditQuerySchema, auditWhere } from "@/lib/audit-query";
import { PageHeader, DataTable, EmptyRow, th, td, tr } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/table-kit";
import { AuditFilters } from "@/components/admin/audit-filters";
import { StatusPill } from "@/components/admin/status-pill";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Audit log" };
const PAGE_SIZE = 50;
const ROLE_TONE = { ADMIN: "danger", STAFF: "info", CREATOR: "ok", SYSTEM: "muted" } as const;

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePageRole("ADMIN", "/admin/login");
  const q = auditQuerySchema.parse(await searchParams);
  const where = auditWhere(q);
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (q.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { actor: { select: { name: true, email: true } } },
    }),
    db.auditLog.count({ where }),
  ]);

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every privileged action: who, what, when, with before/after values. Append-only."
      />
      <AuditFilters />
      <DataTable>
        <thead>
          <tr>
            <th className={th}>When</th>
            <th className={th}>Actor</th>
            <th className={th}>Action</th>
            <th className={th}>Entity</th>
            <th className={th}>Details</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? <EmptyRow colSpan={5}>No entries match these filters.</EmptyRow> : null}
          {rows.map((a) => {
            const role = (a.actorRole ?? "SYSTEM") as keyof typeof ROLE_TONE;
            return (
              <tr key={a.id} className={`${tr} align-top`}>
                <td className={`${td} text-muted-foreground whitespace-nowrap`}>{formatDateTime(a.createdAt)}</td>
                <td className={td}>
                  <div className="flex items-center gap-2">
                    <StatusPill tone={ROLE_TONE[role] ?? "muted"} label={role.toLowerCase()} />
                    <span className="font-medium">{a.actor?.name ?? (role === "SYSTEM" ? "System" : "—")}</span>
                  </div>
                  {a.actor?.email ? <p className="text-muted-foreground mt-0.5 text-xs">{a.actor.email}</p> : null}
                </td>
                <td className={td}>
                  <code className="bg-muted rounded px-1.5 py-0.5 text-xs">{a.action}</code>
                </td>
                <td className={`${td} text-xs`}>
                  {a.entityType}
                  {a.entityId ? <p className="text-muted-foreground font-mono">{a.entityId}</p> : null}
                </td>
                <td className={`${td} max-w-md`}>
                  {a.metadata && JSON.stringify(a.metadata) !== "{}" ? (
                    <details>
                      <summary className="text-primary cursor-pointer text-xs">View</summary>
                      <pre className="bg-muted mt-1 max-h-64 overflow-auto rounded-md p-2 text-[11px] leading-snug whitespace-pre-wrap">
                        {JSON.stringify(a.metadata, null, 2)}
                      </pre>
                    </details>
                  ) : (
                    <span className="text-muted-foreground text-xs">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </DataTable>
      <Pagination page={q.page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
