import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import { HttpError } from "@/lib/http-error";
import type { Role } from "@/lib/rbac";

export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;

/** Pure lockout rule: returns the new counters after a failed attempt. */
export function nextLockout(failedLogins: number, now = new Date()) {
  const failed = failedLogins + 1;
  return failed >= MAX_FAILED_LOGINS
    ? { failedLogins: 0, lockedUntil: new Date(now.getTime() + LOCKOUT_MS) }
    : { failedLogins: failed, lockedUntil: null };
}

const INVALID = "Email or password is incorrect.";

/**
 * Verifies credentials with per-account lockout. Always runs a password hash comparison so
 * timing doesn't reveal whether the email exists.
 */
export async function authenticate(email: string, password: string, allowed: readonly Role[], wrongPanelHint: string) {
  const user = await db.user.findUnique({ where: { email } });
  const now = new Date();

  if (user?.lockedUntil && user.lockedUntil > now) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60000);
    throw new HttpError(429, `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
  }

  const valid = await verifyPassword(user?.passwordHash, password);
  if (!user || !valid) {
    if (user) await db.user.update({ where: { id: user.id }, data: nextLockout(user.failedLogins, now) });
    throw new HttpError(401, INVALID);
  }
  if (!allowed.includes(user.role)) throw new HttpError(403, wrongPanelHint);
  if (!user.isActive) throw new HttpError(403, "This account is suspended. Contact the site administrator.");

  return db.user.update({
    where: { id: user.id },
    data: { failedLogins: 0, lockedUntil: null, lastLoginAt: now },
  });
}
