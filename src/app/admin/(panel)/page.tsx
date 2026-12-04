import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Ban, ClipboardList, Landmark, Radio, Users, Vote } from "lucide-react";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/guard";
import { STATUS_LABEL } from "@/lib/elections/status";
import type { ElectionStatus } from "@/lib/rbac";
import { PageHeader } from "@/components/admin/page-header";
import { ElectionsByStatus, VotesOverTime } from "@/components/admin/dashboard-charts";
import { formatDateTime, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Overview" };

const STATUS_ORDER: ElectionStatus[] = [
  "DRAFT",
  "PENDING_REVIEW",
  "CHANGES_REQUESTED",
  "REJECTED",
  "APPROVED",
  "LIVE",
  "CLOSED",
  "SUSPENDED",
];

export default async function AdminOverview() {
  await requirePageRole("ADMIN", "/admin/login");

  // Status by the clock (DB status can lag the scheduler by up to a minute). Timestamps are stored in UTC.
  const [byStatus, perDay, votes, votes24h, creators, verified, banned, recent, topLive] = await Promise.all([
    db.$queryRaw<{ s: ElectionStatus; n: number }[]>`
      select case
        when status in ('APPROVED','LIVE') and "endAt" <= (now() at time zone 'utc') then 'CLOSED'
        when status = 'APPROVED' and "startAt" <= (now() at time zone 'utc') then 'LIVE'
        else status::text end as s,
        count(*)::int as n
      from "Election" group by 1`,
    db.$queryRaw<{ day: string; votes: number }[]>`
      select to_char(d, 'YYYY-MM-DD') as day, count(v.id)::int as votes
      from generate_series(
        date_trunc('day', now() at time zone 'utc') - interval '29 days',
        date_trunc('day', now() at time zone 'utc'),
        interval '1 day') as d
      left join "Vote" v on v."createdAt" >= d and v."createdAt" < d + interval '1 day'
      group by d order by d`,
    db.vote.count(),
    db.vote.count({ where: { createdAt: { gte: new Date(new Date().getTime() - 86_400_000) } } }),
    db.user.count({ where: { role: "CREATOR" } }),
    db.user.count({ where: { role: "CREATOR", emailVerifiedAt: { not: null } } }),
    db.user.count({ where: { role: "CREATOR", isActive: false } }),
    db.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { actor: { select: { name: true } } },
    }),
    db.election.findMany({
      where: { status: { in: ["APPROVED", "LIVE"] }, startAt: { lte: new Date() }, endAt: { gt: new Date() } },
      orderBy: { votes: { _count: "desc" } },
      take: 5,
      select: { id: true, title: true, slug: true, endAt: true, timezone: true, _count: { select: { votes: true } } },
    }),
  ]);

  const counts = new Map(byStatus.map((r) => [r.s, r.n]));
  const statusData = STATUS_ORDER.map((s) => ({ label: STATUS_LABEL[s], count: counts.get(s) ?? 0 }));
  const live = counts.get("LIVE") ?? 0;
  const pending = counts.get("PENDING_REVIEW") ?? 0;
  const published = live + (counts.get("APPROVED") ?? 0) + (counts.get("CLOSED") ?? 0);

  const tiles = [
    { label: "Published elections", value: published, icon: Landmark },
    { label: "Live now", value: live, icon: Radio },
    { label: "Awaiting review", value: pending, icon: ClipboardList, href: "/admin/queue" },
    { label: "Votes cast", value: votes, sub: `${formatNumber(votes24h)} in the last 24 h`, icon: Vote },
    {
      label: "Creators",
      value: creators,
      sub: `${formatNumber(verified)} verified`,
      icon: Users,
      href: "/admin/users",
    },
    { label: "Banned", value: banned, icon: Ban, href: "/admin/users?status=banned" },
  ];

  return (
    <>
      <PageHeader title="Overview" description="Platform activity at a glance." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {tiles.map((t) => {
          const body = (
            <>
              <div className="text-muted-foreground flex items-center justify-between text-xs font-medium">
                {t.label}
                <t.icon className="size-4" aria-hidden="true" />
              </div>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{formatNumber(t.value)}</p>
              {t.sub ? <p className="text-muted-foreground mt-0.5 text-xs">{t.sub}</p> : null}
            </>
          );
          return t.href ? (
            <Link
              key={t.label}
              href={t.href}
              className="border-border bg-card hover:border-primary/40 rounded-xl border p-4 transition-colors"
            >
              {body}
            </Link>
          ) : (
            <div key={t.label} className="border-border bg-card rounded-xl border p-4">
              {body}
            </div>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="border-border bg-card rounded-xl border p-4" aria-labelledby="votes-h">
          <h2 id="votes-h" className="text-sm font-semibold">
            Votes per day <span className="text-muted-foreground font-normal">· last 30 days, UTC</span>
          </h2>
          <div className="mt-3">
            <VotesOverTime data={perDay} />
          </div>
        </section>
        <section className="border-border bg-card rounded-xl border p-4" aria-labelledby="status-h">
          <h2 id="status-h" className="text-sm font-semibold">
            Elections by status
          </h2>
          <div className="mt-3">
            <ElectionsByStatus data={statusData} />
          </div>
        </section>
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <section className="border-border bg-card rounded-xl border p-4" aria-labelledby="top-h">
          <h2 id="top-h" className="text-sm font-semibold">
            Busiest live elections
          </h2>
          {topLive.length ? (
            <ol className="divide-border mt-3 divide-y text-sm">
              {topLive.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                  <Link href={`/admin/elections/${e.id}`} className="truncate font-medium hover:underline">
                    {e.title}
                  </Link>
                  <span className="text-muted-foreground shrink-0 text-xs">
                    {formatNumber(e._count.votes)} votes · closes {formatDateTime(e.endAt, e.timezone)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-muted-foreground mt-3 text-sm">Nothing is live right now.</p>
          )}
        </section>
        <section className="border-border bg-card rounded-xl border p-4" aria-labelledby="recent-h">
          <div className="flex items-center justify-between">
            <h2 id="recent-h" className="text-sm font-semibold">
              Recent activity
            </h2>
            <Link href="/admin/audit" className="text-primary inline-flex items-center gap-1 text-xs font-medium">
              Audit log <ArrowRight className="size-3" />
            </Link>
          </div>
          <ul className="divide-border mt-3 divide-y text-sm">
            {recent.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                <span className="truncate">
                  <span className="font-medium">
                    {a.actor?.name ?? (a.actorRole === "SYSTEM" ? "System" : "Someone")}
                  </span>{" "}
                  <code className="bg-muted rounded px-1 py-0.5 text-xs">{a.action}</code>
                </span>
                <span className="text-muted-foreground shrink-0 text-xs">{formatDateTime(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
