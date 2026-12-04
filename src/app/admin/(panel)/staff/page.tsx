import type { Metadata } from "next";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { listQuerySchema } from "@/lib/validators";
import { PageHeader, DataTable, EmptyRow, th, td, tr } from "@/components/admin/page-header";
import { FilterSelect, Pagination, SearchBox, SortableHead } from "@/components/admin/table-kit";
import { InviteStaffDialog, StaffRowActions } from "@/components/admin/staff-client";
import { StatusPill } from "@/components/admin/status-pill";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Staff" };
const PAGE_SIZE = 20;

export default async function StaffPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = listQuerySchema.parse(await searchParams);
  const where: Prisma.UserWhereInput = {
    role: { in: ["STAFF", "ADMIN"] },
    ...(q.q
      ? { OR: [{ name: { contains: q.q, mode: "insensitive" } }, { email: { contains: q.q, mode: "insensitive" } }] }
      : {}),
    ...(q.status === "active" ? { isActive: true } : q.status === "disabled" ? { isActive: false } : {}),
  };
  const sortable = { name: "name", createdAt: "createdAt", lastLoginAt: "lastLoginAt" } as const;
  const sort = sortable[q.sort as keyof typeof sortable] ?? "createdAt";
  const [rows, total] = await db.$transaction([
    db.user.findMany({
      where,
      orderBy: { [sort]: q.dir },
      skip: (q.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        passwordHash: true,
        lastLoginAt: true,
        createdAt: true,
        _count: { select: { reviewActions: true } },
      },
    }),
    db.user.count({ where }),
  ]);

  return (
    <>
      <PageHeader
        title="Staff"
        description="Reviewers approve or reject campaigns. Admins can do everything."
        actions={<InviteStaffDialog />}
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchBox placeholder="Search name or email" />
        <FilterSelect
          name="status"
          label="Status"
          options={[
            { value: "active", label: "Active" },
            { value: "disabled", label: "Disabled" },
          ]}
        />
      </div>
      <DataTable>
        <thead>
          <tr>
            <SortableHead field="name">Name</SortableHead>
            <th className={th}>Role</th>
            <th className={th}>Status</th>
            <th className={th}>Reviews</th>
            <SortableHead field="lastLoginAt">Last sign-in</SortableHead>
            <SortableHead field="createdAt">Added</SortableHead>
            <th className={th}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? <EmptyRow colSpan={7}>No staff match these filters.</EmptyRow> : null}
          {rows.map((u) => (
            <tr key={u.id} className={tr}>
              <td className={td}>
                <p className="font-medium">{u.name}</p>
                <p className="text-muted-foreground text-xs">{u.email}</p>
              </td>
              <td className={td}>{u.role === "ADMIN" ? "Admin" : "Staff"}</td>
              <td className={td}>
                <StatusPill
                  tone={!u.isActive ? "danger" : !u.passwordHash ? "warn" : "ok"}
                  label={!u.isActive ? "Disabled" : !u.passwordHash ? "Invite pending" : "Active"}
                />
              </td>
              <td className={`${td} tabular-nums`}>{u._count.reviewActions}</td>
              <td className={`${td} text-muted-foreground`}>
                {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Never"}
              </td>
              <td className={`${td} text-muted-foreground`}>{formatDateTime(u.createdAt)}</td>
              <td className={`${td} text-right`}>
                {u.role === "STAFF" ? (
                  <StaffRowActions id={u.id} isActive={u.isActive} pending={!u.passwordHash} />
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      <Pagination page={q.page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
