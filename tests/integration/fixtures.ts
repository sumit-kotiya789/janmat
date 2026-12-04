// Throwaway state + seats for integration tests, so test elections never take a real seat's
// one-active-election slot. Call cleanup() in afterAll after deleting the test elections.
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";

export async function testState() {
  const id = randomUUID().slice(0, 8);
  const state = await db.state.create({
    data: { code: `T${id}`, slug: `t${id}`, name: `Test State ${id}`, nameHi: "परीक्षण" },
  });
  let n = 0;
  return {
    state,
    /** A fresh seat in the test state. */
    seat: () =>
      db.constituency.create({
        data: {
          stateId: state.id,
          number: ++n,
          slug: `seat-${n}`,
          name: `Test Seat ${n}`,
          district: "Test",
          search: `test seat ${n}`,
        },
      }),
    cleanup: async () => {
      await db.election.deleteMany({ where: { constituency: { stateId: state.id } } });
      await db.constituency.deleteMany({ where: { stateId: state.id } });
      await db.state.delete({ where: { id: state.id } });
    },
  };
}
