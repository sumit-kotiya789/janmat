"use client";

import Link from "next/link";
import { useRef } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { ArrowRight, Search, Sparkles } from "lucide-react";
import { CountUp } from "@/components/animation/count-up";
import { InkDrop } from "@/components/layout/logo";
import { BallotArt } from "@/components/layout/ballot-art";

type Stats = { elections: number; votes: number; liveNow: number };

/** Floating decoration that drifts with scroll (depth) and with the pointer. */
function Shape({
  children,
  className,
  depth,
  scroll,
  mx,
  my,
  rotate = 0,
}: {
  children: React.ReactNode;
  className: string;
  depth: number;
  scroll: MotionValue<number>;
  mx: MotionValue<number>;
  my: MotionValue<number>;
  rotate?: number;
}) {
  const y = useTransform(scroll, [0, 1], [0, -260 * depth]);
  const x = useTransform(mx, (v) => v * 40 * depth);
  const y2 = useTransform(my, (v) => v * 30 * depth);
  const yy = useTransform([y, y2] as MotionValue<number>[], ([a, b]) => (a as number) + (b as number));
  return (
    <motion.div aria-hidden="true" className={`pointer-events-none absolute ${className}`} style={{ x, y: yy }}>
      <div className="animate-[float_7s_ease-in-out_infinite]" style={{ ["--r" as string]: `${rotate}deg` }}>
        {children}
      </div>
    </motion.div>
  );
}

