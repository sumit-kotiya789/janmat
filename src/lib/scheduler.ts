import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { buildRows, tally } from "@/lib/elections/results";
import { appUrl, sendTemplate } from "@/lib/mail";
import { escapeHtml } from "@/lib/mail/render";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { FREEZE_SELECT, isFrozen } from "@/lib/seats/freeze";

/**
 * Moves elections along by the clock: APPROVED → LIVE at startAt, APPROVED/LIVE → CLOSED at endAt.
 * Every transition is a conditional update, so overlapping runs (cron + manual tick, several
 * instances) send each email once. Pages also derive status from time, so a late run never shows stale state.
 */
export async function runScheduler(now = new Date()) {
  const started = await openDue(now);
  const closed = await closeDue(now);
  return { started, closed };
}

async function openDue(now: Date) {
  const due = await db.election.findMany({
    where: { status: "APPROVED", startAt: { lte: now }, endAt: { gt: now } },
    select: {
      id: true,
      title: true,
      slug: true,
      endAt: true,
      timezone: true,
      creator: { select: { name: true, email: true } },
    },
  });
  let count = 0;
  for (const e of due) {
    const res = await db.election.updateMany({
      where: { id: e.id, status: "APPROVED" },
      data: { status: "LIVE", startedNotifiedAt: now },
    });
    if (res.count !== 1) continue;
    count++;
    await audit({
      action: "election.live",
      entityType: "Election",
      entityId: e.id,
      metadata: { before: { status: "APPROVED" }, after: { status: "LIVE" } },
    });
    await sendTemplate("election_started", e.creator.email, {
      name: e.creator.name,
      title: e.title,
      endsAt: formatDateTime(e.endAt, e.timezone),
      publicUrl: appUrl(`/elections/${e.slug}`),
    });
  }
  return count;
}

async function closeDue(now: Date) {
  const due = await db.election.findMany({
    where: { status: { in: ["APPROVED", "LIVE"] }, endAt: { lte: now } },
    select: { id: true, status: true },
  });
  let count = 0;
  for (const e of due) {
    const res = await db.election.updateMany({
      where: { id: e.id, status: e.status },
      data: { status: "CLOSED", closedNotifiedAt: now },
    });
    if (res.count !== 1) continue;
    count++;
    await audit({
      action: "election.closed",
      entityType: "Election",
      entityId: e.id,
      metadata: { before: { status: e.status }, after: { status: "CLOSED" } },
    });
    await sendClosedEmail(e.id);
  }
  return count;
}

/** Results summary to the organiser. Also used when an admin force-closes an election. */
export async function sendClosedEmail(electionId: string) {
  const e = await db.election.findUniqueOrThrow({
    where: { id: electionId },
    select: {
      id: true,
      title: true,
      slug: true,
      timezone: true,
      constituency: { select: { state: { select: FREEZE_SELECT } } },
      creator: { select: { name: true, email: true } },
      candidates: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, partyName: true, partyColor: true, photoUrl: true },
      },
    },
  });
  const { rows, total, leaders } = buildRows(e.candidates, await tally(e.id));
  const ranked = [...rows].sort((a, b) => b.votes - a.votes);
  const state = e.constituency.state;
  if (isFrozen(state)) {
    // Election-law freeze: results can't be sent out, not even to the organiser.
    await sendTemplate("election_closed", e.creator.email, {
      name: e.creator.name,
      title: e.title,
      totalVotes: "—",
      summaryHtml: `<p style="margin:0 0 20px 0;">Results are held back until ${escapeHtml(formatDateTime(state.frozenUntil!, e.timezone))} because of the election silence period. They will appear on the results page after that.</p>`,
      resultsUrl: appUrl(`/elections/${e.slug}/results`),
    });
    return;
  }
  const summaryHtml = [
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px 0;border-collapse:collapse;">`,
    ...ranked.map(
      (r) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #ece9f6;"><span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:${escapeHtml(r.partyColor)};margin-right:8px;"></span>` +
        `${leaders.includes(r.id) ? "<strong>" : ""}${escapeHtml(r.name)}${leaders.includes(r.id) ? "</strong> 🏆" : ""}</td>` +
        `<td align="right" style="padding:8px 0;border-bottom:1px solid #ece9f6;white-space:nowrap;">${formatNumber(r.votes)} · ${r.pct}%</td></tr>`,
    ),
    `</table>`,
  ].join("");
  await sendTemplate("election_closed", e.creator.email, {
    name: e.creator.name,
    title: e.title,
    totalVotes: formatNumber(total),
    summaryHtml,
    resultsUrl: appUrl(`/elections/${e.slug}/results`),
  });
}
