import type { Metadata } from "next";
import { requirePageRole } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { listStates } from "@/lib/seats/queries";
import { PageHeader } from "@/components/admin/page-header";
import { StatesFreeze } from "@/components/admin/states-freeze";

export const metadata: Metadata = { title: "States & freeze" };

export default async function StatesPage() {
  await requirePageRole("ADMIN", "/admin/login");
  const now = new Date();
  const [states, windows] = await Promise.all([
    listStates(now),
    db.state.findMany({ select: { id: true, frozenFrom: true, frozenUntil: true } }),
  ]);
  const byId = new Map(windows.map((w) => [w.id, w]));
  return (
    <>
      <PageHeader
        title="States & freeze"
        description="Seats come from the Election Commission's list (npm run seats:import). Freeze a state around polling: no voting and no results there until the window ends. Changes are audit-logged."
      />
      <StatesFreeze
        now={now.getTime()}
        states={states.map((s) => ({
          id: s.id,
          slug: s.slug,
          name: s.name,
          seats: s.seats,
          activePolls: s.activePolls,
          frozenFrom: byId.get(s.id)?.frozenFrom?.toISOString() ?? null,
          frozenUntil: byId.get(s.id)?.frozenUntil?.toISOString() ?? null,
        }))}
      />
    </>
  );
}
