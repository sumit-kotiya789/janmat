import { db } from "@/lib/db";
import { randomOtp, randomToken, safeEqual, saltedHash, sha256 } from "@/lib/crypto";
import { HttpError } from "@/lib/http-error";

export const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
export const RESET_TTL_MS = 60 * 60 * 1000;
export const INVITE_TTL_MS = 72 * 60 * 60 * 1000;
export const MAX_OTP_ATTEMPTS = 5;

export type TokenState = "ok" | "missing" | "used" | "expired" | "locked";

/** Pure check shared by every single-use token. */
export function tokenState(
  rec: { expiresAt: Date; usedAt: Date | null; attempts?: number } | null | undefined,
  now: Date = new Date(),
): TokenState {
  if (!rec) return "missing";
  if (rec.usedAt) return "used";
  if (rec.expiresAt.getTime() <= now.getTime()) return "expired";
  if ((rec.attempts ?? 0) >= MAX_OTP_ATTEMPTS) return "locked";
  return "ok";
}

// Tokens carry 256 bits of entropy, so a plain SHA-256 is enough to make a DB leak useless.
export const hashToken = (token: string) => sha256(token);
// OTPs only have 10^6 values, so they are keyed with the server salt and bound to the user.
export const hashOtp = (userId: string, otp: string) => saltedHash(`otp:${userId}`, otp);

const MESSAGES: Record<Exclude<TokenState, "ok">, string> = {
  missing: "This link is invalid. Request a new one.",
  used: "This link has already been used. Request a new one if you still need it.",
  expired: "This link has expired. Request a new one.",
  locked: "Too many wrong codes. Request a new code.",
};

// ─── Email verification ────────────────────────────────────────────────
export async function createEmailVerification(userId: string) {
  const token = randomToken();
  const otp = randomOtp();
  await db.$transaction([
    // only the newest link/code stays valid
    db.emailVerification.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
    db.emailVerification.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        otpHash: hashOtp(userId, otp),
        expiresAt: new Date(Date.now() + VERIFY_TTL_MS),
      },
    }),
  ]);
  return { token, otp };
}

async function markVerified(verificationId: string, userId: string) {
  const now = new Date();
  const [, user] = await db.$transaction([
    db.emailVerification.update({ where: { id: verificationId }, data: { usedAt: now } }),
    db.user.update({ where: { id: userId }, data: { emailVerifiedAt: now } }),
  ]);
  return user;
}

export async function verifyEmailByToken(token: string) {
  const rec = await db.emailVerification.findUnique({ where: { tokenHash: hashToken(token) } });
  const state = tokenState(rec);
  if (state !== "ok") throw new HttpError(400, MESSAGES[state]);
  return markVerified(rec!.id, rec!.userId);
}

export async function verifyEmailByOtp(email: string, otp: string) {
  const generic = new HttpError(400, "That code is incorrect or has expired.");
  const user = await db.user.findUnique({ where: { email }, select: { id: true, emailVerifiedAt: true } });
  if (!user) throw generic;
  if (user.emailVerifiedAt) throw new HttpError(400, "This email is already verified. You can sign in.");
  const rec = await db.emailVerification.findFirst({
    where: { userId: user.id, usedAt: null },
    orderBy: { createdAt: "desc" },
  });
  const state = tokenState(rec);
  if (state === "locked") throw new HttpError(400, MESSAGES.locked);
  if (state !== "ok") throw generic;
  if (!safeEqual(rec!.otpHash, hashOtp(user.id, otp))) {
    await db.emailVerification.update({ where: { id: rec!.id }, data: { attempts: { increment: 1 } } });
    throw generic;
  }
  return markVerified(rec!.id, user.id);
}

// ─── Password reset & staff invite ─────────────────────────────────────
export async function createPasswordToken(userId: string, purpose: "RESET" | "INVITE") {
  const token = randomToken();
  await db.$transaction([
    db.passwordReset.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
    db.passwordReset.create({
      data: {
        userId,
        purpose,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + (purpose === "INVITE" ? INVITE_TTL_MS : RESET_TTL_MS)),
      },
    }),
  ]);
  return token;
}

export async function peekPasswordToken(token: string) {
  const rec = await db.passwordReset.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { purpose: true, expiresAt: true, usedAt: true, user: { select: { name: true, email: true } } },
  });
  return { state: tokenState(rec), purpose: rec?.purpose, user: rec?.user };
}

/** Sets the new password, verifies the email for invites, and signs out all existing sessions. */
export async function consumePasswordToken(token: string, passwordHash: string) {
  const rec = await db.passwordReset.findUnique({ where: { tokenHash: hashToken(token) } });
  const state = tokenState(rec);
  if (state !== "ok") throw new HttpError(400, MESSAGES[state]);
  const now = new Date();
  const [, user] = await db.$transaction([
    db.passwordReset.update({ where: { id: rec!.id }, data: { usedAt: now } }),
    db.user.update({
      where: { id: rec!.userId },
      data: {
        passwordHash,
        failedLogins: 0,
        lockedUntil: null,
        sessionVersion: { increment: 1 },
        ...(rec!.purpose === "INVITE" ? { emailVerifiedAt: now } : {}),
      },
    }),
  ]);
  return { user, purpose: rec!.purpose };
}
