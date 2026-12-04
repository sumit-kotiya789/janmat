import type { z } from "zod";
import { db } from "@/lib/db";
import { HttpError, notFound } from "@/lib/http-error";
import { isUniqueViolation } from "@/lib/http";
import { effectiveStatus } from "@/lib/elections/status";
import { FREEZE_SELECT, FROZEN_MESSAGE, isFrozen } from "@/lib/seats/freeze";
import { getSettings } from "@/lib/settings";
import { enforceRateLimit } from "@/lib/rate-limit";
import type { voteSchema } from "@/lib/validators";
import { verifyFormToken } from "@/lib/voting/form-token";
import { cookieFingerprintIpStrategy, type VoterIdentity, type VoterVerificationStrategy } from "@/lib/voting/strategy";

export type VoteInput = z.infer<typeof voteSchema>;
export type VoteRequest = { voterToken: string | undefined; ip: string };

export const ALREADY_VOTED =
  "You've already voted in this election from this browser or device. Everyone gets one vote.";
const ipLimitMessage = (n: number) =>
  n === 1
    ? "Someone on this network has already voted. To keep things fair, this election allows one vote per network."
    : `This network has reached its limit of ${n} votes for this election.`;

/**
 * Casts one immutable vote. Duplicate checks run first for a friendly answer, but the database's
 * unique constraints (electionId+cookieHash / +fingerprintHash / +ipHash+ipSlot) are what make
 * concurrent double-votes impossible.
 */
export async function castVote(
  input: VoteInput,
  req: VoteRequest,
  strategy: VoterVerificationStrategy = cookieFingerprintIpStrategy,
  now = new Date(),
) {
  // Bots fill every field; people never see this one.
  if (input.website) throw new HttpError(400, "We couldn't record that vote. Reload the page and try again.");

  const ballot = verifyFormToken(input.formToken, now.getTime());
  if (!ballot)
    throw new HttpError(400, "This ballot has expired. Reload the page to vote.", { code: "BALLOT_EXPIRED" });

  const { minSecondsOnPage } = await getSettings();
  if (now.getTime() - ballot.issuedAt < minSecondsOnPage * 1000) {
    throw new HttpError(429, "That was quick! Take a moment with the candidates, then cast your vote.", {
      code: "TOO_FAST",
    });
  }

  await enforceRateLimit(`vote:${req.ip}`, 30, 10 * 60_000, "Too many voting attempts from this network. Try later.");

  const election = await db.election.findUnique({
    where: { id: ballot.electionId },
    select: {
      id: true,
      status: true,
      startAt: true,
      endAt: true,
      maxVotesPerIp: true,
      constituency: { select: { state: { select: FREEZE_SELECT } } },
      candidates: { where: { id: input.candidateId }, select: { id: true } },
    },
  });
  if (!election) throw notFound("That election");
  const status = effectiveStatus(election, now);
  if (status === "APPROVED") throw new HttpError(409, "Voting hasn't opened yet.", { code: "NOT_OPEN" });
  if (status === "CLOSED") throw new HttpError(409, "Voting has closed for this election.", { code: "CLOSED" });
  if (status !== "LIVE") throw notFound("That election");
  if (isFrozen(election.constituency.state, now)) throw new HttpError(409, FROZEN_MESSAGE, { code: "FROZEN" });
  if (!election.candidates.length) throw new HttpError(400, "That candidate isn't on this ballot.");

  const id = await strategy.identify({
    electionId: election.id,
    voterToken: req.voterToken,
    fingerprint: input.fingerprint,
    ip: req.ip,
  });

  // A unique violation means we lost a race: re-check to report the right reason (or take the next IP slot).
  for (let attempt = 0; attempt < 3; attempt++) {
    const slot = await nextIpSlot(election.id, id);
    if (slot >= election.maxVotesPerIp) {
      throw new HttpError(409, ipLimitMessage(election.maxVotesPerIp), { code: "IP_LIMIT" });
    }
    try {
      await db.vote.create({
        data: { electionId: election.id, candidateId: input.candidateId, ...id, ipSlot: slot },
      });
      return { ok: true as const };
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  throw new HttpError(409, ALREADY_VOTED, { code: "ALREADY_VOTED" });
}

/** Throws if this browser/device already voted; otherwise returns the next free per-network slot. */
async function nextIpSlot(electionId: string, id: VoterIdentity) {
  const dup = await db.vote.findFirst({
    where: { electionId, OR: [{ cookieHash: id.cookieHash }, { fingerprintHash: id.fingerprintHash }] },
    select: { id: true },
  });
  if (dup) throw new HttpError(409, ALREADY_VOTED, { code: "ALREADY_VOTED" });
  return db.vote.count({ where: { electionId, ipHash: id.ipHash } });
}

/** Whether the browser holding this voter cookie has voted (used to show "already voted" on load). */
export async function hasVoted(electionId: string, voterToken: string | undefined) {
  if (!voterToken) return false;
  try {
    const { cookieHash } = await cookieFingerprintIpStrategy.identify({
      electionId,
      voterToken,
      fingerprint: "-",
      ip: "-",
    });
    return Boolean(await db.vote.findFirst({ where: { electionId, cookieHash }, select: { id: true } }));
  } catch {
    return false;
  }
}
