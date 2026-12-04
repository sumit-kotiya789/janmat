import type { Candidate, Constituency, Election, State } from "@/generated/prisma/client";
import { effectiveStatus } from "@/lib/elections/status";
import { isFrozen } from "@/lib/seats/freeze";
import { markdownExcerpt, renderMarkdown } from "@/lib/markdown";
import type { ElectionStatus } from "@/lib/rbac";

export type CandidateLinks = Partial<Record<"website" | "x" | "instagram" | "facebook" | "linkedin", string>>;

export type CandidateView = {
  id: string;
  name: string;
  photoUrl: string;
  partyName: string | null;
  partyLogoUrl: string | null;
  partyColor: string;
  tagline: string | null;
  bio: string | null;
  manifestoHtml: string;
  manifestoExcerpt: string;
  links: CandidateLinks;
};

/** The Vidhan Sabha seat an election belongs to, as shown everywhere in the UI. */
export type SeatRef = {
  id: string;
  number: number;
  name: string;
  nameLocal: string | null;
  slug: string;
  district: string;
  stateSlug: string;
  stateName: string;
};

/** Prisma `include` that loads what `toSeatRef` and the freeze check need. */
export const SEAT_INCLUDE = { constituency: { include: { state: true } } } as const;
export type SeatRecord = Constituency & { state: State };

export function toSeatRef(c: SeatRecord): SeatRef {
  return {
    id: c.id,
    number: c.number,
    name: c.name,
    nameLocal: c.nameLocal,
    slug: c.slug,
    district: c.district,
    stateSlug: c.state.slug,
    stateName: c.state.name,
  };
}

export const seatPath = (s: { stateSlug: string; slug: string }) => `/${s.stateSlug}/${s.slug}`;
export const seatLabel = (s: { name: string; stateName: string }) => `${s.name}, ${s.stateName}`;

/** Serializable shape shared by the public page, the wizard preview and the staff review preview. */
export type ElectionView = {
  id: string;
  slug: string;
  title: string;
  description: string;
  seat: SeatRef;
  /** set while the seat's state is in an election-law freeze: no voting, no counts */
  frozenUntil: string | null;
  bannerUrl: string | null;
  rules: string | null;
  timezone: string;
  startAt: string;
  endAt: string;
  resultsVisibility: "LIVE" | "AFTER_CLOSE";
  status: ElectionStatus;
  candidates: CandidateView[];
};

export function toCandidateView(c: Candidate): CandidateView {
  return {
    id: c.id,
    name: c.name,
    photoUrl: c.photoUrl,
    partyName: c.partyName || null,
    partyLogoUrl: c.partyLogoUrl || null,
    partyColor: c.partyColor,
    tagline: c.tagline || null,
    bio: c.bio || null,
    manifestoHtml: renderMarkdown(c.manifesto),
    manifestoExcerpt: markdownExcerpt(c.manifesto),
    links: (c.links ?? {}) as CandidateLinks,
  };
}

export function toElectionView(
  e: Election & { candidates: Candidate[]; constituency: SeatRecord },
  now = new Date(),
): ElectionView {
  const st = e.constituency.state;
  return {
    id: e.id,
    slug: e.slug,
    title: e.title,
    description: e.description,
    seat: toSeatRef(e.constituency),
    frozenUntil: isFrozen(st, now) ? st.frozenUntil!.toISOString() : null,
    bannerUrl: e.bannerUrl || null,
    rules: e.rules || null,
    timezone: e.timezone,
    startAt: e.startAt.toISOString(),
    endAt: e.endAt.toISOString(),
    resultsVisibility: e.resultsVisibility,
    status: effectiveStatus(e, now),
    candidates: [...e.candidates].sort((a, b) => a.sortOrder - b.sortOrder).map(toCandidateView),
  };
}

/** Immutable copy stored in ElectionRevision on every submission. */
export function snapshotOf(e: Election & { candidates: Candidate[]; constituency?: SeatRecord }) {
  return {
    title: e.title,
    slug: e.slug,
    description: e.description,
    constituencyId: e.constituencyId,
    seat: e.constituency ? seatLabel(toSeatRef(e.constituency)) : undefined,
    bannerUrl: e.bannerUrl,
    rules: e.rules,
    timezone: e.timezone,
    startAt: e.startAt.toISOString(),
    endAt: e.endAt.toISOString(),
    resultsVisibility: e.resultsVisibility,
    candidates: [...e.candidates]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((c) => ({
        id: c.id,
        name: c.name,
        photoUrl: c.photoUrl,
        partyName: c.partyName,
        partyLogoUrl: c.partyLogoUrl,
        partyColor: c.partyColor,
        tagline: c.tagline,
        bio: c.bio,
        manifesto: c.manifesto,
        links: c.links,
      })),
  };
}
export type ElectionSnapshot = ReturnType<typeof snapshotOf>;

/** Reviewer note on one candidate, stored on ReviewAction.candidateFlags. */
export type CandidateFlag = { candidateId: string; candidateName?: string; field: "photo" | "content"; note: string };
