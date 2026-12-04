import type { ElectionSnapshot } from "@/lib/elections/dto";

type Cand = ElectionSnapshot["candidates"][number];

const FIELDS: [keyof Omit<ElectionSnapshot, "candidates">, string][] = [
  ["title", "Title"],
  ["slug", "Link"],
  ["description", "Description"],
  ["constituencyId", "Seat"],
  ["bannerUrl", "Banner"],
  ["rules", "Rules"],
  ["timezone", "Time zone"],
  ["startAt", "Start time"],
  ["endAt", "End time"],
  ["resultsVisibility", "Results visibility"],
];

const CANDIDATE_FIELDS: [keyof Cand, string][] = [
  ["name", "name"],
  ["photoUrl", "photo"],
  ["partyName", "party"],
  ["partyLogoUrl", "party logo"],
  ["partyColor", "colour"],
  ["tagline", "tagline"],
  ["bio", "bio"],
  ["manifesto", "manifesto"],
  ["links", "links"],
];

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Human-readable list of what changed between two submitted revisions (for reviewers). */
export function diffSnapshots(prev: ElectionSnapshot, next: ElectionSnapshot): string[] {
  const out: string[] = [];
  for (const [k, label] of FIELDS) if (!same(prev[k], next[k])) out.push(`${label} changed`);

  const before = new Map(prev.candidates.map((c) => [c.id, c]));
  const after = new Map(next.candidates.map((c) => [c.id, c]));
  for (const c of next.candidates) {
    const old = before.get(c.id);
    if (!old) {
      out.push(`Added ${c.name}`);
      continue;
    }
    const changed = CANDIDATE_FIELDS.filter(([k]) => !same(old[k], c[k])).map(([, l]) => l);
    if (changed.length) out.push(`${c.name}: ${changed.join(", ")} updated`);
  }
  for (const c of prev.candidates) if (!after.has(c.id)) out.push(`Removed ${c.name}`);

  const order = (s: ElectionSnapshot) => s.candidates.map((c) => c.id).filter((id) => before.has(id) && after.has(id));
  if (!same(order(prev), order(next))) out.push("Candidate order changed");
  return out;
}
