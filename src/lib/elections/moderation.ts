import type { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError, notFound } from "@/lib/http-error";
import { isUniqueViolation } from "@/lib/http";
import { assertCan, can, type AuthUser } from "@/lib/rbac";
import { canTransition, effectiveStatus, SEAT_BUSY_MESSAGE, STATUS_LABEL } from "@/lib/elections/status";
import { appUrl, sendTemplate } from "@/lib/mail";
import { sendClosedEmail } from "@/lib/scheduler";
import type { adminElectionActionSchema } from "@/lib/validators";

export type ModerationInput = z.infer<typeof adminElectionActionSchema>;

/** Admin-only actions on any election: suspend, lift suspension, close now, per-network vote limit. */
export async function moderateElection(admin: AuthUser, id: string, input: ModerationInput, ip?: string) {
  assertCan(can.moderate(admin), "Only administrators can do that.");
  const e = await db.election.findUnique({
    where: { id },
    include: { creator: { select: { name: true, email: true } } },
  });
  if (!e) throw notFound("That election");
  const now = new Date();
  const dashboardUrl = appUrl(`/dashboard/elections/${id}`);
  const log = (action: string, metadata: Record<string, unknown>) =>
    audit({ actor: admin, action, entityType: "Election", entityId: id, metadata, ip });

  // Conditional on the status we read, so a scheduler run in between can't be overwritten.
  const move = async (data: Parameters<typeof db.election.updateMany>[0]["data"]) => {
    const res = await db.election.updateMany({ where: { id, status: e.status }, data }).catch((err) => {
      // lifting a suspension when another election on the seat was approved meanwhile
      if (isUniqueViolation(err)) throw new HttpError(409, SEAT_BUSY_MESSAGE, { code: "SEAT_BUSY" });
      throw err;
    });
    if (res.count !== 1) throw new HttpError(409, "The election changed while you were looking. Reload and retry.");
  };

  switch (input.action) {
    case "suspend": {
      if (!canTransition(e.status, "SUSPENDED", "ADMIN")) {
        throw new HttpError(409, "Only submitted or published elections can be suspended.");
      }
      await move({ status: "SUSPENDED" });
      await log("election.suspend", {
        before: { status: e.status },
        after: { status: "SUSPENDED" },
        reason: input.reason,
      });
      await sendTemplate("election_suspended", e.creator.email, {
        name: e.creator.name,
        title: e.title,
        reason: input.reason,
        dashboardUrl,
      });
      return { status: "SUSPENDED" as const };
    }
    case "unsuspend": {
      // Never-reviewed campaigns go back to the queue instead of skipping review.
      const to = e.reviewedAt ? "APPROVED" : "PENDING_REVIEW";
      if (!canTransition(e.status, to, "ADMIN")) throw new HttpError(409, "This election isn't suspended.");
      await move({ status: to });
      const shown = effectiveStatus({ status: to, startAt: e.startAt, endAt: e.endAt }, now);
      await log("election.unsuspend", { before: { status: e.status }, after: { status: to } });
      await sendTemplate("election_reinstated", e.creator.email, {
        name: e.creator.name,
        title: e.title,
        status: STATUS_LABEL[shown],
        dashboardUrl,
      });
      return { status: to };
    }
    case "force-close": {
      if (!canTransition(e.status, "CLOSED", "ADMIN")) {
        throw new HttpError(409, "Only upcoming or live elections can be closed.");
      }
      // Pull the window in so time-derived status agrees everywhere.
      const endAt = e.endAt < now ? e.endAt : now;
      const startAt = e.startAt < endAt ? e.startAt : endAt;
      await move({ status: "CLOSED", endAt, startAt, closedNotifiedAt: now });
      await log("election.force_close", {
        before: { status: e.status, startAt: e.startAt, endAt: e.endAt },
        after: { status: "CLOSED", startAt, endAt },
      });
      await sendClosedEmail(id);
      return { status: "CLOSED" as const };
    }
    case "set-max-votes-per-ip": {
      await db.election.update({ where: { id }, data: { maxVotesPerIp: input.maxVotesPerIp } });
      await log("election.set_max_votes_per_ip", {
        before: { maxVotesPerIp: e.maxVotesPerIp },
        after: { maxVotesPerIp: input.maxVotesPerIp },
      });
      return { status: e.status };
    }
  }
}
