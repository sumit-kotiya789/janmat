import { db } from "@/lib/db";
import type { ElectionStatus } from "@/lib/rbac";
import { effectiveStatus } from "@/lib/elections/status";

export type ResultRow = {
  id: string;
  name: string;
  partyName: string | null;
  partyColor: string;
  photoUrl: string;
  votes: number;
  pct: number;
};

export type ResultsPayload = {
  status: ElectionStatus;
  endAt: string;
  startAt: string;
  totalVotes: number;
  visible: boolean;
  /** empty when results are hidden until close */
  rows: ResultRow[];
  /** ids of the leading candidate(s); several on a tie, none before any votes */
  leaders: string[];
  updatedAt: string;
};

/** Running totals are public while voting only when the organiser chose LIVE results. */
export function resultsVisible(status: ElectionStatus, visibility: "LIVE" | "AFTER_CLOSE") {
  return status === "CLOSED" || (status === "LIVE" && visibility === "LIVE");
}

export async function tally(electionId: string) {
  const groups = await db.vote.groupBy({ by: ["candidateId"], where: { electionId }, _count: { _all: true } });
  return new Map(groups.map((g) => [g.candidateId, g._count._all]));
}

/** Rows in ballot order with percentages; ties share the lead. */
export function buildRows(
  candidates: { id: string; name: string; partyName: string | null; partyColor: string; photoUrl: string }[],
  counts: Map<string, number>,
) {
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const rows: ResultRow[] = candidates.map((c) => {
    const votes = counts.get(c.id) ?? 0;
    return { ...c, votes, pct: total ? Math.round((votes / total) * 1000) / 10 : 0 };
  });
  const top = Math.max(0, ...rows.map((r) => r.votes));
  const leaders = top > 0 ? rows.filter((r) => r.votes === top).map((r) => r.id) : [];
  return { rows, total, leaders };
}

/** Public results by slug: null for elections the public can't see. Hidden totals stay hidden server-side. */
export async function getPublicResults(slug: string, now = new Date()): Promise<ResultsPayload | null> {
  const e = await db.election.findUnique({
    where: { slug },
    select: {
      id: true,
      status: true,
      startAt: true,
      endAt: true,
      resultsVisibility: true,
      candidates: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, partyName: true, partyColor: true, photoUrl: true },
      },
    },
  });
  if (!e || !["APPROVED", "LIVE", "CLOSED"].includes(e.status)) return null;
  const status = effectiveStatus(e, now);
  const visible = resultsVisible(status, e.resultsVisibility);
  const base = { status, startAt: e.startAt.toISOString(), endAt: e.endAt.toISOString(), updatedAt: now.toISOString() };
  if (!visible) {
    const totalVotes = await db.vote.count({ where: { electionId: e.id } });
    return { ...base, totalVotes, visible, rows: [], leaders: [] };
  }
  const { rows, total, leaders } = buildRows(e.candidates, await tally(e.id));
  return { ...base, totalVotes: total, visible, rows, leaders };
}
