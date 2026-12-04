// Voting integrity against the real Postgres (docker compose up -d). Each test builds its own
// election, so tests are independent and leave nothing behind.
import { randomInt, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { castVote, hasVoted, type VoteInput } from "@/lib/voting/service";
import { issueFormToken } from "@/lib/voting/form-token";
import { issueVoterToken } from "@/lib/voting/voter-token";
import { testState } from "./fixtures";

const HOUR = 3_600_000;
let creatorId: string;
const created: string[] = [];
let fx: Awaited<ReturnType<typeof testState>>;

beforeAll(async () => {
  fx = await testState();
  const u = await db.user.create({
    data: { name: "Vitest Organiser", email: `vitest-${randomUUID()}@example.com`, role: "CREATOR" },
  });
  creatorId = u.id;
});

afterAll(async () => {
  await db.election.deleteMany({ where: { id: { in: created } } });
  await fx.cleanup();
  await db.user.delete({ where: { id: creatorId } });
  await db.$disconnect();
});

async function election(
  over: { status?: "LIVE" | "APPROVED" | "SUSPENDED"; startAt?: Date; endAt?: Date; maxVotesPerIp?: number } = {},
) {
  const now = Date.now();
  const e = await db.election.create({
    data: {
      creatorId,
      slug: `vitest-${randomUUID()}`,
      title: "Vitest election",
      description: "Created by the integration tests.",
      constituencyId: (await fx.seat()).id,
      status: over.status ?? "LIVE",
      startAt: over.startAt ?? new Date(now - HOUR),
      endAt: over.endAt ?? new Date(now + HOUR),
      maxVotesPerIp: over.maxVotesPerIp ?? 1,
      candidates: {
        create: [
          { name: "Ann", photoUrl: "/uploads/a.webp", sortOrder: 0 },
          { name: "Ben", photoUrl: "/uploads/b.webp", sortOrder: 1 },
        ],
      },
    },
    include: { candidates: { orderBy: { sortOrder: "asc" } } },
  });
  created.push(e.id);
  return { id: e.id, ann: e.candidates[0]!.id, ben: e.candidates[1]!.id };
}

/** A fresh voter: own cookie, fingerprint and (unless given) network. */
const voter = (ip = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`) => ({
  voterToken: issueVoterToken(),
  fingerprint: randomUUID(),
  ip,
});
type Voter = ReturnType<typeof voter>;

const ballot = (electionId: string, candidateId: string, v: Voter, over: Partial<VoteInput> = {}): VoteInput => ({
  candidateId,
  fingerprint: v.fingerprint,
  formToken: issueFormToken(electionId, Date.now() - 10_000), // page opened 10 s ago
  website: "",
  ...over,
});
const vote = (e: { id: string; ann: string }, v: Voter, over: Partial<VoteInput> = {}) =>
  castVote(ballot(e.id, e.ann, v, over), { voterToken: v.voterToken, ip: v.ip });

const rejects = (p: Promise<unknown>, status: number, code?: string) =>
  expect(p).rejects.toMatchObject({ status, ...(code ? { extra: { code } } : {}) });

describe("casting a vote", () => {
  it("records one vote and stores only salted hashes", async () => {
    const e = await election();
    const v = voter();
    await expect(vote(e, v)).resolves.toEqual({ ok: true });

    const rows = await db.vote.findMany({ where: { electionId: e.id } });
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    for (const h of [row.cookieHash, row.fingerprintHash, row.ipHash]) expect(h).toMatch(/^[0-9a-f]{64}$/);
    const stored = JSON.stringify(row);
    expect(stored).not.toContain(v.ip);
    expect(stored).not.toContain(v.fingerprint);
    expect(stored).not.toContain(v.voterToken.split(".")[0]);
    expect(await hasVoted(e.id, v.voterToken)).toBe(true);
    expect(await hasVoted(e.id, issueVoterToken())).toBe(false);
  });

  it("scopes hashes per election, so one voter can't be linked across elections", async () => {
    const [a, b] = [await election(), await election()];
    const v = voter();
    await vote(a, v);
    await vote(b, v);
    const [va, vb] = await Promise.all([a, b].map((e) => db.vote.findFirstOrThrow({ where: { electionId: e.id } })));
    expect(va.cookieHash).not.toBe(vb.cookieHash);
    expect(va.fingerprintHash).not.toBe(vb.fingerprintHash);
    expect(va.ipHash).not.toBe(vb.ipHash);
  });
});

describe("duplicate protection", () => {
  it("blocks the same voter cookie (new fingerprint, new network)", async () => {
    const e = await election();
    const v = voter();
    await vote(e, v);
    await rejects(vote(e, { ...v, fingerprint: randomUUID(), ip: voter().ip }), 409, "ALREADY_VOTED");
  });

  it("blocks the same fingerprint (cleared cookies, new network)", async () => {
    const e = await election();
    const v = voter();
    await vote(e, v);
    await rejects(vote(e, { ...v, voterToken: issueVoterToken(), ip: voter().ip }), 409, "ALREADY_VOTED");
  });

  it("blocks a second voter on the same network when maxVotesPerIp is 1", async () => {
    const e = await election();
    const first = voter();
    await vote(e, first);
    await rejects(vote(e, voter(first.ip)), 409, "IP_LIMIT");
  });

  it("allows exactly maxVotesPerIp voters per network", async () => {
    const e = await election({ maxVotesPerIp: 2 });
    const ip = voter().ip;
    await vote(e, voter(ip));
    await vote(e, voter(ip));
    await rejects(vote(e, voter(ip)), 409, "IP_LIMIT");
    const slots = await db.vote.findMany({ where: { electionId: e.id }, select: { ipSlot: true } });
    expect(slots.map((s) => s.ipSlot).sort()).toEqual([0, 1]);
  });

  it("requires a valid signed voter cookie", async () => {
    const e = await election();
    await rejects(vote(e, { ...voter(), voterToken: "" }), 403, "NO_VOTER_COOKIE");
    await rejects(vote(e, { ...voter(), voterToken: `${randomUUID()}.forged` }), 403, "NO_VOTER_COOKIE");
  });
});

describe("races (the database is the last line of defence)", () => {
  it("double-clicking from one browser records exactly one vote", async () => {
    const e = await election();
    const v = voter();
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => vote(e, v)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results.filter((r) => r.status === "rejected")) {
      expect((r as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
    }
    expect(await db.vote.count({ where: { electionId: e.id } })).toBe(1);
  });

  it("concurrent voters on one network never exceed the per-network limit", async () => {
    const e = await election({ maxVotesPerIp: 2 });
    const ip = voter().ip;
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => vote(e, voter(ip))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    expect(await db.vote.count({ where: { electionId: e.id } })).toBe(2);
  });
});

describe("election state and ballot checks", () => {
  it("rejects votes after the end time even before the scheduler closes it", async () => {
    const e = await election({ startAt: new Date(Date.now() - 2 * HOUR), endAt: new Date(Date.now() - 1000) });
    await rejects(vote(e, voter()), 409, "CLOSED");
  });

  it("rejects votes before the start time", async () => {
    const e = await election({
      status: "APPROVED",
      startAt: new Date(Date.now() + HOUR),
      endAt: new Date(Date.now() + 2 * HOUR),
    });
    await rejects(vote(e, voter()), 409, "NOT_OPEN");
  });

  it("hides suspended elections", async () => {
    const e = await election({ status: "SUSPENDED" });
    await rejects(vote(e, voter()), 404);
  });

  it("rejects bots: honeypot filled, or submitted faster than a person reads", async () => {
    const e = await election();
    await rejects(vote(e, voter(), { website: "https://spam.example" }), 400);
    await rejects(vote(e, voter(), { formToken: issueFormToken(e.id, Date.now()) }), 429, "TOO_FAST");
  });

  it("rejects tampered ballots and candidates from another election", async () => {
    const e = await election();
    const other = await election();
    const token = issueFormToken(e.id, Date.now() - 10_000);
    await rejects(
      vote(e, voter(), { formToken: `${other.id}.${token.split(".").slice(1).join(".")}` }),
      400,
      "BALLOT_EXPIRED",
    );
    await rejects(castVote(ballot(e.id, other.ann, voter()), { voterToken: issueVoterToken(), ip: voter().ip }), 400);
    expect(await db.vote.count({ where: { electionId: { in: [e.id, other.id] } } })).toBe(0);
  });
});

describe("immutability", () => {
  it("refuses to change a recorded vote, even with direct SQL", async () => {
    const e = await election();
    await vote(e, voter());
    await expect(
      db.$executeRaw`update "Vote" set "candidateId" = ${e.ben} where "electionId" = ${e.id}`,
    ).rejects.toThrow(/immutable/i);
    const row = await db.vote.findFirstOrThrow({ where: { electionId: e.id } });
    expect(row.candidateId).toBe(e.ann);
  });
});
