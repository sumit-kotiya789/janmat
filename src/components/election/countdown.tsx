"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

function Digit({ value, label }: { value: number; label: string }) {
  const text = String(value).padStart(2, "0");
  return (
    <div className="flex flex-col items-center">
      <div className="font-display relative h-[1.1em] overflow-hidden text-[2.4em] leading-none font-extrabold tabular-nums">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={text}
            initial={{ y: "-100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 26 }}
            className="block"
          >
            {text}
          </motion.span>
        </AnimatePresence>
      </div>
      <span className="text-muted-foreground mt-1 text-[0.7em] font-semibold">{label}</span>
    </div>
  );
}

/**
 * Ticks every second toward `target`. Calls `onDone` once when it reaches zero
 * (pages use that to refresh so the status flips from Upcoming → Live → Closed).
 */
export function Countdown({
  target,
  label,
  onDone,
  className,
}: {
  target: string;
  label: string;
  onDone?: () => void;
  className?: string;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start ticking only on the client to avoid hydration mismatch
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const remaining = now === null ? null : new Date(target).getTime() - now;
  useEffect(() => {
    if (remaining !== null && remaining <= 0) onDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining !== null && remaining <= 0]);

  const p = parts(remaining ?? 0);
  return (
    <div className={cn("text-base", className)} role="timer" aria-live="off">
      <p className="text-muted-foreground mb-2 text-sm font-semibold">{label}</p>
      <div className="flex items-start gap-3 sm:gap-4" aria-hidden={remaining === null}>
        {p.d > 0 ? <Digit value={p.d} label="days" /> : null}
        <Digit value={p.h} label="hrs" />
        <span className="font-display text-muted-foreground/50 text-[2.4em] leading-none font-bold">:</span>
        <Digit value={p.m} label="min" />
        <span className="font-display text-muted-foreground/50 text-[2.4em] leading-none font-bold">:</span>
        <Digit value={p.s} label="sec" />
      </div>
      <span className="sr-only">{remaining === null ? "" : `${p.d} days ${p.h} hours ${p.m} minutes remaining`}</span>
    </div>
  );
}
