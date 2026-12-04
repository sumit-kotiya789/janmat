import Link from "next/link";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { listQuerySchema } from "@/lib/validators";
import { effectiveStatus, STATUS_LABEL, STATUS_TONE } from "@/lib/elections/status";
import { DataTable, EmptyRow, th, td, tr } from "@/components/admin/page-header";
import { FilterSelect, Pagination, SearchBox, SortableHead } from "@/components/admin/table-kit";
import { StatusPill } from "@/components/admin/status-pill";
import { cn, formatDateTime } from "@/lib/utils";

const PAGE_SIZE = 20;
const TABS = [
  { key: "pending", label: "Pending", where: { status: "PENDING_REVIEW" } },
  { key: "changes", label: "Changes requested", where: { status: "CHANGES_REQUESTED" } },
  { key: "all", label: "All", where: { status: { not: "DRAFT" } } },
] as const satisfies { key: string; label: string; where: Prisma.ElectionWhereInput }[];

/** Review queue shared by /staff/queue and /admin/queue. Drafts never appear: they're private to the organiser. */
export async function ReviewQueue({
  basePath,
  searchParams,
}: {
  basePath: string;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const q = listQuerySchema.parse(searchParams);
  const tab = TABS.find((t) => t.key === q.status) ?? TABS[0];
  const filters: Prisma.ElectionWhereInput = {
    ...(q.q
      ? {
          OR: [
            { title: { contains: q.q, mode: "insensitive" } },
            { slug: { contains: q.q, mode: "insensitive" } },
            { creator: { name: { contains: q.q, mode: "insensitive" } } },
            { constituency: { search: { contains: q.q.toLowerCase() } } },
          ],
        }
      : {}),
    ...(q.state ? { constituency: { state: { slug: q.state } } } : {}),
  };
  const where: Prisma.ElectionWhereInput = { AND: [tab.where, filters] };

  // Pending work is first-come, first-served unless the reviewer picks another order.
  const sortable = { submittedAt: "submittedAt", title: "title", startAt: "startAt" } as const;
  const orderBy: Prisma.ElectionOrderByWithRelationInput = q.sort
    ? { [sortable[q.sort as keyof typeof sortable] ?? "submittedAt"]: q.dir }
    : { submittedAt: tab.key === "pending" ? "asc" : "desc" };

  const [rows, total, counts, states] = await Promise.all([
    db.election.findMany({
      where,
      orderBy,
      skip: (q.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        title: true,
        slug: true,
        constituency: { select: { name: true, number: true, state: { select: { name: true } } } },
        status: true,
        startAt: true,
        endAt: true,
        timezone: true,
        submittedAt: true,
        creator: { select: { name: true } },
        reviewedBy: { select: { name: true } },
        _count: { select: { candidates: true, revisions: true } },
      },
    }),
    db.election.count({ where }),
    Promise.all(TABS.map((t) => db.election.count({ where: { AND: [t.where, filters] } }))),
    db.state.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true } }),
  ]);

  const tabHref = (key: string) => {
    const p = new URLSearchParams();
    if (q.q) p.set("q", q.q);
    if (q.state) p.set("state", q.state);
    if (key !== "pending") p.set("status", key);
    const s = p.toString();
    return s ? `${basePath}?${s}` : basePath;
  };

  return (
    <>
      <nav aria-label="Queue" className="border-border mb-4 flex gap-1 overflow-x-auto border-b">
        {TABS.map((t, i) => {
          const active = t.key === tab.key;
          return (
            <Link
              key={t.key}
              href={tabHref(t.key)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                active
                  ? "border-primary text-foreground"
                  : "text-muted-foreground hover:text-foreground border-transparent",
              )}
            >
              {t.label}
              <span
                className={cn(
                  "rounded-full px-1.5 py-px text-xs tabular-nums",
                  active ? "bg-primary text-primary-foreground" : "bg-muted",
                )}
              >
                {counts[i]}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchBox placeholder="Search title, seat, link or organiser" />
        <FilterSelect name="state" label="State" options={states.map((s) => ({ value: s.slug, label: s.name }))} />
      </div>

      <DataTable>
        <thead>
          <tr>
            <SortableHead field="title">Campaign</SortableHead>
            <th className={th}>Organiser</th>
            <th className={th}>Candidates</th>
            <SortableHead field="submittedAt">Submitted</SortableHead>
            <SortableHead field="startAt">Voting opens</SortableHead>
            <th className={th}>Status</th>
            <th className={th}>
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <EmptyRow colSpan={7}>
              {tab.key === "pending" && !q.q ? "Inbox zero. Nothing is waiting for review." : "No campaigns match."}
            </EmptyRow>
          ) : null}
          {rows.map((e) => {
            const status = effectiveStatus(e);
            return (
              <tr key={e.id} className={tr}>
                <td className={td}>
                  <Link href={`${basePath}/${e.id}`} className="font-medium hover:underline">
                    {e.title}
                  </Link>
                  <p className="text-muted-foreground text-xs">
                    {e.constituency.name} (#{e.constituency.number}), {e.constituency.state.name} · /{e.slug}
                    {e._count.revisions > 1 ? ` · revision ${e._count.revisions}` : ""}
                  </p>
                </td>
                <td className={td}>{e.creator.name}</td>
                <td className={cn(td, "tabular-nums")}>{e._count.candidates}</td>
                <td className={cn(td, "text-muted-foreground whitespace-nowrap")}>
                  {e.submittedAt ? formatDateTime(e.submittedAt) : "—"}
                </td>
                <td className={cn(td, "text-muted-foreground whitespace-nowrap")}>
                  {formatDateTime(e.startAt, e.timezone)}
                </td>
                <td className={td}>
                  <StatusPill tone={STATUS_TONE[status]} label={STATUS_LABEL[status]} />
                  {e.reviewedBy && status !== "PENDING_REVIEW" ? (
                    <p className="text-muted-foreground mt-0.5 text-xs">by {e.reviewedBy.name}</p>
                  ) : null}
                </td>
                <td className={cn(td, "text-right")}>
                  <Link
                    href={`${basePath}/${e.id}`}
                    className={cn(
                      "inline-flex h-8 items-center rounded-md px-3 text-xs font-semibold",
                      status === "PENDING_REVIEW"
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "border-border hover:bg-muted border",
                    )}
                  >
                    {status === "PENDING_REVIEW" ? "Review" : "Open"}
                  </Link>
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
