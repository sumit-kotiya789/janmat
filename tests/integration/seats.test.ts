// Seats against the real Postgres: one active election per seat (enforced by the database), no
// submitting into a busy seat, and the election-law freeze hiding results and refusing votes.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { AuthUser } from "@/lib/rbac";
import { reviewElection } from "@/lib/elections/review";
import { submitElection } from "@/lib/elections/service";
import { activeElectionOnSeat } from "@/lib/elections/queries";
import { getPublicResults } from "@/lib/elections/results";
import { castVote } from "@/lib/voting/service";
import { issueFormToken } from "@/lib/voting/form-token";
import { issueVoterToken } from "@/lib/voting/voter-token";
import { testState } from "./fixtures";

const HOUR = 3_600_000;
let fx: Awaited<ReturnType<typeof testState>>;
let creator: AuthUser;
let staff: AuthUser;

beforeAll(async () => {
  fx = await testState();
  const mk = (role: "CREATOR" | "STAFF") =>
    db.user.create({
      data: { name: `Vitest ${role}`, email: `vitest-${randomUUID()}@example.com`, role, emailVerifiedAt: new Date() },
    });
  const [c, s] = await Promise.all([mk("CREATOR"), mk("STAFF")]);
  creator = { id: c.id, name: c.name, email: c.email, role: "CREATOR", emailVerified: true };
  staff = { id: s.id, name: s.name, email: s.email, role: "STAFF", emailVerified: true };
});

afterAll(async () => {
  await fx.cleanup();
  await db.user.deleteMany({ where: { id: { in: [creator.id, staff.id] } } });
  await db.$disconnect();
});

async function election(
  constituencyId: string,
  status: "DRAFT" | "PENDING_REVIEW" | "LIVE",
  over: { startAt?: Date; endAt?: Date } = {},
) {
  const now = Date.now();
  const e = await db.election.create({
    data: {
      creatorId: creator.id,
      constituencyId,
      slug: `vitest-${randomUUID()}`,
      title: "Vitest seat poll",
      description: "Created by the integration tests.",
      status,
      startAt: over.startAt ?? new Date(now - HOUR),
      endAt: over.endAt ?? new Date(now + 2 * HOUR),
      maxVotesPerIp: 50,
      candidates: {
        create: [
          { name: "Ann", photoUrl: "/uploads/a.webp", sortOrder: 0 },
          { name: "Ben", photoUrl: "/uploads/b.webp", sortOrder: 1 },
        ],
      },
    },
    include: { candidates: { orderBy: { sortOrder: "asc" } } },
  });
  return { id: e.id, slug: e.slug, ann: e.candidates[0]!.id };
}

const voteFor = (e: { id: string; ann: string }) =>
  castVote(
    {
      candidateId: e.ann,
      fingerprint: randomUUID(),
      formToken: issueFormToken(e.id, Date.now() - 10_000),
      website: "",
    },
    { voterToken: issueVoterToken(), ip: `10.9.${Math.floor(Math.random() * 255)}.1` },
  );

describe("one active election per seat", () => {
  it("lets exactly one of several simultaneous approvals through", async () => {
    const seat = await fx.seat();
    const pending = await Promise.all([1, 2, 3].map(() => election(seat.id, "PENDING_REVIEW")));
    const results = await Promise.allSettled(
      pending.map((e) => reviewElection(staff, e.id, { action: "APPROVE", comment: "", candidateFlags: [] })),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results.filter((r) => r.status === "rejected")) {
      expect((r as PromiseRejectedResult).reason).toMatchObject({ status: 409, extra: { code: "SEAT_BUSY" } });
    }
    const approved = await db.election.count({ where: { constituencyId: seat.id, status: "APPROVED" } });
    expect(approved).toBe(1);
  });

  it("refuses a submission while the seat has a live election", async () => {
    const seat = await fx.seat();
    await election(seat.id, "LIVE");
    const draft = await election(seat.id, "DRAFT");
    await expect(submitElection(creator, draft.id)).rejects.toMatchObject({
      status: 409,
      extra: { code: "SEAT_BUSY" },
    });
  });

  it("frees the seat as soon as the election's end time passes", async () => {
    const seat = await fx.seat();
    // stored as LIVE because the scheduler hasn't run yet, but already over by the clock
    await election(seat.id, "LIVE", { startAt: new Date(Date.now() - 2 * HOUR), endAt: new Date(Date.now() - 1000) });
    expect(await activeElectionOnSeat(seat.id)).toBeNull();
  });
});

describe("election-law freeze", () => {
  it("refuses votes and hides every count while the state is frozen, then restores them", async () => {
    const seat = await fx.seat();
    const e = await election(seat.id, "LIVE");
    await db.election.update({ where: { id: e.id }, data: { resultsVisibility: "LIVE" } });
    await expect(voteFor(e)).resolves.toEqual({ ok: true });

    const until = new Date(Date.now() + HOUR);
    await db.state.update({
      where: { id: fx.state.id },
      data: { frozenFrom: new Date(Date.now() - 1000), frozenUntil: until },
    });
    await expect(voteFor(e)).rejects.toMatchObject({ status: 409, extra: { code: "FROZEN" } });
    const frozen = await getPublicResults(e.slug);
    expect(frozen).toMatchObject({ visible: false, totalVotes: 0, rows: [], frozenUntil: until.toISOString() });

    await db.state.update({ where: { id: fx.state.id }, data: { frozenFrom: null, frozenUntil: null } });
    await expect(voteFor(e)).resolves.toEqual({ ok: true });
    const open = await getPublicResults(e.slug);
    expect(open).toMatchObject({ visible: true, totalVotes: 2, frozenUntil: null });
  });
});
