import { db } from "@/lib/db";
import type { ElectionStatus } from "@/lib/rbac";
import { effectiveStatus } from "@/lib/elections/status";
import { FREEZE_SELECT, isFrozen } from "@/lib/seats/freeze";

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
  /** set during an election-law freeze: nothing is shown, not even the vote count, until then */
  frozenUntil: string | null;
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

/**
 * Public results by slug: null for elections the public can't see. Hidden totals stay hidden server-side.
 * Every public place that shows counts (results page and API, election page, embed) goes through here.
 */
export async function getPublicResults(slug: string, now = new Date()): Promise<ResultsPayload | null> {
  const e = await db.election.findUnique({
    where: { slug },
    select: {
      id: true,
      status: true,
      startAt: true,
      endAt: true,
      resultsVisibility: true,
      constituency: { select: { state: { select: FREEZE_SELECT } } },
      candidates: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, partyName: true, partyColor: true, photoUrl: true },
      },
    },
  });
  if (!e || !["APPROVED", "LIVE", "CLOSED"].includes(e.status)) return null;
  const status = effectiveStatus(e, now);
  const base = {
    status,
    startAt: e.startAt.toISOString(),
    endAt: e.endAt.toISOString(),
    updatedAt: now.toISOString(),
    frozenUntil: null,
  };
  const state = e.constituency.state;
  if (isFrozen(state, now)) {
    return {
      ...base,
      frozenUntil: state.frozenUntil!.toISOString(),
      totalVotes: 0,
      visible: false,
      rows: [],
      leaders: [],
    };
  }
  const visible = resultsVisible(status, e.resultsVisibility);
  if (!visible) {
    const totalVotes = await db.vote.count({ where: { electionId: e.id } });
    return { ...base, totalVotes, visible, rows: [], leaders: [] };
  }
  const { rows, total, leaders } = buildRows(e.candidates, await tally(e.id));
  return { ...base, totalVotes: total, visible, rows, leaders };
}
