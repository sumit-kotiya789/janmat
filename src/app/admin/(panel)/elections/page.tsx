import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { requirePageRole } from "@/lib/auth/guard";
import { listQuerySchema } from "@/lib/validators";
import { effectiveStatus, STATUS_LABEL, STATUS_TONE } from "@/lib/elections/status";
import type { ElectionStatus } from "@/lib/rbac";
import { PageHeader, DataTable, EmptyRow, th, td, tr } from "@/components/admin/page-header";
import { FilterSelect, Pagination, SearchBox, SortableHead } from "@/components/admin/table-kit";
import { StatusPill } from "@/components/admin/status-pill";
import { formatDateTime, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Elections" };
const PAGE_SIZE = 25;

/** Time-aware status filter (stored status may lag the scheduler). */
function statusWhere(s: string, now: Date): Prisma.ElectionWhereInput {
  const scheduled = { status: { in: ["APPROVED", "LIVE"] as ElectionStatus[] } };
  switch (s) {
    case "LIVE":
      return { ...scheduled, startAt: { lte: now }, endAt: { gt: now } };
    case "APPROVED":
      return { ...scheduled, startAt: { gt: now } };
    case "CLOSED":
      return { OR: [{ status: "CLOSED" }, { ...scheduled, endAt: { lte: now } }] };
    case "":
      return {};
    default:
      return { status: s as ElectionStatus };
  }
}

export default async function AdminElectionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePageRole("ADMIN", "/admin/login");
  const q = listQuerySchema.parse(await searchParams);
  const now = new Date();
  const validStatus = q.status in STATUS_LABEL ? q.status : "";
  const where: Prisma.ElectionWhereInput = {
    AND: [
      statusWhere(validStatus, now),
      q.state ? { constituency: { state: { slug: q.state } } } : {},
      q.q
        ? {
            OR: [
              { title: { contains: q.q, mode: "insensitive" } },
              { slug: { contains: q.q, mode: "insensitive" } },
              { creator: { name: { contains: q.q, mode: "insensitive" } } },
              { creator: { email: { contains: q.q, mode: "insensitive" } } },
              { constituency: { search: { contains: q.q.toLowerCase() } } },
            ],
          }
        : {},
    ],
  };
  const sortable = { title: "title", startAt: "startAt", endAt: "endAt", createdAt: "createdAt" } as const;
  const sortKey = sortable[q.sort as keyof typeof sortable];
  const orderBy: Prisma.ElectionOrderByWithRelationInput =
    q.sort === "votes" ? { votes: { _count: q.dir } } : { [sortKey ?? "createdAt"]: q.dir };

  const [rows, total, states] = await Promise.all([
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
        maxVotesPerIp: true,
        createdAt: true,
        creator: { select: { name: true } },
        _count: { select: { votes: true, candidates: true } },
      },
    }),
    db.election.count({ where }),
    db.state.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true } }),
  ]);

  return (
    <>
      <PageHeader title="Elections" description="Every campaign on the platform, including drafts." />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchBox placeholder="Search title, link or organiser" />
        <FilterSelect
          name="status"
          label="Status"
          options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))}
        />
        <FilterSelect name="state" label="State" options={states.map((s) => ({ value: s.slug, label: s.name }))} />
      </div>
      <DataTable>
        <thead>
          <tr>
            <SortableHead field="title">Election</SortableHead>
            <th className={th}>Organiser</th>
            <th className={th}>Status</th>
            <SortableHead field="votes">Votes</SortableHead>
            <SortableHead field="startAt">Opens</SortableHead>
            <SortableHead field="endAt">Closes</SortableHead>
            <SortableHead field="createdAt">Created</SortableHead>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? <EmptyRow colSpan={7}>No elections match these filters.</EmptyRow> : null}
          {rows.map((e) => {
            const status = effectiveStatus(e, now);
            return (
              <tr key={e.id} className={tr}>
                <td className={td}>
                  <Link href={`/admin/elections/${e.id}`} className="font-medium hover:underline">
                    {e.title}
                  </Link>
                  <p className="text-muted-foreground text-xs">
                    {e.constituency.name}, {e.constituency.state.name} · {e._count.candidates} candidates
                    {e.maxVotesPerIp > 1 ? ` · ${e.maxVotesPerIp}/network` : ""}
                  </p>
                </td>
                <td className={td}>{e.creator.name}</td>
                <td className={td}>
                  <StatusPill tone={STATUS_TONE[status]} label={STATUS_LABEL[status]} />
                </td>
                <td className={`${td} tabular-nums`}>{formatNumber(e._count.votes)}</td>
                <td className={`${td} text-muted-foreground whitespace-nowrap`}>
                  {formatDateTime(e.startAt, e.timezone)}
                </td>
                <td className={`${td} text-muted-foreground whitespace-nowrap`}>
                  {formatDateTime(e.endAt, e.timezone)}
                </td>
                <td className={`${td} text-muted-foreground whitespace-nowrap`}>{formatDateTime(e.createdAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </DataTable>
      <Pagination page={q.page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
