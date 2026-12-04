import { z } from "zod";
import { PARTY_COLORS } from "@/lib/constants";
import { candidateSchema, electionDetailsSchema } from "@/lib/validators";
import { utcToZonedLocal, zonedLocalToUtc } from "@/lib/time";
import { markdownExcerpt } from "@/lib/text";
import type { CandidateView, ElectionView, SeatRef } from "@/lib/elections/dto";
import type { ElectionStatus } from "@/lib/rbac";

const d = electionDetailsSchema.shape;

/** Client-side form schema: same rules as the API, but dates are wall-clock strings in a chosen zone. */
export const wizardSchema = z
  .object({
    title: d.title,
    slug: d.slug,
    description: d.description,
    seat: z.custom<SeatRef | null>((v) => typeof v === "object" && v !== null && "id" in v, "Choose a seat"),
    bannerUrl: d.bannerUrl,
    rules: d.rules,
    timezone: z.string().min(1, "Choose a time zone"),
    startLocal: z.string().min(1, "Choose when voting opens"),
    endLocal: z.string().min(1, "Choose when voting closes"),
    resultsVisibility: d.resultsVisibility,
    candidates: z.array(candidateSchema.extend({ key: z.string() })),
  })
  .superRefine((v, ctx) => {
    const start = zonedLocalToUtc(v.startLocal, v.timezone).getTime();
    const end = zonedLocalToUtc(v.endLocal, v.timezone).getTime();
    if (Number.isFinite(start) && Number.isFinite(end)) {
      if (end <= start)
        ctx.addIssue({ code: "custom", path: ["endLocal"], message: "Voting must close after it opens" });
      else if (end - start < 5 * 60_000)
        ctx.addIssue({ code: "custom", path: ["endLocal"], message: "Keep voting open for at least 5 minutes" });
    }
  });

export type WizardValues = z.input<typeof wizardSchema>;
export type CandidateFormValue = WizardValues["candidates"][number];

export const DETAIL_FIELDS = [
  "title",
  "slug",
  "description",
  "seat",
  "bannerUrl",
  "rules",
  "timezone",
  "startLocal",
  "endLocal",
  "resultsVisibility",
] as const;

let keySeq = 0;
export const newKey = () => `c${Date.now().toString(36)}${(keySeq++).toString(36)}`;

export function blankCandidate(index: number): CandidateFormValue {
  return {
    key: newKey(),
    name: "",
    photoUrl: "",
    partyName: "",
    partyLogoUrl: "",
    partyColor: PARTY_COLORS[index % PARTY_COLORS.length]!,
    tagline: "",
    bio: "",
    manifesto: "",
    links: { website: "", x: "", instagram: "", facebook: "", linkedin: "" },
  };
}

export function emptyWizard(timezone: string, seat: SeatRef | null = null): WizardValues {
  const now = Date.now();
  const start = new Date(Math.ceil((now + 24 * 3600_000) / 3600_000) * 3600_000);
  const end = new Date(start.getTime() + 3 * 24 * 3600_000);
  return {
    title: "",
    slug: "",
    description: "",
    seat,
    bannerUrl: "",
    rules: "",
    timezone,
    startLocal: utcToZonedLocal(start, timezone),
    endLocal: utcToZonedLocal(end, timezone),
    resultsVisibility: "AFTER_CLOSE",
    candidates: [],
  };
}

/** Shape the API expects (dates converted to UTC instants). */
export function toPayload(v: WizardValues) {
  return {
    title: v.title,
    slug: v.slug || "",
    description: v.description,
    constituencyId: v.seat?.id ?? "",
    bannerUrl: v.bannerUrl || "",
    rules: v.rules || "",
    timezone: v.timezone,
    startAt: zonedLocalToUtc(v.startLocal, v.timezone).toISOString(),
    endAt: zonedLocalToUtc(v.endLocal, v.timezone).toISOString(),
    resultsVisibility: v.resultsVisibility,
    candidates: v.candidates.map((c) => ({
      id: c.id,
      name: c.name,
      photoUrl: c.photoUrl,
      partyName: c.partyName ?? "",
      partyLogoUrl: c.partyLogoUrl ?? "",
      partyColor: c.partyColor,
      tagline: c.tagline ?? "",
      bio: c.bio ?? "",
      manifesto: c.manifesto ?? "",
      links: Object.fromEntries(Object.entries(c.links ?? {}).map(([k, val]) => [k, val ?? ""])),
    })),
  };
}

const PLACEHOLDER_PHOTO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 120"><rect width="90" height="120" fill="#e4e1f3"/><circle cx="45" cy="46" r="18" fill="#c9c3e8"/><path d="M14 112c4-22 18-32 31-32s27 10 31 32" fill="#c9c3e8"/></svg>`,
  );

/** Live-preview model built from unsaved form values. */
export function toPreview(v: WizardValues, status: ElectionStatus, id = "draft"): ElectionView {
  const start = zonedLocalToUtc(v.startLocal, v.timezone);
  const end = zonedLocalToUtc(v.endLocal, v.timezone);
  const candidates: CandidateView[] = v.candidates.map((c) => ({
    id: c.key,
    name: c.name || "Unnamed candidate",
    photoUrl: c.photoUrl || PLACEHOLDER_PHOTO,
    partyName: c.partyName || null,
    partyLogoUrl: c.partyLogoUrl || null,
    partyColor: c.partyColor,
    tagline: c.tagline || null,
    bio: c.bio || null,
    manifestoHtml: "",
    manifestoExcerpt: markdownExcerpt(c.manifesto),
    links: {},
  }));
  return {
    id,
    slug: v.slug || "your-election",
    title: v.title || "Your election title",
    description: v.description || "Describe what voters are deciding and who can take part.",
    seat: v.seat ?? {
      id: "",
      number: 0,
      name: "Your seat",
      nameLocal: null,
      slug: "",
      district: "",
      stateSlug: "",
      stateName: "State",
    },
    frozenUntil: null,
    bannerUrl: v.bannerUrl || null,
    rules: v.rules || null,
    timezone: v.timezone,
    startAt: Number.isNaN(start.getTime()) ? new Date().toISOString() : start.toISOString(),
    endAt: Number.isNaN(end.getTime()) ? new Date().toISOString() : end.toISOString(),
    resultsVisibility: v.resultsVisibility,
    status,
    candidates,
  };
}
