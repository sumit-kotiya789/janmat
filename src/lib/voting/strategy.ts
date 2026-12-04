import { saltedHash } from "@/lib/crypto";
import { HttpError } from "@/lib/http-error";
import { verifyVoterToken } from "@/lib/voting/voter-token";

/** Everything a strategy may look at to recognise a returning voter. Raw values never reach the database. */
export type VoterContext = {
  electionId: string;
  /** signed voter_token cookie value */
  voterToken: string | undefined;
  /** FingerprintJS visitorId sent by the browser */
  fingerprint: string;
  /** client IP, already normalised (IPv6 bucketed to /64) */
  ip: string;
};

/** Salted, election-scoped hashes. Each is unique per election in the Vote table. */
export type VoterIdentity = { cookieHash: string; fingerprintHash: string; ipHash: string };

/**
 * How the platform decides "this is the same voter". Swap the implementation to raise the bar,
 * e.g. an email-OTP strategy that derives cookieHash from a verified address (see README).
 */
export interface VoterVerificationStrategy {
  readonly name: string;
  identify(ctx: VoterContext): VoterIdentity | Promise<VoterIdentity>;
}

/**
 * Option A: anonymous cookie + browser fingerprint + network address.
 * Hashes are scoped to the election, so the same person can't be linked across elections from the DB.
 */
export const cookieFingerprintIpStrategy: VoterVerificationStrategy = {
  name: "cookie+fingerprint+ip",
  identify({ electionId, voterToken, fingerprint, ip }) {
    const voterId = verifyVoterToken(voterToken);
    if (!voterId) {
      throw new HttpError(403, "Your browser didn't keep our voting cookie. Allow cookies for this site and reload.", {
        code: "NO_VOTER_COOKIE",
      });
    }
    return {
      cookieHash: saltedHash(`vote-cookie:${electionId}`, voterId),
      fingerprintHash: saltedHash(`vote-fp:${electionId}`, fingerprint),
      ipHash: saltedHash(`vote-ip:${electionId}`, ip),
    };
  },
};
