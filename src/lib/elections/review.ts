import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError, notFound } from "@/lib/http-error";
import { isUniqueViolation } from "@/lib/http";
import { SEAT_BUSY_MESSAGE } from "@/lib/elections/status";
import { assertCan, can, type AuthUser } from "@/lib/rbac";
import { canTransition } from "@/lib/elections/status";
import { appUrl, sendTemplate } from "@/lib/mail";
import { formatDateTime } from "@/lib/utils";
import type { reviewSchema } from "@/lib/validators";
import type { CandidateFlag } from "@/lib/elections/dto";

export type ReviewInput = z.infer<typeof reviewSchema>;

const OUTCOME = { APPROVE: "APPROVED", REJECT: "REJECTED", REQUEST_CHANGES: "CHANGES_REQUESTED" } as const;
const TAKEN = "This campaign isn't waiting for review any more. Someone may have just decided it.";

/** Records a reviewer's decision on a PENDING_REVIEW election, then emails the organiser. */
export async function reviewElection(user: AuthUser, id: string, input: ReviewInput, ip?: string) {
  assertCan(can.review(user), "Only reviewers can do that.");
  const election = await db.election.findUnique({
    where: { id },
    include: {
      candidates: { select: { id: true, name: true } },
      creator: { select: { name: true, email: true } },
    },
  });
  if (!election) throw notFound("That election");
  const to = OUTCOME[input.action];
  if (!canTransition(election.status, to, user.role)) throw new HttpError(409, TAKEN);
  if (input.action === "APPROVE" && election.endAt <= new Date()) {
    throw new HttpError(409, "Voting would already be over. Request new dates instead of approving.");
  }

  // Flags may only point at this election's candidates; keep the name so feedback survives later edits.
  const names = new Map(election.candidates.map((c) => [c.id, c.name]));
  const flags: CandidateFlag[] = input.candidateFlags
    .filter((f) => names.has(f.candidateId))
    .map((f) => ({ ...f, candidateName: names.get(f.candidateId) }));
  const comment = input.comment || null;

  await db
    .$transaction(async (tx) => {
      // Conditional update: two reviewers deciding at once can't both win.
      const res = await tx.election.updateMany({
        where: { id, status: "PENDING_REVIEW" },
        data: { status: to, reviewedById: user.id, reviewedAt: new Date() },
      });
      if (res.count !== 1) throw new HttpError(409, TAKEN);
      await tx.reviewAction.create({
        data: {
          electionId: id,
          reviewerId: user.id,
          action: input.action,
          comment,
          candidateFlags: flags.length ? (flags as Prisma.InputJsonValue) : undefined,
        },
      });
      await audit(
        {
          actor: user,
          action: `election.review.${input.action.toLowerCase()}`,
          entityType: "Election",
          entityId: id,
          metadata: { before: { status: election.status }, after: { status: to }, comment, flags },
          ip,
        },
        tx,
      );
    })
    .catch((err) => {
      // The one-active-election-per-seat index: another election on this seat was approved first.
      if (isUniqueViolation(err)) throw new HttpError(409, SEAT_BUSY_MESSAGE, { code: "SEAT_BUSY" });
      throw err;
    });

  const { email, name } = election.creator;
  const title = election.title;
  if (input.action === "APPROVE") {
    await sendTemplate("campaign_approved", email, {
      name,
      title,
      startsAt: formatDateTime(election.startAt, election.timezone),
      publicUrl: appUrl(`/elections/${election.slug}`),
      dashboardUrl: appUrl(`/dashboard/elections/${id}`),
    });
  } else if (input.action === "REJECT") {
    await sendTemplate("campaign_rejected", email, {
      name,
      title,
      reason: withFlags(input.comment, flags),
      dashboardUrl: appUrl(`/dashboard/elections/${id}/edit`),
    });
  } else {
    await sendTemplate("changes_requested", email, {
      name,
      title,
      comment: withFlags(input.comment, flags),
      editUrl: appUrl(`/dashboard/elections/${id}/edit`),
    });
  }
  return { status: to };
}

/** Plain-text comment plus one line per candidate flag (templates escape it). */
function withFlags(comment: string, flags: CandidateFlag[]) {
  const lines = flags.map((f) => `• ${f.candidateName} (${f.field === "photo" ? "photo" : "text"}): ${f.note}`);
  return [comment, ...lines].filter(Boolean).join("\n");
}
