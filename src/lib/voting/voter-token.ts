import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

function secret() {
  const s = process.env.VOTER_COOKIE_SECRET;
  if (!s || s.length < 32) throw new Error("VOTER_COOKIE_SECRET must be set (32+ chars)");
  return s;
}

function sign(id: string) {
  return createHmac("sha256", secret()).update(id).digest("base64url");
}

/** `<uuid>.<hmac>` — the anonymous, signed voter cookie value. */
export function issueVoterToken(): string {
  const id = randomUUID();
  return `${id}.${sign(id)}`;
}

/** Returns the voter id when the signature is valid, otherwise null. */
export function verifyVoterToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const id = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(sign(id));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return id;
}
