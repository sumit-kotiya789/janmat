"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { BookOpen, RotateCcw } from "lucide-react";
import type { CandidateView } from "@/lib/elections/dto";
import { cn } from "@/lib/utils";

/**
 * Ballot candidate card: photo zoom on hover, party badge, flips to show bio + manifesto excerpt.
 * `layoutId`s let the photo and name morph into the detail modal.
 */
export function CandidateCard({
  candidate: c,
  selected = false,
  onSelect,
  onOpen,
  disabled,
  index = 0,
}: {
  candidate: CandidateView;
  selected?: boolean;
  onSelect?: () => void;
  onOpen?: () => void;
  disabled?: boolean;
  index?: number;
}) {
  const [flipped, setFlipped] = useState(false);
  const selectable = Boolean(onSelect) && !disabled;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.5, delay: Math.min(index, 8) * 0.06, ease: [0.22, 1, 0.36, 1] }}
      className="relative [perspective:1400px]"
      style={{ ["--party" as string]: c.partyColor }}
    >
      {selected ? (
        <motion.div
          layoutId="selection-ring"
          className="pointer-events-none absolute -inset-2 z-10 rounded-[2rem] ring-4 ring-[var(--party)]"
          style={{
            boxShadow: "0 0 0 8px color-mix(in oklab, var(--party) 22%, transparent), 0 24px 60px -20px var(--party)",
          }}
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
        />
      ) : null}
      <motion.div
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ type: "spring", stiffness: 160, damping: 20 }}
        className="relative aspect-[3/4.3] [transform-style:preserve-3d]"
      >
        {/* front */}
        <div className="group border-border bg-card absolute inset-0 overflow-hidden rounded-[1.6rem] border shadow-[0_20px_50px_-30px_rgba(22,18,58,0.45)] [backface-visibility:hidden]">
          <motion.div layoutId={`cand-photo-${c.id}`} className="absolute inset-x-0 top-0 h-[70%] overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element -- already resized WebP from our upload pipeline */}
            <img
              src={c.photoUrl}
              alt={`Photo of ${c.name}`}
              loading="lazy"
              className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.07]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/0 to-black/0" />
          </motion.div>
          {c.partyLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={c.partyLogoUrl}
              alt={c.partyName ? `${c.partyName} logo` : "Party logo"}
              className="absolute top-3 left-3 size-11 rounded-full bg-white object-contain p-1 shadow-md ring-2 ring-[var(--party)]"
            />
          ) : null}
          <span className="absolute top-[calc(70%-1px)] left-0 h-1.5 w-full bg-[var(--party)]" aria-hidden="true" />
          <div className="absolute inset-x-0 bottom-0 flex h-[30%] flex-col justify-center gap-1 px-5">
            <motion.h3
              layoutId={`cand-name-${c.id}`}
              className="font-display text-[1.7rem] leading-none font-extrabold"
            >
              {selectable ? (
                <button
                  type="button"
                  onClick={onSelect}
                  aria-pressed={selected}
                  className="text-left after:absolute after:inset-0 after:z-0 focus-visible:outline-none"
                >
                  {c.name}
                </button>
              ) : (
                c.name
              )}
            </motion.h3>
            {c.partyName ? (
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <span className="size-2.5 rounded-full bg-[var(--party)]" aria-hidden="true" />
                {c.partyName}
              </p>
            ) : null}
            {c.tagline ? <p className="text-muted-foreground line-clamp-1 text-sm">{c.tagline}</p> : null}
          </div>
          <button
            type="button"
            onClick={() => setFlipped(true)}
            className="absolute top-3 right-3 z-[1] inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/65"
          >
            <BookOpen className="size-3.5" /> Manifesto
          </button>
          {/* keyboard focus ring for the whole-card select button */}
          <span className="ring-offset-background pointer-events-none absolute inset-0 rounded-[1.6rem] ring-[var(--party)] ring-offset-2 group-has-[:focus-visible]:ring-4" />
        </div>

        {/* back */}
        <div
          className="border-border absolute inset-0 flex [transform:rotateY(180deg)] flex-col overflow-hidden rounded-[1.6rem] border p-5 [backface-visibility:hidden]"
          style={{
            background: "linear-gradient(160deg, color-mix(in oklab, var(--party) 22%, var(--card)), var(--card) 60%)",
          }}
          aria-hidden={!flipped}
        >
          <p className="font-display text-2xl leading-none font-extrabold">{c.name}</p>
          {c.partyName ? <p className="text-muted-foreground mt-1 text-sm font-semibold">{c.partyName}</p> : null}
          <div data-lenis-prevent className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1 text-sm">
            {c.bio ? <p className="text-foreground/90">{c.bio}</p> : null}
            {c.manifestoExcerpt ? (
              <div>
                <p className="text-muted-foreground mb-1 text-xs font-bold">Manifesto</p>
                <p className="text-foreground/85">{c.manifestoExcerpt}</p>
              </div>
            ) : null}
            {!c.bio && !c.manifestoExcerpt ? <p className="text-muted-foreground">No manifesto yet.</p> : null}
          </div>
          <div className="mt-4 flex gap-2">
            {onOpen ? (
              <button
                type="button"
                onClick={onOpen}
                tabIndex={flipped ? 0 : -1}
                className="bg-foreground text-background flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition hover:opacity-90"
              >
                Read in full
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setFlipped(false)}
              tabIndex={flipped ? 0 : -1}
              aria-label="Show photo side"
              className="border-border bg-card inline-flex items-center justify-center rounded-xl border px-3 py-2 text-sm"
            >
              <RotateCcw className="size-4" />
            </button>
          </div>
        </div>
      </motion.div>
      <span className={cn("sr-only")}>{selected ? `${c.name} selected` : ""}</span>
    </motion.div>
  );
}
