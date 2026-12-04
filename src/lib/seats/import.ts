import { readFileSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@/generated/prisma/client";
import { normalizeSearch } from "@/lib/seats/search";

export type SeatRow = {
  no: number;
  slug: string;
  name: string;
  local: string | null;
  district: string;
  districtLocal: string | null;
};
export type StateRow = { code: string; slug: string; name: string; nameHi: string; seats: SeatRow[] };

export function loadSeatData(file = path.join(process.cwd(), "prisma/data/seats.json")): StateRow[] {
  return JSON.parse(readFileSync(file, "utf8")) as StateRow[];
}

/**
 * Upserts states and seats from prisma/data/seats.json, keyed by ECI code and seat number, so
 * re-running only touches what changed and never breaks elections that point at a seat.
 * ponytail: a delimitation renumbers seats; that needs a manual migration of existing elections.
 */
export async function importSeats(db: PrismaClient, data = loadSeatData()) {
  let created = 0;
  let updated = 0;
  for (const st of data) {
    const state = await db.state.upsert({
      where: { code: st.code },
      create: { code: st.code, slug: st.slug, name: st.name, nameHi: st.nameHi },
      update: { slug: st.slug, name: st.name, nameHi: st.nameHi },
    });
    const existing = new Map(
      (await db.constituency.findMany({ where: { stateId: state.id } })).map((c) => [c.number, c]),
    );
    const rows = st.seats.map((s) => ({
      stateId: state.id,
      number: s.no,
      slug: s.slug,
      name: s.name,
      nameLocal: s.local,
      district: s.district,
      districtLocal: s.districtLocal,
      search: normalizeSearch(
        [s.name, s.local, s.district, s.districtLocal, st.name, st.nameHi].filter(Boolean).join(" "),
      ),
    }));
    const fresh = rows.filter((r) => !existing.has(r.number));
    if (fresh.length) created += (await db.constituency.createMany({ data: fresh })).count;
    for (const r of rows) {
      const old = existing.get(r.number);
      if (!old) continue;
      const changed = (["slug", "name", "nameLocal", "district", "districtLocal", "search"] as const).some(
        (k) => old[k] !== r[k],
      );
      if (changed) {
        await db.constituency.update({ where: { id: old.id }, data: r });
        updated++;
      }
    }
  }
  return { states: data.length, created, updated };
}
