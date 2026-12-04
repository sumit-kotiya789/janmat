"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Crown, LockKeyhole, Radio, Trophy, Vote } from "lucide-react";
import { CountUp } from "@/components/animation/count-up";
import { Countdown } from "@/components/election/countdown";
import { StatusBadge } from "@/components/election/status-badge";
import type { ResultsPayload, ResultRow } from "@/lib/elections/results";
import { cn, formatDateTime } from "@/lib/utils";

const ResultsDonut = dynamic(() => import("@/components/results/results-donut"), {
  ssr: false,
  loading: () => <div className="bg-muted/60 aspect-square w-full animate-pulse rounded-full" />,
});

const POLL_MS = 5000;

/** Live results: polls while voting is open, animates every change, highlights the leader. */
export function ResultsBoard({ slug, initial }: { slug: string; initial: ResultsPayload }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [updated, setUpdated] = useState<string | null>(null);

  useEffect(() => {
    if (data.status !== "LIVE") return;
    let stop = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/results/${slug}`, { cache: "no-store" });
        if (!res.ok || stop) return;
        const next = (await res.json()) as ResultsPayload;
        setData(next);
        setUpdated(new Date().toLocaleTimeString());
        if (next.status !== "LIVE") router.refresh();
      } catch {
        /* offline: try again next tick */
      }
    };
    const t = setInterval(tick, POLL_MS);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [data.status, slug, router]);

  const ranked = [...data.rows].sort((a, b) => b.votes - a.votes);
  const leaders = ranked.filter((r) => data.leaders.includes(r.id));
  const closed = data.status === "CLOSED";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={data.status} />
          {data.status === "LIVE" ? (
            <span
              className="text-muted-foreground inline-flex items-center gap-1.5 text-xs font-semibold"
              aria-live="polite"
            >
              <Radio className="text-live size-3.5" /> Live · updates every 5 s{updated ? ` · ${updated}` : ""}
            </span>
          ) : null}
        </div>
        {data.status === "LIVE" ? (
          <Countdown
            target={data.endAt}
            label="Voting closes in"
            onDone={() => setTimeout(() => router.refresh(), 1500)}
            className="text-sm"
          />
        ) : null}
      </div>

      {!data.visible ? (
        <Sealed data={data} slug={slug} />
      ) : (
        <>
          <AnimatePresence mode="popLayout">
            {leaders.length ? (
              <LeaderCard key={leaders.map((l) => l.id).join()} leaders={leaders} closed={closed} />
            ) : null}
          </AnimatePresence>
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
            <section aria-labelledby="standings" className="border-border bg-card rounded-[2rem] border p-5 sm:p-7">
              <h2 id="standings" className="font-display mb-5 text-3xl font-extrabold">
                Standings
              </h2>
              <LayoutGroup>
                <ol className="space-y-4">
                  {ranked.map((r, i) => (
                    <ResultBar key={r.id} row={r} rank={i + 1} leading={data.leaders.includes(r.id)} />
                  ))}
                </ol>
              </LayoutGroup>
            </section>
            <section
              aria-label="Vote share"
              className="border-border bg-card flex flex-col items-center rounded-[2rem] border p-6"
            >
              <h2 className="font-display mb-4 self-start text-3xl font-extrabold">Share</h2>
              <ResultsDonut rows={ranked} total={data.totalVotes} />
              <ul className="mt-5 w-full space-y-1.5 text-sm">
                {ranked.map((r) => (
                  <li key={r.id} className="flex items-center gap-2">
                    <span className="size-3 rounded-full" style={{ background: r.partyColor }} aria-hidden="true" />
                    <span className="flex-1 truncate">{r.name}</span>
                    <span className="font-semibold tabular-nums">{r.pct}%</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function LeaderCard({ leaders, closed }: { leaders: ResultRow[]; closed: boolean }) {
  const tie = leaders.length > 1;
  const lead = leaders[0]!;
  return (
    <motion.section
      layout
      initial={{ opacity: 0, y: 24, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ type: "spring", stiffness: 240, damping: 26 }}
      aria-label={closed ? "Winner" : "Leader"}
      className="bg-ink relative isolate overflow-hidden rounded-[2rem] p-6 text-white sm:p-8"
      style={{ ["--party" as string]: lead.partyColor }}
    >
      <div
        className="absolute inset-0 -z-10 opacity-70"
        style={{
          background:
            "radial-gradient(60% 90% at 85% 10%, color-mix(in oklab, var(--party) 70%, transparent), transparent 70%), radial-gradient(50% 70% at 0% 100%, color-mix(in oklab, #ffb627 35%, transparent), transparent 70%)",
        }}
      />
      <div className="grain absolute inset-0 -z-10" />
      <div className="flex flex-wrap items-center gap-6">
        <div className="flex -space-x-6">
          {leaders.slice(0, 3).map((l, i) => (
            <motion.div
              key={l.id}
              initial={{ rotate: -8, scale: 0.8 }}
              animate={{ rotate: i % 2 ? 4 : -4, scale: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 12, delay: i * 0.08 }}
              className="relative"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={l.photoUrl}
                alt=""
                className="size-28 rounded-[1.6rem] object-cover ring-4 sm:size-32"
                style={{ ["--tw-ring-color" as string]: l.partyColor }}
              />
            </motion.div>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-stencil flex items-center gap-2 text-lg tracking-[0.2em] text-[#ffb627] uppercase">
            {closed ? <Trophy className="size-5" /> : <Crown className="size-5" />}
            {tie ? (closed ? "A tie" : "Neck and neck") : closed ? "Winner" : "Leading"}
          </p>
          <h2 className="font-display text-5xl leading-[0.9] font-extrabold sm:text-6xl">
            {leaders.map((l) => l.name).join(" & ")}
          </h2>
          {!tie && lead.partyName ? <p className="mt-1 text-white/70">{lead.partyName}</p> : null}
        </div>
        <div className="text-right">
          <p className="font-display text-6xl leading-none font-extrabold tabular-nums sm:text-7xl">
            <CountUp value={lead.pct} decimals={1} suffix="%" />
          </p>
          <p className="text-white/70">
            <CountUp value={lead.votes} /> {lead.votes === 1 ? "vote" : "votes"}
            {tie ? " each" : ""}
          </p>
        </div>
      </div>
    </motion.section>
  );
}

function ResultBar({ row: r, rank, leading }: { row: ResultRow; rank: number; leading: boolean }) {
  return (
    <motion.li layout transition={{ type: "spring", stiffness: 300, damping: 30 }} className="flex items-center gap-3">
      <span className="text-muted-foreground w-5 text-right text-sm font-bold tabular-nums">{rank}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={r.photoUrl}
        alt=""
        className={cn("size-12 shrink-0 rounded-xl object-cover", leading && "ring-[3px]")}
        style={{ ["--tw-ring-color" as string]: r.partyColor }}
      />
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <p className="truncate font-semibold">
            {r.name}
            {leading ? <Crown className="ml-1.5 inline size-4 text-[#e0a100]" aria-label="leading" /> : null}
            {r.partyName ? <span className="text-muted-foreground ml-2 text-sm font-normal">{r.partyName}</span> : null}
          </p>
          <p className="shrink-0 text-sm tabular-nums">
            <CountUp value={r.votes} className="font-bold" /> · <CountUp value={r.pct} decimals={1} suffix="%" />
          </p>
        </div>
        <div className="bg-muted h-3.5 overflow-hidden rounded-full">
          <motion.div
            className="h-full rounded-full"
            style={{
              background: `linear-gradient(90deg, color-mix(in oklab, ${r.partyColor} 70%, white), ${r.partyColor})`,
            }}
            initial={{ width: 0 }}
            animate={{ width: `${Math.max(r.pct, r.votes ? 1.5 : 0)}%` }}
            transition={{ type: "spring", stiffness: 70, damping: 18 }}
          />
        </div>
      </div>
    </motion.li>
  );
}

function Sealed({ data, slug }: { data: ResultsPayload; slug: string }) {
  return (
    <section className="border-border bg-card relative overflow-hidden rounded-[2rem] border p-8 text-center sm:p-14">
      <div className="mesh-bg absolute inset-0 opacity-20" />
      <div className="relative flex flex-col items-center">
        <motion.div
          initial={{ rotate: -12, scale: 0.8 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 12 }}
          className="bg-ink flex size-20 items-center justify-center rounded-3xl text-white"
        >
          <LockKeyhole className="size-9" />
        </motion.div>
        <h2 className="font-display mt-6 text-5xl leading-none font-extrabold">
          {data.frozenUntil ? "Results are paused" : "Results are sealed"}
        </h2>
        <p className="text-muted-foreground mt-3 max-w-md">
          {data.frozenUntil
            ? `Election law bans publishing poll results around polling day, so voting and results in this state are paused until ${formatDateTime(data.frozenUntil, "Asia/Kolkata")}.`
            : data.status === "APPROVED"
              ? "Voting hasn't started yet."
              : "The organiser chose to reveal the count when voting closes. Check back then."}
        </p>
        {data.frozenUntil ? null : (
          <>
            <p className="font-display mt-8 text-7xl leading-none font-extrabold tabular-nums">
              <CountUp value={data.totalVotes} />
            </p>
            <p className="text-muted-foreground text-sm font-semibold">votes cast so far</p>
          </>
        )}
        {data.status !== "CLOSED" && !data.frozenUntil ? (
          <Link
            href={`/elections/${slug}`}
            className="bg-primary text-primary-foreground mt-8 inline-flex h-12 items-center gap-2 rounded-xl px-6 font-bold transition hover:-translate-y-0.5"
          >
            <Vote className="size-4" /> Go to the ballot
          </Link>
        ) : null}
      </div>
    </section>
  );
}
