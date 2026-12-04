import type { Candidate, Election } from "@/generated/prisma/client";
import { toSeatRef, type SeatRecord } from "@/lib/elections/dto";
import type { WizardValues } from "@/components/creator/wizard-model";
import { utcToZonedLocal } from "@/lib/time";
import type { CandidateLinks } from "@/lib/elections/dto";

/** Server → wizard form values (dates as wall-clock strings in the election's zone). */
export function toWizardValues(e: Election & { candidates: Candidate[]; constituency: SeatRecord }): WizardValues {
  return {
    title: e.title,
    slug: e.slug,
    description: e.description,
    seat: toSeatRef(e.constituency),
    bannerUrl: e.bannerUrl ?? "",
    rules: e.rules ?? "",
    timezone: e.timezone,
    startLocal: utcToZonedLocal(e.startAt, e.timezone),
    endLocal: utcToZonedLocal(e.endAt, e.timezone),
    resultsVisibility: e.resultsVisibility,
    candidates: [...e.candidates]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((c) => {
        const links = (c.links ?? {}) as CandidateLinks;
        return {
          key: c.id,
          id: c.id,
          name: c.name,
          photoUrl: c.photoUrl,
          partyName: c.partyName ?? "",
          partyLogoUrl: c.partyLogoUrl ?? "",
          partyColor: c.partyColor,
          tagline: c.tagline ?? "",
          bio: c.bio ?? "",
          manifesto: c.manifesto ?? "",
          links: {
            website: links.website ?? "",
            x: links.x ?? "",
            instagram: links.instagram ?? "",
            facebook: links.facebook ?? "",
            linkedin: links.linkedin ?? "",
          },
        };
      }),
  };
}
