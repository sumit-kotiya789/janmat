"use client";

import { motion } from "framer-motion";
import { Check, ExternalLink, X } from "lucide-react";
import type { CandidateView } from "@/lib/elections/dto";
import { useOverlay } from "@/components/voting/use-overlay";
import { readableOn } from "@/lib/utils";

const LINK_LABEL: Record<string, string> = {
  website: "Website",
  x: "X",
  instagram: "Instagram",
  facebook: "Facebook",
  linkedin: "LinkedIn",
};

/** Full candidate profile. Photo and name morph out of the card via shared layoutIds. */
export function CandidateModal({
  candidate: c,
  onClose,
  onChoose,
  chosen,
}: {
  candidate: CandidateView;
  onClose: () => void;
  onChoose?: () => void;
  chosen?: boolean;
}) {
  const ref = useOverlay<HTMLDivElement>(true, onClose);
  const links = Object.entries(c.links).filter(([, v]) => v);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <motion.div
        className="absolute inset-0 bg-[#0f0c24]/70 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`cand-title-${c.id}`}
        className="bg-card relative z-10 flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[2rem] shadow-2xl sm:flex-row sm:rounded-[2rem]"
        style={{ ["--party" as string]: c.partyColor }}
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 40 }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
      >
        <motion.div
          layoutId={`cand-photo-${c.id}`}
          className="relative h-64 shrink-0 overflow-hidden sm:h-auto sm:w-[42%]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={c.photoUrl} alt={`Photo of ${c.name}`} className="size-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent sm:bg-gradient-to-r sm:from-transparent sm:to-black/10" />
          <span className="absolute bottom-0 left-0 h-1.5 w-full bg-[var(--party)] sm:top-0 sm:right-0 sm:left-auto sm:h-full sm:w-1.5" />
        </motion.div>
        <div data-lenis-prevent className="flex min-h-0 flex-1 flex-col overflow-y-auto p-6 sm:p-8">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="bg-muted hover:bg-muted/70 absolute top-4 right-4 z-10 rounded-full p-2 transition hover:rotate-90"
          >
            <X className="size-4" />
          </button>
          <div className="flex items-center gap-3">
            {c.partyLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={c.partyLogoUrl}
                alt=""
                className="size-12 rounded-full bg-white object-contain p-1 ring-2 ring-[var(--party)]"
              />
            ) : null}
            <div>
              <motion.h2
                id={`cand-title-${c.id}`}
                layoutId={`cand-name-${c.id}`}
                className="font-display pr-10 text-4xl leading-none font-extrabold sm:text-5xl"
              >
                {c.name}
              </motion.h2>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
                <span className="size-2.5 rounded-full bg-[var(--party)]" aria-hidden="true" />
                {c.partyName ?? "Independent"}
              </p>
            </div>
          </div>
          {c.tagline ? <p className="font-display mt-5 text-2xl leading-tight font-bold">“{c.tagline}”</p> : null}
          {c.bio ? <p className="text-muted-foreground mt-4 whitespace-pre-line">{c.bio}</p> : null}
          {c.manifestoHtml ? (
            <div className="mt-6">
              <p className="font-stencil text-primary text-sm tracking-[0.2em] uppercase">Manifesto</p>
              <div className="prose-ink mt-2" dangerouslySetInnerHTML={{ __html: c.manifestoHtml }} />
            </div>
          ) : null}
          {links.length ? (
            <ul className="mt-6 flex flex-wrap gap-2">
              {links.map(([k, v]) => (
                <li key={k}>
                  <a
                    href={v}
                    target="_blank"
                    rel="noopener noreferrer nofollow ugc"
                    className="border-border hover:bg-muted inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition"
                  >
                    {LINK_LABEL[k] ?? k} <ExternalLink className="size-3.5" />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
          {onChoose ? (
            <div className="bg-card sticky bottom-0 mt-8 pt-2">
              <motion.button
                type="button"
                data-autofocus
                onClick={onChoose}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
                className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--party)] text-base font-bold shadow-[0_16px_40px_-16px_var(--party)]"
                style={{ color: readableOn(c.partyColor) }}
              >
                {chosen ? <Check className="size-5" /> : null}
                {chosen ? "Selected" : `Choose ${c.name.split(" ")[0]}`}
              </motion.button>
            </div>
          ) : null}
        </div>
      </motion.div>
    </div>
  );
}
