import { describe, expect, it } from "vitest";
import { HttpError } from "@/lib/http-error";
import { assertCan, assertRole, can, type AuthUser, type ElectionStatus } from "@/lib/rbac";
import { canTransition, effectiveStatus } from "@/lib/elections/status";

const user = (role: AuthUser["role"], over: Partial<AuthUser> = {}): AuthUser => ({
  id: `${role.toLowerCase()}-1`,
  name: role,
  email: `${role.toLowerCase()}@example.com`,
  role,
  emailVerified: true,
  ...over,
});
const creator = user("CREATOR");
const staff = user("STAFF");
const admin = user("ADMIN");

function status(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    throw e;
  }
  return 200;
}

describe("assertRole", () => {
  it("rejects signed-out users with 401", () => {
    expect(status(() => assertRole(null, ["ADMIN"]))).toBe(401);
    expect(status(() => assertRole(undefined, ["CREATOR"]))).toBe(401);
  });

  it("rejects the wrong role with 403", () => {
    expect(status(() => assertRole(creator, ["STAFF", "ADMIN"]))).toBe(403);
    expect(status(() => assertRole(staff, ["ADMIN"]))).toBe(403);
    expect(status(() => assertRole(admin, ["CREATOR"]))).toBe(403);
  });

  it("allows listed roles", () => {
    expect(assertRole(admin, ["STAFF", "ADMIN"])).toBe(admin);
    expect(assertRole(staff, ["STAFF", "ADMIN"])).toBe(staff);
  });

  it("requires a verified email for creators when asked", () => {
    const unverified = user("CREATOR", { emailVerified: false });
    expect(status(() => assertRole(unverified, ["CREATOR"], { verified: true }))).toBe(403);
    expect(assertRole(unverified, ["CREATOR"])).toBe(unverified);
    expect(assertRole(creator, ["CREATOR"], { verified: true })).toBe(creator);
  });

  it("assertCan throws 403 only when not allowed", () => {
    expect(status(() => assertCan(false))).toBe(403);
    expect(status(() => assertCan(true))).toBe(200);
  });
});

describe("capabilities", () => {
  const own = (s: ElectionStatus, voteCount = 0) => ({ creatorId: creator.id, status: s, voteCount });
  const other = (s: ElectionStatus) => ({ creatorId: "someone-else", status: s });

  it("creators edit only their own drafts, rejected and changes-requested elections", () => {
    for (const s of ["DRAFT", "REJECTED", "CHANGES_REQUESTED"] as const)
      expect(can.editElection(creator, own(s))).toBe(true);
    for (const s of ["PENDING_REVIEW", "APPROVED", "LIVE", "CLOSED", "SUSPENDED"] as const)
      expect(can.editElection(creator, own(s))).toBe(false);
    expect(can.editElection(creator, other("DRAFT"))).toBe(false);
    expect(can.editElection(user("CREATOR", { emailVerified: false }), own("DRAFT"))).toBe(false);
  });

  it("admins edit anything until the first vote; staff never edit", () => {
    expect(can.editElection(admin, own("LIVE"))).toBe(true);
    expect(can.editElection(admin, own("LIVE", 1))).toBe(false);
    expect(can.editElection(staff, own("PENDING_REVIEW"))).toBe(false);
  });

  it("only the verified owner submits", () => {
    expect(can.submitElection(creator, own("DRAFT"))).toBe(true);
    expect(can.submitElection(creator, other("DRAFT"))).toBe(false);
    expect(can.submitElection(admin, own("DRAFT"))).toBe(false);
  });

  it("separates review (staff+admin) from admin-only powers", () => {
    expect(can.review(staff)).toBe(true);
    expect(can.review(admin)).toBe(true);
    expect(can.review(creator)).toBe(false);
    for (const fn of [can.moderate, can.manageUsers, can.manageStaff, can.viewAudit, can.manageSettings]) {
      expect(fn(admin)).toBe(true);
      expect(fn(staff)).toBe(false);
      expect(fn(creator)).toBe(false);
    }
  });

  it("private views: staff/admin see all, creators only their own", () => {
    expect(can.viewElectionPrivate(staff, other("PENDING_REVIEW"))).toBe(true);
    expect(can.viewElectionPrivate(creator, own("PENDING_REVIEW"))).toBe(true);
    expect(can.viewElectionPrivate(creator, other("PENDING_REVIEW"))).toBe(false);
  });

  it("creators delete only their own drafts", () => {
    expect(can.deleteElection(creator, own("DRAFT"))).toBe(true);
    expect(can.deleteElection(creator, own("PENDING_REVIEW"))).toBe(false);
    expect(can.deleteElection(admin, other("LIVE"))).toBe(true);
  });
});

