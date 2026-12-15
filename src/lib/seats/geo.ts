import { cache } from "react";
import { db } from "@/lib/db";
import { seatActivity } from "@/lib/seats/queries";
import type { GlobeProps } from "@/components/map/globe";
import points from "../../../prisma/data/seat-points.json";

type Point = [number, number] | [number, number, 1];
const POINTS = points as unknown as Record<string, Record<string, Point>>;

/** A point inside the seat (from npm run geo:fetch). approx: no current boundary, so this is the district or state. */
export function seatPoint(stateSlug: string, number: number) {
  const p = POINTS[stateSlug]?.[number];
  return p ? { point: [p[0], p[1]] as [number, number], approx: p.length === 3 } : null;
}

/**
 * For the seat map: which seats have an upcoming or live poll, and a point for each seat without a
 * boundary (Assam and J&K after their new delimitation, and a few unmatched seats), keyed by state and number.
 */
export async function explorerSeats() {
  const active = await seatActivity({});
  const rows = await db.constituency.findMany({
    where: { id: { in: [...active.keys()] } },
    select: { id: true, number: true, state: { select: { slug: true } } },
  });
  const activity: Record<string, Record<number, "LIVE" | "APPROVED">> = {};
  for (const r of rows) (activity[r.state.slug] ??= {})[r.number] = active.get(r.id)!;
  const approx: Record<string, Record<number, [number, number]>> = {};
  for (const [state, seats] of Object.entries(POINTS))
    for (const [no, p] of Object.entries(seats)) if (p.length === 3) (approx[state] ??= {})[+no] = [p[0], p[1]];
  return { activity, approx };
}

const stateSeats = cache((stateSlug: string) =>
  db.constituency.findMany({
    where: { state: { slug: stateSlug } },
    select: { id: true, number: true, slug: true, name: true },
    orderBy: { number: "asc" },
  }),
);

/** Globe props for a seat page: the seat, its state's seats (hover names, links) and which of them have polls. */
export async function seatGlobe(s: {
  number: number;
  name: string;
  nameLocal: string | null;
  stateSlug: string;
  stateName: string;
}): Promise<GlobeProps> {
  const [rows, active] = await Promise.all([
    stateSeats(s.stateSlug),
    seatActivity({ constituency: { state: { slug: s.stateSlug } } }),
  ]);
  const p = seatPoint(s.stateSlug, s.number);
  return {
    mode: "seat",
    label: `Map of the ${s.name} seat in ${s.stateName}. Hover or tap a neighbouring seat to open it.`,
    state: { slug: s.stateSlug, name: s.stateName },
    seat: p ? { no: s.number, name: s.name, local: s.nameLocal, point: p.point, approx: p.approx } : undefined,
    seats: rows.map((r) => [r.number, r.slug, r.name]),
    activity: Object.fromEntries(rows.filter((r) => active.has(r.id)).map((r) => [r.number, active.get(r.id)!])),
  };
}
