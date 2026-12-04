// Pure role / capability rules. No I/O here so it can be unit-tested and shared by
// route handlers, server components and the UI. Enforcement lives in lib/auth/guard.ts.
import { HttpError } from "@/lib/http-error";

export type Role = "CREATOR" | "STAFF" | "ADMIN";
export type ElectionStatus =
  "DRAFT" | "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "CHANGES_REQUESTED" | "LIVE" | "CLOSED" | "SUSPENDED";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  emailVerified: boolean;
};

export type RoleOptions = {
  /** creators must have verified their email (required to create/edit campaigns) */
  verified?: boolean;
};

/** Throws 401 when signed out, 403 when the role (or verification) is insufficient. */
export function assertRole(
  user: AuthUser | null | undefined,
  roles: readonly Role[],
  opts: RoleOptions = {},
): AuthUser {
  if (!user) throw new HttpError(401, "Please sign in to continue.");
  if (!roles.includes(user.role)) throw new HttpError(403, "You don't have permission to do that.");
  if (opts.verified && user.role === "CREATOR" && !user.emailVerified) {
    throw new HttpError(403, "Verify your email address before creating campaigns.", { code: "EMAIL_UNVERIFIED" });
  }
  return user;
}

export const CREATOR_EDITABLE: readonly ElectionStatus[] = ["DRAFT", "REJECTED", "CHANGES_REQUESTED"];
export const PUBLIC_STATUSES: readonly ElectionStatus[] = ["APPROVED", "LIVE", "CLOSED"];
export const REVIEWABLE: readonly ElectionStatus[] = ["PENDING_REVIEW"];

type ElectionRef = { creatorId: string; status: ElectionStatus; voteCount?: number };

export const can = {
  viewDashboard: (u: AuthUser) => u.role === "CREATOR",
  createElection: (u: AuthUser) => u.role === "CREATOR" && u.emailVerified,
  /** Creators edit their own drafts/rejected/changes-requested; admins edit anything that has no votes yet. */
  editElection: (u: AuthUser, e: ElectionRef) =>
    (u.role === "CREATOR" && u.id === e.creatorId && u.emailVerified && CREATOR_EDITABLE.includes(e.status)) ||
    (u.role === "ADMIN" && (e.voteCount ?? 0) === 0),
  submitElection: (u: AuthUser, e: ElectionRef) =>
    u.role === "CREATOR" && u.id === e.creatorId && u.emailVerified && CREATOR_EDITABLE.includes(e.status),
  deleteElection: (u: AuthUser, e: ElectionRef) =>
    (u.role === "CREATOR" && u.id === e.creatorId && e.status === "DRAFT") || u.role === "ADMIN",
  viewElectionPrivate: (u: AuthUser, e: ElectionRef) =>
    u.role === "ADMIN" || u.role === "STAFF" || (u.role === "CREATOR" && u.id === e.creatorId),
  review: (u: AuthUser) => u.role === "STAFF" || u.role === "ADMIN",
  moderate: (u: AuthUser) => u.role === "ADMIN", // suspend, force-close, delete any
  manageUsers: (u: AuthUser) => u.role === "ADMIN",
  manageStaff: (u: AuthUser) => u.role === "ADMIN",
  viewAudit: (u: AuthUser) => u.role === "ADMIN",
  manageSettings: (u: AuthUser) => u.role === "ADMIN",
};

/** Throws 403 unless the capability check passes. */
export function assertCan(allowed: boolean, message = "You don't have permission to do that."): void {
  if (!allowed) throw new HttpError(403, message);
}
