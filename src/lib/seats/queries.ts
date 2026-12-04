import { cache } from "react";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { effectiveStatus } from "@/lib/elections/status";
import { normalizeSearch } from "@/lib/seats/search";

/** Upcoming-or-live elections, by the clock (the stored status can lag the scheduler by a minute). */
const activeWhere = (now: Date): Prisma.ElectionWhereInput => ({
  status: { in: ["APPROVED", "LIVE"] },
  endAt: { gt: now },
});

export type SeatActivity = "LIVE" | "APPROVED";

/** constituencyId → "LIVE" or "APPROVED" (upcoming) for the seats that have an active election. */
export async function seatActivity(where: Prisma.ElectionWhereInput, now = new Date()) {
  const rows = await db.election.findMany({
    where: { AND: [activeWhere(now), where] },
    select: { constituencyId: true, status: true, startAt: true, endAt: true },
  });
  return new Map(rows.map((r) => [r.constituencyId, effectiveStatus(r, now) as SeatActivity]));
}

export async function listStates(now = new Date()) {
  const [states, active] = await Promise.all([
    db.state.findMany({
      orderBy: { name: "asc" },
      select: { id: true, slug: true, name: true, nameHi: true, _count: { select: { constituencies: true } } },
    }),
    db.election.findMany({ where: activeWhere(now), select: { constituency: { select: { stateId: true } } } }),
  ]);
  const perState = new Map<string, number>();
  for (const a of active) perState.set(a.constituency.stateId, (perState.get(a.constituency.stateId) ?? 0) + 1);
  return states.map((s) => ({ ...s, seats: s._count.constituencies, activePolls: perState.get(s.id) ?? 0 }));
}

/** Every word must match (English or local name, district, state); a number also matches the seat number. */
export async function searchSeats(q: string, limit = 60) {
  const terms = normalizeSearch(q).split(" ").filter(Boolean).slice(0, 6);
  if (!terms.length) return [];
  const seats = await db.constituency.findMany({
    where: {
      AND: terms.map((t) =>
        /^\d{1,3}$/.test(t)
          ? { OR: [{ number: Number(t) }, { search: { contains: t } }] }
          : { search: { contains: t } },
      ),
    },
    include: { state: { select: { slug: true, name: true } } },
    orderBy: [{ name: "asc" }],
    take: limit,
  });
  const activity = await seatActivity({ constituencyId: { in: seats.map((s) => s.id) } });
  return seats.map((s) => ({ ...s, activity: activity.get(s.id) ?? null }));
}

/** Cached per request: generateMetadata and the page share one load. */
export const getStateWithSeats = cache(async (slug: string) => {
  const state = await db.state.findUnique({
    where: { slug },
    include: { constituencies: { orderBy: [{ district: "asc" }, { name: "asc" }] } },
  });
  if (!state) return null;
  const activity = await seatActivity({ constituency: { stateId: state.id } });
  return {
    ...state,
    constituencies: state.constituencies.map((c) => ({ ...c, activity: activity.get(c.id) ?? null })),
  };
});

/** The seat, the slug of its current (upcoming or live) election if any, and its closed elections. */
export const getSeat = cache(async (stateSlug: string, seatSlug: string, now = new Date()) => {
  const seat = await db.constituency.findFirst({
    where: { slug: seatSlug, state: { slug: stateSlug } },
    include: { state: true },
  });
  if (!seat) return null;
  const elections = await db.election.findMany({
    where: { constituencyId: seat.id, status: { in: ["APPROVED", "LIVE", "CLOSED"] } },
    orderBy: { endAt: "desc" },
    take: 25,
    select: { id: true, slug: true, title: true, status: true, startAt: true, endAt: true, timezone: true },
  });
  const withStatus = elections.map((e) => ({ ...e, effective: effectiveStatus(e, now) }));
  return {
    seat,
    current: withStatus.find((e) => e.effective !== "CLOSED") ?? null,
    past: withStatus.filter((e) => e.effective === "CLOSED"),
  };
});
