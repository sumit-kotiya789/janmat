// npm run geo:fetch — builds the map data from open boundary files, matched to the official seat
// list in prisma/data/seats.json:
//
//   public/geo/world.json          TopoJSON "countries", India's boundary as India officially shows
//                                  it (Natural Earth "IND" view); property i = 1 on India
//   public/geo/india.json          TopoJSON "states", state outlines; property s = state slug
//   public/geo/ac/<slug>.json      TopoJSON "seats", seat polygons; property n = ECI seat number
//   prisma/data/seat-points.json   { [slug]: { [seat number]: [lng, lat, 1 if approximate] } }, a
//                                  point inside each seat, read on the server
//
// TopoJSON stores each shared border once: UP's 403 seats are ~190 KB gzipped instead of ~500 KB.
//
// Sources: constituency boundaries from github.com/datta07/INDIAN-SHAPEFILES (MIT); countries from
// Natural Earth (public domain). Downloads are cached in node_modules/.cache/janmat-geo.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import mapshaper from "mapshaper";
import { loadSeatData } from "../src/lib/seats/import";

const CACHE = "node_modules/.cache/janmat-geo";
const OUT = "public/geo";
const AC_BASE = "https://raw.githubusercontent.com/datta07/INDIAN-SHAPEFILES/master/STATES";
const WORLD_URL =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries_ind.geojson";

/** State slug → folder/file in the boundary repo. */
const FILES: Record<string, string> = {
  ap: "ANDHRA PRADESH/ANDHRA PRADESH",
  ar: "ARUNACHAL PRADESH/ARUNACHAL PRADESH",
  as: "ASSAM/ASSAM",
  br: "BIHAR/BIHAR",
  cg: "CHHATTISGARH/CHHATTISGARH",
  dl: "DELHI/DELHI",
  ga: "GOA/GOA",
  gj: "GUJARAT/GUJARAT",
  hr: "HARYANA/HARYANA",
  hp: "HIMACHAL PRADESH/HIMACHAL PRADESH",
  jk: "JAMMU & KASHMIR/JAMMU & KASHMIR",
  jh: "JHARKHAND/JHARKHAND",
  ka: "KARNATAKA/KARNATAKA",
  kl: "KERALA/KERALA",
  mp: "MADHYA PRADESH/MADHYA PRADESH",
  mh: "MAHARASHTRA/MAHARASHTRA",
  mn: "MANIPUR/MANIPUR",
  ml: "MEGHALAYA/MEGHALAYA",
  mz: "MIZORAM/MIZORAM",
  nl: "NAGALAND/NAGALAND",
  od: "ORISSA/ORISSA",
  py: "PUDUCHERRY/PUDUCHERRY",
  pb: "PUNJAB/PUNJAB",
  rj: "RAJASTHAN/RAJASTHAN",
  sk: "SIKKIM/SIKKIM",
  tn: "TAMIL NADU/TAMIL NADU",
  tg: "TELANGANA/TELANGANA",
  tr: "TRIPURA/TRIPURA",
  up: "UTTAR PRADESH/UTTAR PRADESH",
  uk: "UTTARAKHAND/UTTARKHAND",
  wb: "WEST BENGAL/WEST BENGAL",
};
/**
 * Boundaries drawn before the latest delimitation (Assam 2023, J&K 2022). Their seats get an
 * approximate point only: an old polygon under a new seat's name would mislead.
 */
const OUTDATED = new Set(["as", "jk"]);

type Geometry = { type: string; coordinates: unknown };
type Feature = { type: "Feature"; properties: Record<string, unknown>; geometry: Geometry | null };
type Collection = { type: "FeatureCollection"; features: Feature[] };

async function cached(name: string, url: string) {
  const file = path.join(CACHE, name);
  if (!existsSync(file)) {
    mkdirSync(path.dirname(file), { recursive: true });
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return JSON.parse(readFileSync(file, "utf8")) as Collection;
}

/** Runs mapshaper commands on in-memory GeoJSON and returns the output named out.json. */
async function shape(commands: string, input: Collection): Promise<Collection> {
  const out = await mapshaper.applyCommands(`-i in.json ${commands} -o out.json precision=0.0001`, {
    "in.json": input,
  });
  return JSON.parse(String(out["out.json"]));
}

/** Writes GeoJSON as TopoJSON with one object, named after the input file. */
async function writeTopo(file: string, object: string, input: Collection) {
  const out = await mapshaper.applyCommands(`-i ${object}.json -o format=topojson quantization=100000 out.json`, {
    [`${object}.json`]: input,
  });
  writeFileSync(file, String(out["out.json"]));
}

export const norm = (s: unknown) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z]/g, "");

/** Dice similarity of letter pairs, 0..1. Tolerates transliteration (Kaup/Kapu scores low, Omerga/Umarga high). */
export function similarity(a: string, b: string) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const pairs = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) pairs.set(a.slice(i, i + 2), (pairs.get(a.slice(i, i + 2)) ?? 0) + 1);
  let hits = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const k = b.slice(i, i + 2);
    const c = pairs.get(k) ?? 0;
    if (c) {
      hits++;
      pairs.set(k, c - 1);
    }
  }
  return (2 * hits) / (a.length + b.length - 2);
}

type Group = { key: string; no: number | null; name: string; district: string; features: Feature[] };

