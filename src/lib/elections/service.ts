import type { z } from "zod";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { HttpError, notFound } from "@/lib/http-error";
import { assertCan, can, type AuthUser } from "@/lib/rbac";
import { canTransition } from "@/lib/elections/status";
import { SEAT_INCLUDE, seatLabel, snapshotOf, toSeatRef } from "@/lib/elections/dto";
import { activeElectionOnSeat } from "@/lib/elections/queries";
import { getSettings } from "@/lib/settings";
import { isValidTimeZone } from "@/lib/time";
import { formatDateTime, slugify } from "@/lib/utils";
import { MIN_CANDIDATES } from "@/lib/constants";
import { appUrl, notifyStaff, sendTemplate } from "@/lib/mail";
import type { electionSchema } from "@/lib/validators";

type ElectionData = z.output<typeof electionSchema>;

/** Picks `base`, or `base-2`, `base-3`… whichever is free. */
export async function uniqueSlug(base: string, excludeId?: string) {
  const root = slugify(base) || "election";
  const taken = new Set(
    (
      await db.election.findMany({
        where: { slug: { startsWith: root }, ...(excludeId ? { id: { not: excludeId } } : {}) },
        select: { slug: true },
      })
    ).map((e) => e.slug),
  );
  if (!taken.has(root)) return root;
  for (let i = 2; ; i++) if (!taken.has(`${root}-${i}`)) return `${root}-${i}`;
}

