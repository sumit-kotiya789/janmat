// npm run seats:fetch — downloads every Vidhan Sabha seat from the Election Commission's voter-portal
// API (the one behind voters.eci.gov.in) and rewrites prisma/data/seats.json. It fails unless every
// state has exactly the expected number of seats. Re-run after a delimitation, then `npm run seats:import`.
import { writeFileSync } from "node:fs";
import { slugify } from "../src/lib/utils";
import type { StateRow } from "../src/lib/seats/import";

const API = "https://gateway-voters.eci.gov.in/api/v1/common";

/** ECI state code → URL slug (vehicle-registration style) and seat count. UTs without a legislature are left out. */
const STATES: Record<string, [slug: string, seats: number]> = {
  S01: ["ap", 175],
  S02: ["ar", 60],
  S03: ["as", 126],
  S04: ["br", 243],
  S26: ["cg", 90],
  S05: ["ga", 40],
  S06: ["gj", 182],
  S07: ["hr", 90],
  S08: ["hp", 68],
  U08: ["jk", 90],
  S27: ["jh", 81],
  S10: ["ka", 224],
  S11: ["kl", 140],
  S12: ["mp", 230],
  S13: ["mh", 288],
  S14: ["mn", 60],
  S15: ["ml", 60],
  S16: ["mz", 40],
  S17: ["nl", 60],
  U05: ["dl", 70],
  S18: ["od", 147],
  U07: ["py", 30],
  S19: ["pb", 117],
  S20: ["rj", 200],
  S21: ["sk", 32],
  S22: ["tn", 234],
  S29: ["tg", 119],
  S23: ["tr", 60],
  S24: ["up", 403],
  S28: ["uk", 70],
  S25: ["wb", 294],
};
/** Display names where ECI's differ from common usage (it has sent both "Chhattisgarh" and "Chattisgarh"). */
const NAME_FIX: Record<string, string> = { U05: "Delhi", S26: "Chhattisgarh" };

type ApiState = { stateCd: string; stateName: string; stateNameHindi: string };
type ApiSeat = {
  asmblyNo: number;
  districtCd: string;
  asmblyName: string;
  asmblyNameL1: string | null;
  isActive: string;
  languagePneumonicL1: string | null;
};
type ApiDistrict = { districtCd: string; districtValue: string; districtValueHindi: string | null };

async function get<T>(path: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${API}/${path}`, {
        headers: { "user-agent": "Mozilla/5.0", accept: "application/json" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (err) {
      if (attempt === 3) throw new Error(`${path}: ${(err as Error).message}`);
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

// ECI marks SC/ST on only a few seats, inconsistently ("(SC)", "(S.C.)", "(अ.जा.)", "(ఎస్ సి)"), so the
// suffix is dropped everywhere rather than shown for some seats and not others.
const RESERVED = /\s*\(\s*(?:S\.?\s*[CT]\.?|अ[.०]\s*जा?\s*[.०]?|ఎస్\s*[సట]ి|షే\.\s*(?:కు|తె))\s*\)\s*$/i;
const ROMAN = /^(i{1,3}|iv|vi{0,3}|ix|x)$/i;

export function clean(s: string | null | undefined) {
  return (s ?? "")
    .replace(RESERVED, "")
    .replace(/\s*-\s*/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/** Many states send ALL CAPS; mixed-case names are kept as ECI wrote them. */
export function titleCase(s: string) {
  if (s !== s.toUpperCase()) return s;
  return s
    .toLowerCase()
    .replace(/(^|[\s(.\-/&])([a-z])/g, (_, sep: string, c: string) => sep + c.toUpperCase())
    .replace(/\b[a-z]+\b/gi, (w) => (ROMAN.test(w) ? w.toUpperCase() : w));
}

async function main() {
  const states = await get<ApiState[]>("states/");
  const out: StateRow[] = [];
  const problems: string[] = [];

  for (const s of states) {
    const meta = STATES[s.stateCd];
    if (!meta) continue;
    const [slug, expected] = meta;
    const [seats, districts] = await Promise.all([
      get<ApiSeat[]>(`constituencies?stateCode=${s.stateCd}`),
      get<ApiDistrict[]>(`districts/${s.stateCd}`),
    ]);
    const district = new Map(districts.map((d) => [d.districtCd, d]));
    const active = seats.filter((x) => x.isActive === "Y").sort((a, b) => a.asmblyNo - b.asmblyNo);
    const numbers = new Set(active.map((x) => x.asmblyNo));
    if (active.length !== expected || numbers.size !== expected || Math.max(...numbers) !== expected) {
      problems.push(
        `${s.stateName}: got ${active.length} seats (${numbers.size} distinct numbers), expected ${expected}`,
      );
    }

    const slugs = new Set<string>();
    const rows = active.map((x) => {
      const name = titleCase(clean(x.asmblyName));
      let local: string | null = clean(x.asmblyNameL1);
      if (!local || x.languagePneumonicL1 === "en_in" || local.toLowerCase() === name.toLowerCase()) local = null;
      const d = district.get(x.districtCd);
      if (!d) problems.push(`${s.stateName} #${x.asmblyNo}: unknown district ${x.districtCd}`);
      const districtName = titleCase(clean(d?.districtValue));
      let districtLocal: string | null = clean(d?.districtValueHindi);
      if (!districtLocal || districtLocal.toLowerCase() === districtName.toLowerCase()) districtLocal = null;
      let seatSlug = slugify(name) || `seat-${x.asmblyNo}`;
      if (slugs.has(seatSlug)) seatSlug = `${seatSlug}-${x.asmblyNo}`;
      slugs.add(seatSlug);
      return { no: x.asmblyNo, slug: seatSlug, name, local, district: districtName, districtLocal };
    });
    out.push({
      code: s.stateCd,
      slug,
      name: NAME_FIX[s.stateCd] ?? s.stateName,
      nameHi: s.stateNameHindi,
      seats: rows,
    });
    console.log(`✔ ${s.stateName.padEnd(36)} ${rows.length}`);
  }

  const missing = Object.keys(STATES).filter((c) => !out.some((s) => s.code === c));
  if (missing.length) problems.push(`States missing from ECI: ${missing.join(", ")}`);
  if (problems.length) {
    console.error(`✖ Not written:\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }

  out.sort((a, b) => a.name.localeCompare(b.name));
  // One seat per line keeps diffs readable after a re-fetch.
  const json =
    "[\n" +
    out
      .map(({ seats, ...st }) => {
        const head = JSON.stringify(st).slice(0, -1);
        return `${head},"seats":[\n${seats.map((x) => "  " + JSON.stringify(x)).join(",\n")}\n]}`;
      })
      .join(",\n") +
    "\n]\n";
  writeFileSync("prisma/data/seats.json", json);
  const total = out.reduce((n, s) => n + s.seats.length, 0);
  console.log(`\n${out.length} states, ${total} seats → prisma/data/seats.json`);
}

if (process.argv[1]?.endsWith("fetch-seats.ts")) void main();
