import { describe, expect, it } from "vitest";
import type { Polygon } from "geojson";
import { areaKm2, formatArea, maskAround } from "@/components/map/geo";

const square = (x: number, y: number, d: number): Polygon["coordinates"][number] => [
  [x, y],
  [x + d, y],
  [x + d, y + d],
  [x, y + d],
  [x, y],
];

describe("seat map geometry", () => {
  it("computes spherical area, minus holes, whatever the winding", () => {
    // A 1°×1° cell at the equator on a sphere of radius 6378137 m: R²·Δλ·(sin φ2 − sin φ1).
    const exact = (6378137 ** 2 * (Math.PI / 180) * Math.sin(Math.PI / 180)) / 1e6;
    expect(areaKm2({ type: "Polygon", coordinates: [square(0, 0, 1)] })).toBeCloseTo(exact, 3);
    expect(areaKm2({ type: "Polygon", coordinates: [[...square(0, 0, 1)].reverse()] })).toBeCloseTo(exact, 3);
    const holed = areaKm2({ type: "Polygon", coordinates: [square(0, 0, 1), square(0.25, 0.25, 0.5)] });
    expect(holed).toBeGreaterThan(exact * 0.74);
    expect(holed).toBeLessThan(exact * 0.76);
    expect(areaKm2({ type: "MultiPolygon", coordinates: [[square(0, 0, 1)], [square(5, 0, 1)]] })).toBeCloseTo(
      2 * exact,
      3,
    );
  });

  it("formats areas", () => {
    expect(formatArea(12345.6)).toBe("12,346 km²");
    expect(formatArea(42.42)).toBe("42.4 km²");
    expect(formatArea(3.14159)).toBe("3.14 km²");
  });

  it("cuts the area out of the mask as clockwise holes", () => {
    const mask = maskAround({ type: "Polygon", coordinates: [square(77, 28, 1)] }); // counter-clockwise in
    const [, hole] = mask.geometry.coordinates;
    // Clockwise in lon/lat: the shoelace sum Σ (x2 − x1)(y2 + y1) is positive.
    const sum = hole!.reduce((s, p, i) => (i ? s + (p[0]! - hole![i - 1]![0]!) * (p[1]! + hole![i - 1]![1]!) : s), 0);
    expect(mask.geometry.coordinates).toHaveLength(2);
    expect(sum).toBeGreaterThan(0);
  });
});
