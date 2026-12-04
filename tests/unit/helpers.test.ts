import { afterEach, describe, expect, it } from "vitest";
import { csvCell } from "@/lib/audit-query";
import { diffSnapshots } from "@/lib/elections/diff";
import type { ElectionSnapshot } from "@/lib/elections/dto";
import { buildRows } from "@/lib/elections/results";
import { sanitizeEmailHtml } from "@/lib/mail/template-html";
import { clientIp, normalizeIp } from "@/lib/request";
import { readableOn } from "@/lib/utils";

describe("client IP", () => {
  const prev = process.env.TRUST_PROXY;
  afterEach(() => {
    process.env.TRUST_PROXY = prev;
  });
  const h = (xff?: string) => new Headers(xff ? { "x-forwarded-for": xff } : {});

  it("normalises IPv4-mapped IPv6 and buckets IPv6 to /64", () => {
    expect(normalizeIp("::ffff:203.0.113.9")).toBe("203.0.113.9");
    expect(normalizeIp("2001:db8:abcd:12::1")).toBe("2001:0db8:abcd:0012::/64");
    expect(normalizeIp("2001:db8:abcd:12:ffff::9")).toBe(normalizeIp("2001:db8:abcd:12::1"));
  });

  it("uses the socket address (first entry) unless TRUST_PROXY is on", () => {
    process.env.TRUST_PROXY = "false";
    expect(clientIp(h("198.51.100.7"))).toBe("198.51.100.7");
    expect(clientIp(h())).toBe("unknown");
  });

  it("uses the address our own proxy saw (right-most) when TRUST_PROXY=true", () => {
    process.env.TRUST_PROXY = "true";
    // a client can prepend anything; only the last hop is trustworthy
    expect(clientIp(h("1.2.3.4, 198.51.100.7"))).toBe("198.51.100.7");
  });
});

describe("CSV export cells", () => {
  it("neutralises spreadsheet formulas", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@cmd")).toBe("'@cmd");
  });
  it("quotes commas, quotes and newlines (RFC 4180)", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
  });
  it("serialises empty values and objects", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell({ a: 1 })).toBe('"{""a"":1}"');
  });
});

describe("results", () => {
  const cand = (id: string) => ({ id, name: id.toUpperCase(), partyName: null, partyColor: "#000000", photoUrl: "" });
  const cands = [cand("a"), cand("b"), cand("c")];

  it("computes totals and 1-decimal percentages in ballot order", () => {
    const { rows, total, leaders } = buildRows(
      cands,
      new Map([
        ["a", 1],
        ["b", 2],
      ]),
    );
    expect(total).toBe(3);
    expect(rows.map((r) => [r.id, r.votes, r.pct])).toEqual([
      ["a", 1, 33.3],
      ["b", 2, 66.7],
      ["c", 0, 0],
    ]);
    expect(leaders).toEqual(["b"]);
  });
  it("shares the lead on a tie and has no leader with zero votes", () => {
    expect(
      buildRows(
        cands,
        new Map([
          ["a", 4],
          ["c", 4],
        ]),
      ).leaders,
    ).toEqual(["a", "c"]);
    expect(buildRows(cands, new Map()).leaders).toEqual([]);
  });
});

describe("revision diff", () => {
  const snap = (over: Partial<ElectionSnapshot> = {}): ElectionSnapshot => ({
    title: "Captain",
    slug: "captain",
    description: "Pick the captain.",
    constituencyId: "seat-1",
    seat: "Lucknow Central, Uttar Pradesh",
    bannerUrl: null,
    rules: null,
    timezone: "UTC",
    startAt: "2026-06-01T10:00:00.000Z",
    endAt: "2026-06-02T10:00:00.000Z",
    resultsVisibility: "AFTER_CLOSE",
    candidates: [
      {
        id: "1",
        name: "Ann",
        photoUrl: "/u/a.webp",
        partyName: null,
        partyLogoUrl: null,
        partyColor: "#111111",
        tagline: null,
        bio: "x",
        manifesto: null,
        links: {},
      },
      {
        id: "2",
        name: "Ben",
        photoUrl: "/u/b.webp",
        partyName: null,
        partyLogoUrl: null,
        partyColor: "#222222",
        tagline: null,
        bio: "y",
        manifesto: null,
        links: {},
      },
    ],
    ...over,
  });

  it("reports nothing for identical revisions", () => expect(diffSnapshots(snap(), snap())).toEqual([]));

  it("lists field, candidate and order changes", () => {
    const prev = snap();
    const [ann, ben] = prev.candidates;
    const next = snap({
      title: "Club captain",
      candidates: [{ ...ben!, bio: "new bio" }, ann!, { ...ann!, id: "3", name: "Cat" }],
    });
    expect(diffSnapshots(prev, next)).toEqual([
      "Title changed",
      "Ben: bio updated",
      "Added Cat",
      "Candidate order changed",
    ]);
    expect(diffSnapshots(prev, snap({ candidates: [ann!] }))).toEqual(["Removed Ben"]);
  });
});

describe("email template sanitiser", () => {
  it("strips scripts, event handlers and javascript: links but keeps inline styles and variables", () => {
    const out = sanitizeEmailHtml(
      '<p style="color:red" onclick="x()">Hi {{name}}</p><script>alert(1)</script><a href="javascript:alert(1)">x</a><a href="{{publicUrl}}">open</a>',
    );
    expect(out).not.toMatch(/script|onclick|javascript:/i);
    expect(out).toContain('style="color:red"');
    expect(out).toContain('href="{{publicUrl}}"');
  });
});

describe("readableOn (text colour on party colours)", () => {
  it("picks white on dark colours and ink on light ones", () => {
    expect(readableOn("#16123a")).toBe("#ffffff");
    expect(readableOn("#6b3bff")).toBe("#ffffff");
    expect(readableOn("#ffd84d")).toBe("#16123a");
    expect(readableOn("#ffffff")).toBe("#16123a");
    expect(readableOn("not-a-colour")).toBe("#ffffff");
  });
});
