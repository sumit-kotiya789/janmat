import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { getPublicResults } from "@/lib/elections/results";
import { db } from "@/lib/db";
import { StatusBadge } from "@/components/election/status-badge";
import { ElectionCountdown } from "@/components/election/election-countdown";
import { InkDrop } from "@/components/layout/logo";
import { appUrl } from "@/lib/mail";
import { SITE_NAME } from "@/lib/constants";
import { formatDateTime, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { robots: { index: false } };

/** Compact card for iframes on other sites (framing is allowed only under /embed/). */
export default async function EmbedPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [e, results] = await Promise.all([
    db.election.findUnique({
      where: { slug },
      select: {
        title: true,
        status: true,
        constituency: { select: { name: true, state: { select: { name: true } } } },
      },
    }),
    getPublicResults(slug),
  ]);
  if (!e || !results) notFound();
  const top = [...results.rows].sort((a, b) => b.votes - a.votes).slice(0, 3);
  const url = appUrl(`/elections/${slug}`);

  return (
    <div className="bg-ink relative isolate flex min-h-dvh flex-col overflow-hidden p-5 text-white">
      <div className="mesh-bg grain absolute inset-0 -z-10 opacity-60" />
      <div className="flex items-center justify-between gap-2">
        <StatusBadge status={results.status} className="bg-white/10 text-white ring-white/25" />
        <span className="text-xs font-semibold text-white/70">
          {e.constituency.name}, {e.constituency.state.name}
        </span>
      </div>
      <h1 className="font-display mt-3 text-4xl leading-[0.9] font-extrabold">{e.title}</h1>
      <div className="mt-4">
        <ElectionCountdown status={results.status} startAt={results.startAt} endAt={results.endAt} />
      </div>
      {results.frozenUntil ? (
        <p className="mt-4 text-sm text-white/70">
          Paused for the election silence period until {formatDateTime(results.frozenUntil, "Asia/Kolkata")}.
        </p>
      ) : top.length ? (
        <ol className="mt-4 space-y-2">
          {top.map((r) => (
            <li key={r.id} className="text-sm">
              <div className="flex justify-between gap-2">
                <span className="truncate font-semibold">{r.name}</span>
                <span className="tabular-nums">{r.pct}%</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full" style={{ width: `${r.pct}%`, background: r.partyColor }} />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-4 text-sm text-white/70">{formatNumber(results.totalVotes)} votes cast</p>
      )}
      <div className="mt-auto flex items-center justify-between gap-3 pt-5">
        <a
          href={url}
          target="_blank"
          rel="noopener"
          className="text-ink inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-sm font-bold transition hover:-translate-y-0.5"
        >
          {results.status === "LIVE" ? "Vote now" : results.status === "CLOSED" ? "See results" : "View ballot"}
          <ArrowUpRight className="size-4" />
        </a>
        <span className="inline-flex items-center gap-1 text-xs text-white/60">
          <InkDrop className="size-4" /> {SITE_NAME} · unofficial opinion poll
        </span>
      </div>
    </div>
  );
}
