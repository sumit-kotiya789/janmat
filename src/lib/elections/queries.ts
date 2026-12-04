import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { HttpError, notFound } from "@/lib/http-error";
import { can, type AuthUser } from "@/lib/rbac";
import { SEAT_INCLUDE, toElectionView, toSeatRef } from "@/lib/elections/dto";
import { isFrozen } from "@/lib/seats/freeze";
import { effectiveStatus } from "@/lib/elections/status";

/** Election the user may see privately (owner, staff or admin) with everything the detail pages need. */
export async function getPrivateElection(user: AuthUser, id: string) {
  const election = await db.election.findUnique({
    where: { id },
    include: {
      candidates: { orderBy: { sortOrder: "asc" } },
      ...SEAT_INCLUDE,
      creator: { select: { id: true, name: true, email: true } },
      reviewActions: {
        orderBy: { createdAt: "desc" },
        include: { reviewer: { select: { name: true, role: true } } },
      },
      revisions: { orderBy: { version: "desc" } },
      _count: { select: { votes: true } },
    },
  });
  if (!election) throw notFound("That election");
  if (!can.viewElectionPrivate(user, election)) throw new HttpError(404, "That election could not be found.");
  return { ...election, view: toElectionView(election), effective: effectiveStatus(election) };
}

export type PublicListFilter = { q?: string; status?: string; state?: string; page?: number; pageSize?: number };

/** Time-aware filter for public listings: status in DB may lag the clock until the scheduler runs. */
export function publicWhere(f: PublicListFilter, now = new Date()): Prisma.ElectionWhereInput {
  const scheduled: Prisma.ElectionWhereInput = { status: { in: ["APPROVED", "LIVE"] } };
  const byPhase: Record<string, Prisma.ElectionWhereInput> = {
    live: { ...scheduled, startAt: { lte: now }, endAt: { gt: now } },
    upcoming: { ...scheduled, startAt: { gt: now } },
    closed: { OR: [{ status: "CLOSED" }, { ...scheduled, endAt: { lte: now } }] },
  };
  return {
    AND: [
      f.status && byPhase[f.status] ? byPhase[f.status]! : { status: { in: ["APPROVED", "LIVE", "CLOSED"] } },
      f.state ? { constituency: { state: { slug: f.state } } } : {},
      f.q
        ? {
            OR: [
              { title: { contains: f.q, mode: "insensitive" } },
              { constituency: { search: { contains: f.q.toLowerCase() } } },
              { description: { contains: f.q, mode: "insensitive" } },
              { candidates: { some: { name: { contains: f.q, mode: "insensitive" } } } },
            ],
          }
        : {},
    ],
  };
}

export async function listPublicElections(f: PublicListFilter) {
  const pageSize = f.pageSize ?? 12;
  const page = Math.max(1, f.page ?? 1);
  const where = publicWhere(f);
  const [rows, total] = await Promise.all([
    db.election.findMany({
      where,
      orderBy: [{ endAt: f.status === "closed" ? "desc" : "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        slug: true,
        title: true,
        description: true,
        constituency: { include: { state: true } },
        bannerUrl: true,
        startAt: true,
        endAt: true,
        status: true,
        timezone: true,
        candidates: {
          select: { id: true, photoUrl: true, name: true, partyColor: true },
          orderBy: { sortOrder: "asc" },
          take: 5,
        },
        _count: { select: { candidates: true, votes: true } },
      },
    }),
    db.election.count({ where }),
  ]);
  return {
    total,
    page,
    pageSize,
    items: rows.map(({ constituency, ...r }) => ({
      ...r,
      seat: toSeatRef(constituency),
      // vote counts stay hidden during an election-law freeze
      _count: { ...r._count, votes: isFrozen(constituency.state) ? null : r._count.votes },
      status: effectiveStatus(r),
      startAt: r.startAt.toISOString(),
      endAt: r.endAt.toISOString(),
    })),
  };
}
export type PublicElectionCard = Awaited<ReturnType<typeof listPublicElections>>["items"][number];

/** Public page data. Only approved/live/closed elections are visible; never drafts or suspended ones. */
export async function getPublicElection(slug: string) {
  const election = await db.election.findUnique({
    where: { slug },
    include: { candidates: { orderBy: { sortOrder: "asc" } }, ...SEAT_INCLUDE, _count: { select: { votes: true } } },
  });
  if (!election || !["APPROVED", "LIVE", "CLOSED"].includes(election.status)) return null;
  const view = toElectionView(election);
  return { view, votes: view.frozenUntil ? null : election._count.votes, maxVotesPerIp: election.maxVotesPerIp };
}

/** The upcoming or live election on a seat (by the clock, not just the stored status), if any. */
export async function activeElectionOnSeat(constituencyId: string, excludeId?: string, now = new Date()) {
  return db.election.findFirst({
    where: {
      constituencyId,
      status: { in: ["APPROVED", "LIVE"] },
      endAt: { gt: now },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, slug: true, title: true, status: true, startAt: true, endAt: true, timezone: true },
  });
}