async function resolveSlug(input: ElectionData, excludeId?: string) {
  if (input.slug) {
    const clash = await db.election.findFirst({
      where: { slug: input.slug, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { id: true },
    });
    if (clash) {
      const msg = "That link is already used by another election. Try a different one.";
      throw new HttpError(409, msg, { fieldErrors: { slug: [msg] } });
    }
    return input.slug;
  }
  return uniqueSlug(input.title, excludeId);
}

async function electionFields(input: ElectionData) {
  if (!isValidTimeZone(input.timezone)) throw new HttpError(400, "Choose a valid time zone.");
  const seat = await db.constituency.findUnique({ where: { id: input.constituencyId }, select: { id: true } });
  if (!seat) {
    throw new HttpError(400, "Choose a seat from the list.", { fieldErrors: { constituencyId: ["Choose a seat"] } });
  }
  return {
    title: input.title,
    description: input.description,
    constituencyId: seat.id,
    bannerUrl: input.bannerUrl || null,
    rules: input.rules || null,
    timezone: input.timezone,
    startAt: input.startAt,
    endAt: input.endAt,
    resultsVisibility: input.resultsVisibility,
  };
}

function candidateFields(c: ElectionData["candidates"][number], sortOrder: number) {
  const links = Object.fromEntries(Object.entries(c.links ?? {}).filter(([, v]) => Boolean(v)));
  return {
    name: c.name,
    photoUrl: c.photoUrl,
    partyName: c.partyName || null,
    partyLogoUrl: c.partyLogoUrl || null,
    partyColor: c.partyColor.toLowerCase(),
    tagline: c.tagline || null,
    bio: c.bio || null,
    manifesto: c.manifesto || null,
    links: links as Prisma.InputJsonValue,
    sortOrder,
  };
}

export async function createElection(user: AuthUser, input: ElectionData, ip?: string) {
  assertCan(can.createElection(user), "Verify your email address before creating campaigns.");
  const slug = await resolveSlug(input);
  const fields = await electionFields(input);
  const { defaultMaxVotesPerIp } = await getSettings();
  const election = await db.$transaction(async (tx) => {
    const created = await tx.election.create({
      data: {
        ...fields,
        slug,
        creatorId: user.id,
        maxVotesPerIp: defaultMaxVotesPerIp,
        candidates: { create: input.candidates.map((c, i) => candidateFields(c, i)) },
      },
      include: { candidates: { orderBy: { sortOrder: "asc" } } },
    });
    await audit(
      {
        actor: user,
        action: "election.create",
        entityType: "Election",
        entityId: created.id,
        metadata: { title: created.title },
        ip,
      },
      tx,
    );
    return created;
  });
  return election;
}

export async function updateElection(user: AuthUser, id: string, input: ElectionData, ip?: string) {
  const existing = await db.election.findUnique({
    where: { id },
    include: { candidates: true, ...SEAT_INCLUDE, _count: { select: { votes: true } } },
  });
  if (!existing) throw notFound("That election");
  assertCan(
    can.editElection(user, { ...existing, voteCount: existing._count.votes }),
    user.role === "ADMIN"
      ? "Elections that already have votes can't be edited."
      : "This campaign is locked while it's in review or after approval.",
  );
  const slug = await resolveSlug(input, id);
  const fields = await electionFields(input);
  const keepIds = new Set(input.candidates.map((c) => c.id).filter(Boolean) as string[]);
  const existingIds = new Set(existing.candidates.map((c) => c.id));

  return db.$transaction(async (tx) => {
    await tx.candidate.deleteMany({ where: { electionId: id, id: { notIn: [...keepIds] } } });
    for (const [i, c] of input.candidates.entries()) {
      const data = candidateFields(c, i);
      if (c.id && existingIds.has(c.id)) await tx.candidate.update({ where: { id: c.id }, data });
      else await tx.candidate.create({ data: { ...data, electionId: id } });
    }
    const updated = await tx.election.update({
      where: { id },
      data: { ...fields, slug },
      include: { candidates: true, ...SEAT_INCLUDE },
    });
    await audit(
      {
        actor: user,
        action: user.role === "ADMIN" && existing.creatorId !== user.id ? "election.admin_edit" : "election.update",
        entityType: "Election",
        entityId: id,
        metadata: { before: snapshotOf(existing), after: snapshotOf(updated) },
        ip,
      },
      tx,
    );
    return updated;
  });
}

/** Problems that block submission; the review step shows the same list. */
export function submissionProblems(
  e: {
    startAt: Date;
    endAt: Date;
    candidates: { name: string; photoUrl: string }[];
  },
  now = new Date(),
): string[] {
  const problems: string[] = [];
  if (e.candidates.length < MIN_CANDIDATES) problems.push(`Add at least ${MIN_CANDIDATES} candidates.`);
  if (e.candidates.some((c) => !c.photoUrl)) problems.push("Every candidate needs a photo.");
  if (e.endAt.getTime() <= now.getTime() + 10 * 60_000)
    problems.push("The end time must be at least 10 minutes from now.");
  if (e.endAt.getTime() <= e.startAt.getTime()) problems.push("The election must end after it starts.");
  return problems;
}

export async function submitElection(user: AuthUser, id: string, ip?: string) {
  const election = await db.election.findUnique({
    where: { id },
    include: { candidates: true, creator: true, ...SEAT_INCLUDE },
  });
  if (!election) throw notFound("That election");
  // Ownership first (so outsiders learn nothing about status), then whether the status allows submitting.
  assertCan(user.role === "CREATOR" && user.id === election.creatorId, "Only the organiser can submit this campaign.");
  if (!canTransition(election.status, "PENDING_REVIEW", "CREATOR")) {
    throw new HttpError(409, "This campaign has already been submitted.");
  }
  assertCan(can.submitElection(user, election), "Confirm your email before submitting.");
  const problems = submissionProblems(election);
  if (problems.length) throw new HttpError(400, problems[0]!, { fieldErrors: { _form: problems } });
  // Only one election per seat can be upcoming or live, so there's no point queueing a second one.
  const busy = await activeElectionOnSeat(election.constituencyId, id);
  if (busy) {
    const seat = seatLabel(toSeatRef(election.constituency));
    throw new HttpError(
      409,
      `${seat} already has an election ("${busy.title}") until ${formatDateTime(busy.endAt, busy.timezone)}. Submit yours after it closes.`,
      { code: "SEAT_BUSY" },
    );
  }

  await db.$transaction(async (tx) => {
    const version = (await tx.electionRevision.count({ where: { electionId: id } })) + 1;
    await tx.electionRevision.create({
      data: { electionId: id, version, snapshot: snapshotOf(election) as Prisma.InputJsonValue },
    });
    // conditional update: a double-click or a second tab can't submit twice
    const res = await tx.election.updateMany({
      where: { id, status: election.status },
      data: { status: "PENDING_REVIEW", submittedAt: new Date() },
    });
    if (res.count !== 1) throw new HttpError(409, "This campaign has already been submitted.");
    await audit(
      {
        actor: user,
        action: "election.submit",
        entityType: "Election",
        entityId: id,
        metadata: { before: { status: election.status }, after: { status: "PENDING_REVIEW" }, version },
        ip,
      },
      tx,
    );
  });

  await sendTemplate("campaign_submitted", election.creator.email, {
    name: election.creator.name,
    title: election.title,
    dashboardUrl: appUrl(`/dashboard/elections/${id}`),
  });
  await notifyStaff("campaign_submitted_staff", {
    title: election.title,
    creatorName: election.creator.name,
    reviewUrl: appUrl(`/staff/queue/${id}`),
  });
}

export async function deleteElection(user: AuthUser, id: string, ip?: string) {
  const election = await db.election.findUnique({ where: { id }, include: { _count: { select: { votes: true } } } });
  if (!election) throw notFound("That election");
  assertCan(can.deleteElection(user, election), "Only drafts can be deleted.");
  await db.$transaction(async (tx) => {
    await tx.election.delete({ where: { id } });
    await audit(
      {
        actor: user,
        action: "election.delete",
        entityType: "Election",
        entityId: id,
        metadata: { before: { title: election.title, status: election.status, votes: election._count.votes } },
        ip,
      },
      tx,
    );
  });
}
