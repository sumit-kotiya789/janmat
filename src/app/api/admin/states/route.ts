import { handler, ok, readJson } from "@/lib/http";
import { requireRole } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/request";
import { freezeSchema } from "@/lib/validators";

/** Sets (or clears, with both dates null) the election-law freeze window for one or more states. */
export const PATCH = handler(async (req) => {
  const admin = await requireRole("ADMIN");
  const input = await readJson(req, freezeSchema);
  const before = await db.state.findMany({
    where: { id: { in: input.stateIds } },
    select: { id: true, name: true, frozenFrom: true, frozenUntil: true },
  });
  const data = { frozenFrom: input.frozenFrom, frozenUntil: input.frozenUntil };
  await db.$transaction(async (tx) => {
    await tx.state.updateMany({ where: { id: { in: before.map((s) => s.id) } }, data });
    await audit(
      {
        actor: admin,
        action: input.frozenFrom ? "state.freeze" : "state.unfreeze",
        entityType: "State",
        metadata: { states: before.map((s) => s.name), before, after: data },
        ip: clientIp(req.headers),
      },
      tx,
    );
  });
  return ok({ updated: before.length });
});
