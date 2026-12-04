import { feature } from "topojson-client";
import type { Feature, FeatureCollection, Geometry, Position } from "geojson";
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
