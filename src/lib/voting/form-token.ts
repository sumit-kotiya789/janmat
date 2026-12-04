import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function sign(payload: string) {
  const secret = process.env.VOTER_COOKIE_SECRET;
  if (!secret || secret.length < 32) throw new Error("VOTER_COOKIE_SECRET must be set (32+ chars)");
  return createHmac("sha256", secret).update(`ballot:${payload}`).digest("base64url");
}

/** Signed `<electionId>.<issuedAtMs>.<hmac>` embedded in the ballot; proves when the page was rendered. */
export function issueFormToken(electionId: string, now = Date.now()): string {
  const payload = `${electionId}.${now}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyFormToken(token: string, now = Date.now()): { electionId: string; issuedAt: number } | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [electionId, ts, mac] = parts as [string, string, string];
  const expected = Buffer.from(sign(`${electionId}.${ts}`));
  const given = Buffer.from(mac);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const issuedAt = Number(ts);
  if (!Number.isSafeInteger(issuedAt) || issuedAt > now + 60_000 || now - issuedAt > MAX_AGE_MS) return null;
  return { electionId, issuedAt };
}
