import { cache } from "react";
import { cookies } from "next/headers";
import { getIronSession, type SessionOptions } from "iron-session";
import { db } from "@/lib/db";
import { env, isProd } from "@/lib/env";
import { CREATOR_COOKIE, STAFF_COOKIE } from "@/lib/constants";
import type { AuthUser } from "@/lib/rbac";

export type SessionKind = "creator" | "staff";
export type SessionData = { userId?: string; v?: number };

function options(kind: SessionKind): SessionOptions {
  return {
    password: env().SESSION_SECRET,
    cookieName: kind === "creator" ? CREATOR_COOKIE : STAFF_COOKIE,
    // staff/admin sessions are shorter-lived
    ttl: kind === "creator" ? 60 * 60 * 24 * 7 : 60 * 60 * 12,
    cookieOptions: { httpOnly: true, secure: isProd(), sameSite: "lax", path: "/" },
  };
}

export async function getSession(kind: SessionKind) {
  return getIronSession<SessionData>(await cookies(), options(kind));
}

export async function startSession(kind: SessionKind, user: { id: string; sessionVersion: number }) {
  const session = await getSession(kind);
  session.userId = user.id;
  session.v = user.sessionVersion;
  await session.save();
}

export async function endSession(kind: SessionKind) {
  const session = await getSession(kind);
  session.destroy();
}

async function loadUser(kind: SessionKind): Promise<AuthUser | null> {
  const session = await getSession(kind);
  if (!session.userId) return null;
  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      emailVerifiedAt: true,
      isActive: true,
      sessionVersion: true,
    },
  });
  if (!user || !user.isActive || user.sessionVersion !== session.v) return null;
  // Each cookie only ever carries the roles it was issued for.
  if (kind === "creator" && user.role !== "CREATOR") return null;
  if (kind === "staff" && user.role === "CREATOR") return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    emailVerified: Boolean(user.emailVerifiedAt),
  };
}

/** Memoised per request. */
export const getCreatorUser = cache(() => loadUser("creator"));
export const getStaffUser = cache(() => loadUser("staff"));