const Check = () => (
  <svg viewBox="0 0 48 48" className="size-full">
    <circle cx="24" cy="24" r="22" fill="var(--live)" />
    <path
      d="M14 25l7 7 13-14"
      fill="none"
      stroke="white"
      strokeWidth="5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
const Rosette = () => (
  <svg viewBox="0 0 64 64" className="size-full">
    {Array.from({ length: 12 }, (_, i) => (
      <ellipse key={i} cx="32" cy="14" rx="7" ry="13" fill="var(--marigold)" transform={`rotate(${i * 30} 32 32)`} />
    ))}
    <circle cx="32" cy="32" r="11" fill="#ff8a3d" />
  </svg>
);
const Slip = () => (
  <div className="ticket h-full w-full rounded-xl bg-white p-3 shadow-xl">
    <div className="bg-ink/80 h-2 w-2/3 rounded-full" />
    <div className="perforation my-3" />
    {[0, 1, 2].map((i) => (
      <div key={i} className="mb-2 flex items-center gap-2">
        <span className="size-3 rounded-sm border-2 border-[#16123a]/70" />
        <span className="h-1.5 flex-1 rounded-full bg-[#16123a]/15" />
      </div>
    ))}
  </div>
);

export function Hero({ stats }: { stats: Stats }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const titleY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 140]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0]);
  const mx = useSpring(useMotionValue(0), { stiffness: 60, damping: 18 });
  const my = useSpring(useMotionValue(0), { stiffness: 60, damping: 18 });
  const still = useMotionValue(0);
  const s = reduce ? still : scrollYProgress;
  const artY = useTransform(s, [0, 1], [0, -120]);

  return (
    <section
      ref={ref}
      onPointerMove={(e) => {
        if (reduce) return;
        mx.set(e.clientX / window.innerWidth - 0.5);
        my.set(e.clientY / window.innerHeight - 0.5);
      }}
      className="relative isolate -mt-16 overflow-hidden pt-16"
    >
      <div className="mesh-bg grain absolute inset-0 -z-20 opacity-70" />
      <div className="from-background absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t to-transparent" />

      <Shape className="right-[6%] bottom-[16%] size-16 sm:size-20" depth={0.9} scroll={s} mx={mx} my={my} rotate={-12}>
        <Check />
      </Shape>
      <Shape
        className="top-[12%] right-[8%] hidden size-24 md:block"
        depth={0.6}
        scroll={s}
        mx={mx}
        my={my}
        rotate={14}
      >
        <Rosette />
      </Shape>
      <Shape
        className="top-[9%] left-[53%] hidden h-28 w-24 lg:block"
        depth={1.2}
        scroll={s}
        mx={mx}
        my={my}
        rotate={-8}
      >
        <Slip />
      </Shape>
      <Shape className="right-[42%] bottom-[12%] size-12" depth={1.5} scroll={s} mx={mx} my={my} rotate={8}>
        <InkDrop className="size-full" />
      </Shape>

      <div className="mx-auto grid min-h-[calc(100svh-4rem)] max-w-7xl items-center gap-12 px-4 pt-10 pb-24 sm:px-6 lg:grid-cols-[1.15fr_0.85fr]">
        <motion.div style={{ y: titleY, opacity: fade }}>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-card/70 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold shadow-sm ring-1 ring-black/5 backdrop-blur"
          >
            <Sparkles className="text-primary size-4" /> Janmat for all 4,123 Vidhan Sabha seats
          </motion.p>
          <h1 className="font-display mt-6 text-[clamp(4.2rem,11vw,9.5rem)] leading-[0.82] font-extrabold tracking-tight">
            {["Every", "voice,"].map((w, i) => (
              <motion.span
                key={w}
                className="mr-[0.2em] inline-block"
                initial={{ opacity: 0, y: 60, rotate: 4 }}
                animate={{ opacity: 1, y: 0, rotate: 0 }}
                transition={{ type: "spring", stiffness: 120, damping: 16, delay: 0.1 + i * 0.12 }}
              >
                {w}
              </motion.span>
            ))}
            <br />
            <motion.span
              className="text-gradient-ink relative inline-block"
              initial={{ opacity: 0, y: 60 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 120, damping: 16, delay: 0.36 }}
            >
              counted.
              <motion.svg
                viewBox="0 0 300 20"
                className="absolute top-[96%] left-0 w-full"
                aria-hidden="true"
                initial={{ pathLength: 0 }}
              >
                <motion.path
                  d="M4 14 C 80 4, 160 4, 296 10"
                  fill="none"
                  stroke="var(--marigold)"
                  strokeWidth="6"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.9, delay: 0.8, ease: "easeInOut" }}
                />
              </motion.svg>
            </motion.span>
          </h1>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.55 }}
            className="text-muted-foreground mt-8 max-w-xl text-lg sm:text-xl"
          >
            Find your Vidhan Sabha seat and say who you back. No sign-up, one vote each, results that count up live. An
            unofficial opinion poll, not an official election.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
            className="mt-9 flex flex-wrap gap-3"
          >
            <form action="/seats" method="get" role="search" className="flex w-full max-w-xl gap-2">
              <label htmlFor="hero-q" className="sr-only">
                Search your Vidhan Sabha seat
              </label>
              <div className="relative flex-1">
                <Search
                  className="text-muted-foreground absolute top-1/2 left-4 size-5 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="hero-q"
                  name="q"
                  type="search"
                  required
                  minLength={2}
                  placeholder="Seat or district, e.g. Lucknow / लखनऊ"
                  className="bg-card h-14 w-full rounded-2xl pr-4 pl-12 text-lg shadow-sm ring-1 ring-black/10 outline-none focus-visible:ring-4 focus-visible:ring-[var(--primary)]/40"
                />
              </div>
              <button
                type="submit"
                className="group bg-primary text-primary-foreground inline-flex h-14 items-center gap-2 rounded-2xl px-6 text-lg font-bold shadow-[0_18px_40px_-14px_var(--primary)] transition hover:-translate-y-1"
              >
                Find
                <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
              </button>
            </form>
            <Link
              href="/seats"
              className="text-muted-foreground hover:text-foreground inline-flex h-10 items-center text-sm font-semibold underline-offset-4 hover:underline"
            >
              Or find it on the map
            </Link>
          </motion.div>
          <dl className="mt-14 grid max-w-lg grid-cols-3 gap-6">
            {[
              { label: "Polls run", value: stats.elections },
              { label: "Votes cast", value: stats.votes },
              { label: "Live right now", value: stats.liveNow },
            ].map((st) => (
              <div key={st.label}>
                <dd className="font-display text-5xl leading-none font-extrabold tabular-nums">
                  <CountUp value={st.value} />
                </dd>
                <dt className="text-muted-foreground mt-1 text-sm font-semibold">{st.label}</dt>
              </div>
            ))}
          </dl>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, rotate: 8, y: 40 }}
          animate={{ opacity: 1, rotate: 0, y: 0 }}
          transition={{ type: "spring", stiffness: 70, damping: 14, delay: 0.3 }}
          style={{ y: artY }}
          className="hidden lg:block"
        >
          <BallotArt />
        </motion.div>
      </div>
    </section>
  );
}
