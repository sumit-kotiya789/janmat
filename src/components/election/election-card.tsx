"use client";

import Link from "next/link";
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { ArrowUpRight, Users, Vote } from "lucide-react";
import { StatusBadge } from "@/components/election/status-badge";
import type { PublicElectionCard } from "@/lib/elections/queries";
import { formatNumber } from "@/lib/utils";

function timeLabel(e: PublicElectionCard, now: number) {
  const fmt = (ms: number) => {
    const h = Math.round(ms / 3_600_000);
    if (h < 1) return `${Math.max(1, Math.round(ms / 60_000))} min`;
    if (h < 48) return `${h} h`;
    return `${Math.round(h / 24)} days`;
  };
  if (e.status === "LIVE") return `Closes in ${fmt(new Date(e.endAt).getTime() - now)}`;
  if (e.status === "APPROVED") return `Opens in ${fmt(new Date(e.startAt).getTime() - now)}`;
  return `Closed ${new Date(e.endAt).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })}`;
}

/** Public election card: 3D tilt toward the pointer, a glow that follows it, pulsing status badge. */
export function ElectionCard({ election: e, now }: { election: PublicElectionCard; now: number }) {
  const reduce = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const rx = useSpring(useTransform(py, [0, 1], [7, -7]), { stiffness: 220, damping: 22 });
  const ry = useSpring(useTransform(px, [0, 1], [-9, 9]), { stiffness: 220, damping: 22 });
  const gx = useTransform(px, (v) => `${v * 100}%`);
  const gy = useTransform(py, (v) => `${v * 100}%`);
  const glow = useMotionTemplate`radial-gradient(420px circle at ${gx} ${gy}, color-mix(in oklab, var(--primary) 28%, transparent), transparent 60%)`;

  function onMove(ev: React.PointerEvent<HTMLElement>) {
    if (reduce || ev.pointerType !== "mouse") return;
    const r = ev.currentTarget.getBoundingClientRect();
    px.set((ev.clientX - r.left) / r.width);
    py.set((ev.clientY - r.top) / r.height);
  }
  function reset() {
    px.set(0.5);
    py.set(0.5);
  }

  return (
    <div className="[perspective:1100px]">
      <motion.article
        onPointerMove={onMove}
        onPointerLeave={reset}
        style={reduce ? undefined : { rotateX: rx, rotateY: ry }}
        whileTap={{ scale: 0.985 }}
        className="group border-border bg-card relative flex h-full flex-col overflow-hidden rounded-[1.75rem] border shadow-[0_24px_60px_-36px_rgba(22,18,58,0.55)] transition-shadow duration-500 [transform-style:preserve-3d] hover:shadow-[0_40px_80px_-30px_rgba(91,46,230,0.45)]"
      >
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: glow }}
        />
        <div className="bg-ink relative h-40 overflow-hidden">
          {e.bannerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={e.bannerUrl}
              alt=""
              loading="lazy"
              className="size-full object-cover opacity-80 transition duration-700 group-hover:scale-105"
            />
          ) : (
            <div className="mesh-bg grain size-full opacity-90" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
          <StatusBadge status={e.status} className="absolute top-4 left-4 bg-black/35 text-white ring-white/25" />
          <span className="absolute top-4 right-4 rounded-full bg-black/35 px-2.5 py-1 text-[11px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-md">
            {e.seat.name}, {e.seat.stateName}
          </span>
          <div className="absolute bottom-3 left-4 flex -space-x-2.5" style={{ transform: "translateZ(30px)" }}>
            {e.candidates.map((c) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={c.id}
                src={c.photoUrl}
                alt=""
                loading="lazy"
                className="size-10 rounded-full object-cover ring-[3px]"
                style={{ ["--tw-ring-color" as string]: c.partyColor }}
              />
            ))}
            {e._count.candidates > e.candidates.length ? (
              <span className="flex size-10 items-center justify-center rounded-full bg-white text-xs font-bold text-black ring-[3px] ring-white">
                +{e._count.candidates - e.candidates.length}
              </span>
            ) : null}
          </div>
        </div>
        <div className="perforation" />
        <div className="flex flex-1 flex-col gap-3 p-5" style={{ transform: "translateZ(20px)" }}>
          <h3 className="font-display text-[1.9rem] leading-[0.95] font-extrabold">
            <Link
              href={`/elections/${e.slug}`}
              className="after:absolute after:inset-0 after:z-20 focus-visible:outline-none"
            >
              {e.title}
            </Link>
          </h3>
          <p className="text-muted-foreground line-clamp-2 text-sm">{e.description}</p>
          <div className="text-muted-foreground mt-auto flex items-center justify-between pt-2 text-xs font-semibold">
            <span suppressHydrationWarning>{timeLabel(e, now)}</span>
            <span className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Users className="size-3.5" aria-hidden="true" /> {e._count.candidates}
                <span className="sr-only">candidates</span>
              </span>
              {e._count.votes !== null ? (
                <span className="inline-flex items-center gap-1">
                  <Vote className="size-3.5" aria-hidden="true" /> {formatNumber(e._count.votes)}
                  <span className="sr-only">votes</span>
                </span>
              ) : null}
              <ArrowUpRight className="text-foreground size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </div>
        </div>
        <span className="ring-primary pointer-events-none absolute inset-0 z-30 rounded-[1.75rem] ring-offset-2 group-has-[:focus-visible]:ring-4" />
      </motion.article>
    </div>
  );
}
