import type { Candidate, Election } from "@/generated/prisma/client";
import { effectiveStatus } from "@/lib/elections/status";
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

/** Serializable shape shared by the public page, the wizard preview and the staff review preview. */
export type ElectionView = {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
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

export function toElectionView(e: Election & { candidates: Candidate[] }, now = new Date()): ElectionView {
  return {
    id: e.id,
    slug: e.slug,
    title: e.title,
    description: e.description,
    category: e.category,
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
export function snapshotOf(e: Election & { candidates: Candidate[] }) {
  return {
    title: e.title,
    slug: e.slug,
    description: e.description,
    category: e.category,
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
