import type { Metadata } from "next";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { requirePageRole } from "@/lib/auth/guard";
import { listQuerySchema } from "@/lib/validators";
import { PageHeader, DataTable, EmptyRow, th, td, tr } from "@/components/admin/page-header";
import { FilterSelect, Pagination, SearchBox, SortableHead } from "@/components/admin/table-kit";
import { StatusPill } from "@/components/admin/status-pill";
import { UserRowActions } from "@/components/admin/admin-actions";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Users" };
const PAGE_SIZE = 25;

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePageRole("ADMIN", "/admin/login");
  const q = listQuerySchema.parse(await searchParams);
  const where: Prisma.UserWhereInput = {
    role: "CREATOR",
    ...(q.q
      ? { OR: [{ name: { contains: q.q, mode: "insensitive" } }, { email: { contains: q.q, mode: "insensitive" } }] }
      : {}),
    ...(q.status === "banned"
      ? { isActive: false }
      : q.status === "unverified"
        ? { emailVerifiedAt: null, isActive: true }
        : q.status === "verified"
          ? { emailVerifiedAt: { not: null }, isActive: true }
          : {}),
  };
  const sortable = { name: "name", createdAt: "createdAt", lastLoginAt: "lastLoginAt" } as const;
  const sort = sortable[q.sort as keyof typeof sortable] ?? "createdAt";
  const [rows, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: { [sort]: q.dir },
      skip: (q.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
        createdAt: true,
        lockedUntil: true,
        _count: { select: { elections: true } },
      },
    }),
    db.user.count({ where }),
  ]);
  const now = new Date();

  return (
    <>
      <PageHeader title="Users" description="People who register to run elections. Voters don't have accounts." />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchBox placeholder="Search name or email" />
        <FilterSelect
          name="status"
          label="Status"
          options={[
            { value: "verified", label: "Verified" },
            { value: "unverified", label: "Unverified" },
            { value: "banned", label: "Banned" },
          ]}
        />
      </div>
      <DataTable>
        <thead>
          <tr>
            <SortableHead field="name">Name</SortableHead>
            <th className={th}>Status</th>
            <th className={th}>Campaigns</th>
            <SortableHead field="lastLoginAt">Last sign-in</SortableHead>
            <SortableHead field="createdAt">Joined</SortableHead>
            <th className={th}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? <EmptyRow colSpan={6}>No users match these filters.</EmptyRow> : null}
          {rows.map((u) => (
            <tr key={u.id} className={tr}>
              <td className={td}>
                <p className="font-medium">{u.name}</p>
                <p className="text-muted-foreground text-xs">{u.email}</p>
              </td>
              <td className={td}>
                <div className="flex flex-wrap gap-1">
                  {!u.isActive ? (
                    <StatusPill tone="danger" label="Banned" />
                  ) : u.emailVerifiedAt ? (
                    <StatusPill tone="ok" label="Verified" />
                  ) : (
                    <StatusPill tone="warn" label="Unverified" />
                  )}
                  {u.lockedUntil && u.lockedUntil > now ? <StatusPill tone="muted" label="Locked out" /> : null}
                </div>
              </td>
              <td className={`${td} tabular-nums`}>{u._count.elections}</td>
              <td className={`${td} text-muted-foreground whitespace-nowrap`}>
                {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Never"}
              </td>
              <td className={`${td} text-muted-foreground whitespace-nowrap`}>{formatDateTime(u.createdAt)}</td>
              <td className={`${td} text-right`}>
                <UserRowActions id={u.id} name={u.name} isActive={u.isActive} verified={!!u.emailVerifiedAt} />
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      <Pagination page={q.page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