describe("status transitions", () => {
  const allowed: [ElectionStatus, ElectionStatus, string][] = [
    ["DRAFT", "PENDING_REVIEW", "CREATOR"],
    ["REJECTED", "PENDING_REVIEW", "CREATOR"],
    ["CHANGES_REQUESTED", "PENDING_REVIEW", "CREATOR"],
    ["PENDING_REVIEW", "APPROVED", "STAFF"],
    ["PENDING_REVIEW", "REJECTED", "STAFF"],
    ["PENDING_REVIEW", "CHANGES_REQUESTED", "ADMIN"],
    ["APPROVED", "LIVE", "SYSTEM"],
    ["LIVE", "CLOSED", "SYSTEM"],
    ["LIVE", "CLOSED", "ADMIN"],
    ["LIVE", "SUSPENDED", "ADMIN"],
    ["SUSPENDED", "APPROVED", "ADMIN"],
    ["SUSPENDED", "PENDING_REVIEW", "ADMIN"],
  ];
  it.each(allowed)("%s → %s by %s is allowed", (from, to, actor) => {
    expect(canTransition(from, to, actor as never)).toBe(true);
  });

  const denied: [ElectionStatus, ElectionStatus, string][] = [
    ["DRAFT", "APPROVED", "CREATOR"], // no self-approval
    ["DRAFT", "LIVE", "ADMIN"], // never skip review
    ["PENDING_REVIEW", "APPROVED", "CREATOR"],
    ["PENDING_REVIEW", "SUSPENDED", "STAFF"],
    ["LIVE", "SUSPENDED", "STAFF"],
    ["CLOSED", "LIVE", "ADMIN"], // closed is final
    ["CLOSED", "APPROVED", "SYSTEM"],
    ["APPROVED", "LIVE", "ADMIN"], // only the clock opens voting
    ["SUSPENDED", "LIVE", "ADMIN"],
    ["REJECTED", "APPROVED", "STAFF"],
  ];
  it.each(denied)("%s → %s by %s is denied", (from, to, actor) => {
    expect(canTransition(from, to, actor as never)).toBe(false);
  });
});

describe("effectiveStatus", () => {
  const startAt = new Date("2026-06-01T10:00:00Z");
  const endAt = new Date("2026-06-02T10:00:00Z");
  const at = (iso: string) => new Date(iso);

  it("derives upcoming / live / closed from the clock for approved elections", () => {
    expect(effectiveStatus({ status: "APPROVED", startAt, endAt }, at("2026-06-01T09:59:59Z"))).toBe("APPROVED");
    expect(effectiveStatus({ status: "APPROVED", startAt, endAt }, at("2026-06-01T10:00:00Z"))).toBe("LIVE");
    expect(effectiveStatus({ status: "LIVE", startAt, endAt }, at("2026-06-02T10:00:00Z"))).toBe("CLOSED");
  });

  it("never revives suspended, closed or unreviewed elections", () => {
    const mid = at("2026-06-01T12:00:00Z");
    for (const s of ["SUSPENDED", "CLOSED", "PENDING_REVIEW", "DRAFT", "REJECTED"] as const) {
      expect(effectiveStatus({ status: s, startAt, endAt }, mid)).toBe(s);
    }
  });
});
