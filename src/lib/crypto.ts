import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

function salt() {
  const s = process.env.HASH_SALT;
  if (!s || s.length < 16) throw new Error("HASH_SALT must be set (16+ chars)");
  return s;
}

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/**
 * Salted (keyed) SHA-256: HMAC-SHA256 keyed with HASH_SALT over `scope:value`.
 * The scope keeps hashes from different contexts (e.g. two elections) unlinkable.
 */
export const saltedHash = (scope: string, value: string) =>
  createHmac("sha256", salt()).update(`${scope}:${value}`).digest("hex");

export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

export const randomOtp = () => randomInt(0, 1_000_000).toString().padStart(6, "0");

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
