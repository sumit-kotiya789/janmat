import { feature } from "topojson-client";
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon, Position } from "geojson";
import type { Topology } from "topojson-specification";

export type Box = [west: number, south: number, east: number, north: number];
export type Collection = FeatureCollection<Geometry, Record<string, unknown>>;

const loaded = new Map<string, Promise<Collection>>();

/** Fetches a TopoJSON file from public/geo once per page session and returns its object as GeoJSON. */
export function loadTopo(url: string, object: string) {
  let p = loaded.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
        return r.json() as Promise<Topology>;
      })
      .then((t) => feature(t, t.objects[object]!) as Collection);
    p.catch(() => loaded.delete(url));
    loaded.set(url, p);
  }
  return p;
}

/** Bounding box of features (null if there are no coordinates). */
export function bboxOf(features: Feature[]): Box | null {
  let w = Infinity,
    s = Infinity,
    e = -Infinity,
    n = -Infinity;
  const walk = (c: unknown) => {
    if (typeof (c as Position)[0] === "number") {
      const [x, y] = c as Position;
      if (x! < w) w = x!;
      if (x! > e) e = x!;
      if (y! < s) s = y!;
      if (y! > n) n = y!;
    } else for (const part of c as unknown[]) walk(part);
  };
  for (const f of features) if (f.geometry && "coordinates" in f.geometry) walk(f.geometry.coordinates);
  return w === Infinity ? null : [w, s, e, n];
}

/** Rough diagonal of a box in metres (equirectangular; fine at seat scale). */
export function boxSize([w, s, e, n]: Box) {
  const k = 111_320;
  const dx = (e - w) * k * Math.cos((((s + n) / 2) * Math.PI) / 180);
  return Math.hypot(dx, (n - s) * k);
}

export type Area = Polygon | MultiPolygon;
const rad = (d: number) => (d * Math.PI) / 180;

/** Spherical area of a closed lon/lat ring in m² (WGS84 equatorial radius, same as Turf). */
function ringArea(ring: Position[]) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i]!;
    const [x2, y2] = ring[i + 1]!;
    sum += rad(x2! - x1!) * (2 + Math.sin(rad(y1!)) + Math.sin(rad(y2!)));
  }
  return Math.abs((sum * 6378137 ** 2) / 2);
}

/** Area in km², holes subtracted. */
export function areaKm2(geom: Area) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  let m2 = 0;
  for (const [outer, ...holes] of polys) m2 += ringArea(outer!) - holes.reduce((a, h) => a + ringArea(h), 0);
  return m2 / 1_000_000;
}

export function formatArea(km2: number) {
  if (km2 >= 100) return `${Math.round(km2).toLocaleString("en-IN")} km²`;
  return `${km2.toFixed(km2 >= 10 ? 1 : 2)} km²`;
}

/** Shoelace sum: positive for clockwise rings in lon/lat. */
const ringSign = (ring: Position[]) =>
  ring.reduce((sum, p, i) => {
    const q = ring[(i || ring.length) - 1]!;
    return sum + (p[0]! - q[0]!) * (p[1]! + q[1]!);
  }, 0);

/**
 * A polygon around South Asia with the area cut out: filled dark, it dims everything else. Kept regional
 * (not the whole world) so it behaves on the globe. MapLibre tells holes by winding, so holes run clockwise.
 */
export function maskAround(geom: Area): Feature<Polygon> {
  const outer: Position[] = [
    [40, -20],
    [130, -20],
    [130, 50],
    [40, 50],
    [40, -20],
  ];
  const rings = geom.type === "Polygon" ? [geom.coordinates[0]!] : geom.coordinates.map((p) => p[0]!);
  const holes = rings.map((r) => (ringSign(r) > 0 ? r : [...r].reverse()));
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [outer, ...holes] } };
}
