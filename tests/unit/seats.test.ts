import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isFrozen } from "@/lib/seats/freeze";
import { normalizeSearch } from "@/lib/seats/search";
import { clean, titleCase } from "../../scripts/fetch-seats";
import type { StateRow } from "@/lib/seats/import";

describe("election-law freeze window", () => {
  const w = { frozenFrom: "2027-02-08T12:30:00.000Z", frozenUntil: "2027-03-10T13:00:00.000Z" };
  it("is frozen from the start, up to but not including the end", () => {
    expect(isFrozen(w, new Date("2027-02-08T12:29:59.999Z"))).toBe(false);
    expect(isFrozen(w, new Date("2027-02-08T12:30:00.000Z"))).toBe(true);
    expect(isFrozen(w, new Date("2027-03-10T12:59:59.999Z"))).toBe(true);
    expect(isFrozen(w, new Date("2027-03-10T13:00:00.000Z"))).toBe(false);
  });
  it("needs both ends of the window", () => {
    const now = new Date("2027-02-20T00:00:00Z");
    expect(isFrozen({ frozenFrom: w.frozenFrom, frozenUntil: null }, now)).toBe(false);
    expect(isFrozen({ frozenFrom: null, frozenUntil: w.frozenUntil }, now)).toBe(false);
    expect(isFrozen(null, now)).toBe(false);
  });
});

describe("seat names from ECI", () => {
  it("drops reserved-category suffixes in every form ECI uses", () => {
    expect(clean("Kodur (SC)")).toBe("Kodur");
    expect(clean("Ghansali (S.C.)")).toBe("Ghansali");
    expect(clean("Harsidhi (S.C)")).toBe("Harsidhi");
    expect(clean("Akkalkuwa (ST)")).toBe("Akkalkuwa");
    expect(clean("नवापूर (अ.ज.)")).toBe("नवापूर");
    expect(clean("धोद (अ. जा.)")).toBe("धोद");
    expect(clean("కోడూరు (ఎస్ సి)")).toBe("కోడూరు");
  });
  it("keeps real parentheses and tidies spacing", () => {
    expect(clean("Coimbatore (North)")).toBe("Coimbatore (North)");
    expect(clean("Muhammadabad- Gohna ")).toBe("Muhammadabad-Gohna");
  });
  it("title-cases ALL CAPS names but leaves mixed case and roman numerals alone", () => {
    expect(titleCase("AMBALA CANTT.")).toBe("Ambala Cantt.");
    expect(titleCase("AIZAWL EAST II")).toBe("Aizawl East II");
    expect(titleCase("B.B.M.P(CENTRAL)")).toBe("B.B.M.P(Central)");
    expect(titleCase("BHEL Ranipur")).toBe("BHEL Ranipur");
  });
  it("normalises search text the same way for data and queries", () => {
    expect(normalizeSearch("  Lucknow   CENTRAL ")).toBe("lucknow central");
    expect(normalizeSearch("उत्‍तर")).toBe("उत्तर"); // zero-width joiner from ECI's data
  });
});

describe("prisma/data/seats.json", () => {
  const data = JSON.parse(readFileSync("prisma/data/seats.json", "utf8")) as StateRow[];
  const count = (slug: string) => data.find((s) => s.slug === slug)?.seats.length;

  it("has every legislature and all 4,123 seats", () => {
    expect(data).toHaveLength(31);
    expect(data.reduce((n, s) => n + s.seats.length, 0)).toBe(4123);
    expect([count("up"), count("br"), count("mh"), count("wb"), count("dl"), count("jk")]).toEqual([
      403, 243, 288, 294, 70, 90,
    ]);
  });
  it("numbers each state's seats 1..n with unique slugs", () => {
    for (const s of data) {
      expect(s.seats.map((x) => x.no).sort((a, b) => a - b)).toEqual(s.seats.map((_, i) => i + 1));
      expect(new Set(s.seats.map((x) => x.slug)).size).toBe(s.seats.length);
    }
    expect(new Set(data.map((s) => s.slug)).size).toBe(31);
  });
});