/** Raw features grouped per constituency (some files split one seat into several features). */
function groups(raw: Collection) {
  const byKey = new Map<string, Group>();
  for (const f of raw.features) {
    const p = f.properties;
    const no = Number(p.AC_NO) || null;
    const name = norm(p.AC_NAME ?? p.assem_name);
    if (!no && !name) continue; // unnamed filler areas
    const key = no ? `#${no}` : name;
    const g = byKey.get(key) ?? { key, no, name, district: norm(p.DIST_NAME ?? p.district), features: [] };
    g.features.push(f);
    byKey.set(key, g);
  }
  return [...byKey.values()];
}

type Seat = { no: number; name: string; district: string };

/** ECI seat number → matched group: by number and name, then by name, then by number alone if the state's numbering agrees. */
export function match(seats: Seat[], gs: Group[]) {
  const byNo = new Map(gs.filter((g) => g.no).map((g) => [g.no!, g]));
  const out = new Map<number, Group>();
  const used = new Set<Group>();
  const take = (s: Seat, g: Group) => (out.set(s.no, g), used.add(g));

  for (const s of seats) {
    const g = byNo.get(s.no);
    if (g && similarity(norm(s.name), g.name) >= 0.5) take(s, g);
  }
  for (const s of seats) {
    if (out.has(s.no)) continue;
    let best: Group | undefined;
    let score = 0.8;
    for (const g of gs) {
      const sc = used.has(g) ? 0 : similarity(norm(s.name), g.name);
      if (sc > score) {
        best = g;
        score = sc;
      }
    }
    if (best) take(s, best);
  }
  if (out.size / seats.length >= 0.85) {
    for (const s of seats) {
      const g = byNo.get(s.no);
      if (!out.has(s.no) && g && !used.has(g)) take(s, g);
    }
  }
  return out;
}

const featureCollection = (features: Feature[]): Collection => ({ type: "FeatureCollection", features });

async function innerPoints(fc: Collection, field: string) {
  const pts = await shape(`-points inner`, fc);
  return new Map(
    pts.features.map((f) => [
      String(f.properties[field]),
      (f.geometry!.coordinates as number[]).map((c) => +c.toFixed(4)),
    ]),
  );
}

async function main() {
  mkdirSync(path.join(OUT, "ac"), { recursive: true });
  const states = loadSeatData();
  const outlines: Feature[] = [];
  const points: Record<string, Record<number, [number, number] | [number, number, 1]>> = {};
  let exact = 0;
  let total = 0;

  for (const st of states) {
    const file = FILES[st.slug];
    if (!file) throw new Error(`No boundary file for ${st.slug}`);
    const raw = await cached(`${st.slug}.geojson`, `${AC_BASE}/${encodeURI(file)}_ASSEMBLY.geojson`);
    const gs = groups(raw);
    const matched = match(st.seats, gs);

    // State outline: every raw feature, dissolved.
    const outline = await shape(`-dissolve -simplify interval=800 keep-shapes -each 's="${st.slug}"'`, raw);
    outlines.push(...outline.features.map((f) => ({ ...f, properties: { s: st.slug } })));

    // Seat polygons, one feature per ECI seat number.
    const tagged: Feature[] = [];
    for (const [no, g] of matched) for (const f of g.features) tagged.push({ ...f, properties: { n: no } });
    const outdated = OUTDATED.has(st.slug);
    const polys = tagged.length
      ? await shape(`-clean -dissolve n -simplify interval=100 keep-shapes`, featureCollection(tagged))
      : featureCollection([]);
    await writeTopo(path.join(OUT, "ac", `${st.slug}.json`), "seats", outdated ? featureCollection([]) : polys);

    // A point inside every seat; unmatched seats fall back to their district, then the state.
    const seatPts = await innerPoints(polys, "n");
    const districtPts = await innerPoints(
      await shape(
        `-dissolve d`,
        featureCollection(
          raw.features.map((f) => ({ ...f, properties: { d: norm(f.properties.DIST_NAME ?? f.properties.district) } })),
        ),
      ),
      "d",
    );
    const statePt = (await innerPoints(outline, "s")).get(st.slug)!;
    points[st.slug] = {};
    for (const s of st.seats) {
      const p = seatPts.get(String(s.no));
      if (p && !outdated) {
        points[st.slug]![s.no] = [p[0]!, p[1]!];
        exact++;
        continue;
      }
      let best = p;
      if (!best) {
        let score = 0.7;
        for (const [d, pt] of districtPts) {
          const sc = similarity(norm(s.district), d);
          if (sc > score) {
            best = pt;
            score = sc;
          }
        }
      }
      const q = best ?? statePt;
      points[st.slug]![s.no] = [q[0]!, q[1]!, 1];
    }
    total += st.seats.length;
    const approx = st.seats.length - (outdated ? 0 : matched.size);
    console.log(
      `✔ ${st.name.padEnd(22)} ${String(matched.size).padStart(3)}/${st.seats.length} matched${outdated ? " (outdated boundaries: points only)" : approx ? `, ${approx} approximate` : ""}`,
    );
  }

  await writeTopo(path.join(OUT, "india.json"), "states", featureCollection(outlines));
  writeFileSync("prisma/data/seat-points.json", JSON.stringify(points));

  const world = await cached("world.geojson", WORLD_URL);
  const countries = await shape(
    `-filter-fields ADM0_A3_IN -simplify 4% keep-shapes -each 'i = ADM0_A3_IN === "IND" ? 1 : 0' -filter-fields i`,
    world,
  );
  await writeTopo(path.join(OUT, "world.json"), "countries", countries);
  console.log(`\n${exact}/${total} seats with a boundary → ${OUT}/, prisma/data/seat-points.json`);
}

if (process.argv[1]?.endsWith("fetch-geo.ts")) void main();
