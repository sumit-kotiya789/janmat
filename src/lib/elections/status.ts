// Pure status rules for elections (unit-tested).
import type { ElectionStatus, Role } from "@/lib/rbac";

type Timed = { status: ElectionStatus; startAt: Date | string; endAt: Date | string };

/**
 * Status as of `now`. The scheduler persists APPROVED → LIVE → CLOSED, but reads never wait for it,
 * so the UI and the vote endpoint are correct even between scheduler ticks.
 */
export function effectiveStatus(e: Timed, now: Date = new Date()): ElectionStatus {
  if (e.status !== "APPROVED" && e.status !== "LIVE") return e.status;
  const t = now.getTime();
  if (t >= new Date(e.endAt).getTime()) return "CLOSED";
  if (t >= new Date(e.startAt).getTime()) return "LIVE";
  return "APPROVED";
}

export type Phase = "upcoming" | "live" | "closed";
export function publicPhase(status: ElectionStatus): Phase | null {
  if (status === "APPROVED") return "upcoming";
  if (status === "LIVE") return "live";
  if (status === "CLOSED") return "closed";
  return null;
}

type Actor = Role | "SYSTEM";

/** Allowed transitions and who may perform them. */
const TRANSITIONS: Record<ElectionStatus, Partial<Record<ElectionStatus, readonly Actor[]>>> = {
  DRAFT: { PENDING_REVIEW: ["CREATOR"] },
  REJECTED: { PENDING_REVIEW: ["CREATOR"] },
  CHANGES_REQUESTED: { PENDING_REVIEW: ["CREATOR"] },
  PENDING_REVIEW: {
    APPROVED: ["STAFF", "ADMIN"],
    REJECTED: ["STAFF", "ADMIN"],
    CHANGES_REQUESTED: ["STAFF", "ADMIN"],
    SUSPENDED: ["ADMIN"],
  },
  APPROVED: { LIVE: ["SYSTEM"], CLOSED: ["SYSTEM", "ADMIN"], SUSPENDED: ["ADMIN"] },
  LIVE: { CLOSED: ["SYSTEM", "ADMIN"], SUSPENDED: ["ADMIN"] },
  CLOSED: { SUSPENDED: ["ADMIN"] },
  // Lifting a suspension restores APPROVED, or PENDING_REVIEW if it was never reviewed.
  SUSPENDED: { APPROVED: ["ADMIN"], PENDING_REVIEW: ["ADMIN"] },
};

export function canTransition(from: ElectionStatus, to: ElectionStatus, actor: Actor): boolean {
  return TRANSITIONS[from]?.[to]?.includes(actor) ?? false;
}

export const SEAT_BUSY_MESSAGE =
  "This seat already has an upcoming or live election, and a seat can only have one at a time. Reject this one as a duplicate, or wait until the other closes.";

export const STATUS_LABEL: Record<ElectionStatus, string> = {
  DRAFT: "Draft",
  PENDING_REVIEW: "In review",
  APPROVED: "Upcoming",
  REJECTED: "Rejected",
  CHANGES_REQUESTED: "Changes requested",
  LIVE: "Live",
  CLOSED: "Closed",
  SUSPENDED: "Suspended",
};

export const STATUS_TONE: Record<ElectionStatus, "ok" | "warn" | "danger" | "info" | "muted"> = {
  DRAFT: "muted",
  PENDING_REVIEW: "info",
  APPROVED: "warn",
  REJECTED: "danger",
  CHANGES_REQUESTED: "warn",
  LIVE: "ok",
  CLOSED: "muted",
  SUSPENDED: "danger",
};
