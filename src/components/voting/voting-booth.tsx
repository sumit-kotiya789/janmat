"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { BarChart3, CalendarClock, Fingerprint, Loader2, Lock, Share2, ShieldCheck, Vote } from "lucide-react";
import { toast } from "sonner";
import { CandidateCard } from "@/components/candidate/candidate-card";
import { CandidateModal } from "@/components/voting/candidate-modal";
import { useOverlay } from "@/components/voting/use-overlay";
import { Portal } from "@/components/voting/portal";
import { CheckDraw } from "@/components/animation/check-draw";
import { api, ApiError } from "@/lib/api-client";
import type { CandidateView, ElectionView } from "@/lib/elections/dto";
import { cn, formatDateTime, readableOn } from "@/lib/utils";

type Phase = "choose" | "confirm" | "submitting" | "done";

/** Browser fingerprint (FingerprintJS open source, runs locally; monitoring ping disabled). */
function useFingerprint() {
  const promise = useRef<Promise<string> | null>(null);
  const get = () => {
    promise.current ??= import("@fingerprintjs/fingerprintjs")
      .then((m) => m.default.load({ monitoring: false }))
      .then((agent) => agent.get())
      .then((r) => r.visitorId);
    return promise.current;
  };
  useEffect(() => {
    // Warm up while the voter reads the ballot.
    // Safari has no requestIdleCallback.
    const idle = "requestIdleCallback" in window;
    const id = idle ? requestIdleCallback(() => get()) : window.setTimeout(() => get(), 300);
    return () => (idle ? cancelIdleCallback(id) : clearTimeout(id));
  }, []);
  return get;
}

async function celebrate(canvas: HTMLCanvasElement, colors: string[]) {
  const { default: confetti } = await import("canvas-confetti");
  // Own canvas, no worker: keeps the strict CSP (no blob: workers) intact.
  const fire = confetti.create(canvas, { resize: true, useWorker: false, disableForReducedMotion: true });
  const burst = (x: number, angle: number) =>
    fire({ particleCount: 70, spread: 70, startVelocity: 55, angle, origin: { x, y: 0.75 }, colors, ticks: 260 });
  burst(0.15, 60);
  burst(0.85, 120);
  setTimeout(() => fire({ particleCount: 120, spread: 120, origin: { y: 0.55 }, colors, scalar: 1.1 }), 260);
}

/**
 * The ballot. Pick a candidate (animated selection ring), confirm in a slide-up sheet,
 * then a confetti + checkmark success state. Read-only when voting isn't open.
 */
export function VotingBooth({
  election,
  formToken,
  alreadyVoted,
  resultsVisibleNow,
}: {
  election: ElectionView;
  formToken: string;
  alreadyVoted: boolean;
  resultsVisibleNow: boolean;
}) {
  const router = useRouter();
  const getFingerprint = useFingerprint();
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState<CandidateView | null>(null);
  const [phase, setPhase] = useState<Phase>("choose");
  const [voted, setVoted] = useState(alreadyVoted);
  const [blocked, setBlocked] = useState<string | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);

  const live = election.status === "LIVE" && !election.frozenUntil;
  const canVote = live && !voted && !blocked;
  const choice = election.candidates.find((c) => c.id === selected) ?? null;

  async function cast() {
    if (!choice) return;
    setPhase("submitting");
    try {
      const fingerprint = await getFingerprint().catch(() => {
        throw new Error("We couldn't check this device. Disable strict tracking protection for this site and retry.");
      });
      await api("/api/vote", {
        body: { candidateId: choice.id, fingerprint, formToken, website: honeypot.current?.value ?? "" },
      });
      setVoted(true);
      setPhase("done");
    } catch (err) {
      const code = err instanceof ApiError ? (err.data?.code as string | undefined) : undefined;
      const message = err instanceof Error ? err.message : "Couldn't record your vote.";
      if (code === "ALREADY_VOTED" || code === "IP_LIMIT") {
        setBlocked(message);
        setPhase("choose");
        setSelected(null);
      } else if (code === "BALLOT_EXPIRED" || code === "CLOSED" || code === "NOT_OPEN" || code === "FROZEN") {
        toast.error(message);
        setPhase("choose");
        router.refresh();
      } else {
        toast.error(message);
        setPhase("confirm");
      }
    }
  }

  return (
    <section id="ballot" aria-labelledby="ballot-h" className="relative scroll-mt-24">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-stencil text-primary text-base tracking-[0.2em] uppercase">
            {canVote ? "Make your mark" : "On the ballot"}
          </p>
          <h2 id="ballot-h" className="font-display text-5xl leading-none font-extrabold sm:text-6xl">
            Candidates <span className="text-muted-foreground">({election.candidates.length})</span>
          </h2>
        </div>
        <BallotNotice election={election} voted={voted} blocked={blocked} resultsVisibleNow={resultsVisibleNow} />
      </div>

      {canVote ? (
        <p className="text-muted-foreground mb-6 flex items-center gap-2 text-sm">
          <Fingerprint className="size-4" aria-hidden="true" /> Tap a candidate to choose. Flip a card or open it to
          read the manifesto. You can change your mind until you confirm.
        </p>
      ) : null}

      <LayoutGroup id="ballot">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {election.candidates.map((c, i) => (
            <CandidateCard
              key={c.id}
              candidate={c}
              index={i}
              selected={selected === c.id}
              onSelect={canVote ? () => setSelected((s) => (s === c.id ? null : c.id)) : undefined}
              onOpen={() => setOpen(c)}
            />
          ))}
        </div>

        <Portal>
          <AnimatePresence>
            {open ? (
              <CandidateModal
                key={open.id}
                candidate={open}
                chosen={selected === open.id}
                onClose={() => setOpen(null)}
                onChoose={
                  canVote
                    ? () => {
                        setSelected(open.id);
                        setOpen(null);
                      }
                    : undefined
                }
              />
            ) : null}
          </AnimatePresence>
        </Portal>
      </LayoutGroup>

      {/* Floating action bar once someone is chosen */}
      <Portal>
        <AnimatePresence>
          {canVote && choice && phase === "choose" ? (
            <motion.div
              initial={{ y: 120, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 120, opacity: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
              className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4"
            >
              <div className="border-border bg-card/90 flex w-full max-w-xl items-center gap-3 rounded-[1.4rem] border p-2.5 pl-3 shadow-[0_30px_70px_-20px_rgba(15,12,36,0.55)] backdrop-blur-xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={choice.photoUrl}
                  alt=""
                  className="size-11 rounded-full object-cover ring-[3px]"
                  style={{ ["--tw-ring-color" as string]: choice.partyColor }}
                />
                <p className="min-w-0 flex-1 text-sm leading-tight">
                  <span className="text-muted-foreground block text-xs">Your choice</span>
                  <span className="block truncate font-bold">{choice.name}</span>
                </p>
                <motion.button
                  type="button"
                  onClick={() => setPhase("confirm")}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  className="bg-primary text-primary-foreground inline-flex h-11 items-center gap-2 rounded-xl px-5 font-bold shadow-[0_12px_30px_-12px_var(--primary)]"
                >
                  <Vote className="size-4" /> Review vote
                </motion.button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </Portal>

      <Portal>
        <AnimatePresence>
          {choice && phase !== "choose" ? (
            <ConfirmSheet
              candidate={choice}
              election={election}
              phase={phase}
              resultsVisibleNow={resultsVisibleNow}
              honeypot={honeypot}
              onCancel={() => {
                if (phase === "done") {
                  setPhase("choose");
                  setSelected(null);
                  router.refresh();
                } else if (phase === "confirm") setPhase("choose");
              }}
              onConfirm={cast}
            />
          ) : null}
        </AnimatePresence>
      </Portal>
    </section>
  );
}

function BallotNotice({
  election,
  voted,
  blocked,
  resultsVisibleNow,
}: {
  election: ElectionView;
  voted: boolean;
  blocked: string | null;
  resultsVisibleNow: boolean;
}) {
  const results = resultsVisibleNow ? (
    <Link href={`/elections/${election.slug}/results`} className="text-primary font-bold hover:underline">
      See results →
    </Link>
  ) : null;
  let body: React.ReactNode = null;
  let tone = "border-border bg-card";
  if (voted) {
    tone = "border-live/40 bg-live/10";
    body = (
      <>
        <ShieldCheck className="text-live size-5 shrink-0" />
        <span>
          <strong>Your vote is in.</strong> Thanks for taking part. {results}
        </span>
      </>
    );
  } else if (election.frozenUntil) {
    tone = "border-upcoming/50 bg-upcoming/10";
    body = (
      <>
        <Lock className="text-upcoming size-5 shrink-0" />
        <span>
          <strong>Paused for the election silence period.</strong> Voting and results in {election.seat.stateName} are
          paused until {formatDateTime(election.frozenUntil, election.timezone)}, as election law requires.
        </span>
      </>
    );
  } else if (blocked) {
    tone = "border-upcoming/50 bg-upcoming/10";
    body = (
      <>
        <Lock className="text-upcoming size-5 shrink-0" />
        <span>
          {blocked} {results}
        </span>
      </>
    );
  } else if (election.status === "APPROVED") {
    body = (
      <>
        <CalendarClock className="text-upcoming size-5 shrink-0" />
        <span>Voting hasn&apos;t opened yet. Read up on the candidates in the meantime.</span>
      </>
    );
  } else if (election.status === "CLOSED") {
    body = (
      <>
        <Lock className="text-muted-foreground size-5 shrink-0" />
        <span>
          Voting has closed.{" "}
          <Link href={`/elections/${election.slug}/results`} className="text-primary font-bold hover:underline">
            See the final results →
          </Link>
        </span>
      </>
    );
  }
  if (!body) return null;
  return (
    <motion.p
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      role="status"
      className={cn("flex max-w-md items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm", tone)}
    >
      {body}
    </motion.p>
  );
}

function ConfirmSheet({
  candidate: c,
  election,
  phase,
  resultsVisibleNow,
  honeypot,
  onCancel,
  onConfirm,
}: {
  candidate: CandidateView;
  election: ElectionView;
  phase: Phase;
  resultsVisibleNow: boolean;
  honeypot: React.RefObject<HTMLInputElement | null>;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useOverlay<HTMLDivElement>(true, onCancel);
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  const done = phase === "done";

  useEffect(() => {
    if (done && canvas.current && !reduce)
      void celebrate(canvas.current, [c.partyColor, "#ffb627", "#8b6dff", "#2fd8b4"]);
  }, [done, reduce, c.partyColor]);

  async function share() {
    const url = `${location.origin}/elections/${election.slug}`;
    try {
      if (navigator.share) await navigator.share({ title: election.title, text: "I just voted. Have you?", url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied");
      }
    } catch {
      /* share sheet dismissed */
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <motion.div
        className="absolute inset-0 bg-[#0f0c24]/65 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={phase === "submitting" ? undefined : onCancel}
      />
      <canvas ref={canvas} className="pointer-events-none fixed inset-0 z-[60] size-full" aria-hidden="true" />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-h"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 320, damping: 34 }}
        className="bg-card relative z-10 w-full max-w-lg rounded-t-[2.2rem] px-6 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:mb-6 sm:rounded-[2.2rem]"
        style={{ ["--party" as string]: c.partyColor }}
      >
        <div className="bg-border mx-auto mb-5 h-1.5 w-12 rounded-full" aria-hidden="true" />
        <AnimatePresence mode="wait" initial={false}>
          {done ? (
            <motion.div
              key="done"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center pb-2 text-center"
              role="status"
            >
              <CheckDraw className="size-24" />
              <h2 id="confirm-h" className="font-display mt-4 text-5xl leading-none font-extrabold">
                Your vote is in!
              </h2>
              <p className="text-muted-foreground mt-3 max-w-xs">
                You voted in <strong className="text-foreground">{election.title}</strong>. Votes are anonymous and
                can&apos;t be changed.
              </p>
              <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
                {resultsVisibleNow ? (
                  <Link
                    href={`/elections/${election.slug}/results`}
                    data-autofocus
                    className="bg-primary text-primary-foreground inline-flex h-12 items-center justify-center gap-2 rounded-xl font-bold transition hover:-translate-y-0.5"
                  >
                    <BarChart3 className="size-4" /> Live results
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={share}
                  data-autofocus={resultsVisibleNow ? undefined : true}
                  className={cn(
                    "border-border inline-flex h-12 items-center justify-center gap-2 rounded-xl border font-bold transition hover:-translate-y-0.5",
                    !resultsVisibleNow && "sm:col-span-2",
                  )}
                >
                  <Share2 className="size-4" /> Ask others to vote
                </button>
              </div>
              <button type="button" onClick={onCancel} className="text-muted-foreground mt-4 text-sm hover:underline">
                Close
              </button>
            </motion.div>
          ) : (
            <motion.form
              key="confirm"
              exit={{ opacity: 0, y: -12 }}
              onSubmit={(e) => {
                e.preventDefault();
                onConfirm();
              }}
            >
              <div className="flex items-center gap-4">
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.photoUrl} alt="" className="size-20 rounded-2xl object-cover" />
                  <motion.span
                    className="absolute -inset-1.5 rounded-[1.3rem] ring-4 ring-[var(--party)]"
                    initial={{ scale: 1.25, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.1 }}
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-muted-foreground text-sm">Cast your vote for</p>
                  <h2 id="confirm-h" className="font-display truncate text-4xl leading-none font-extrabold">
                    {c.name}
                  </h2>
                  {c.partyName ? <p className="text-sm font-semibold">{c.partyName}</p> : null}
                </div>
              </div>
              <div className="perforation my-6" />
              <ul className="text-muted-foreground space-y-1.5 text-sm">
                <li className="flex gap-2">
                  <ShieldCheck className="text-live mt-0.5 size-4 shrink-0" /> Anonymous: we never store your name, IP
                  address or device details.
                </li>
                <li className="flex gap-2">
                  <Lock className="mt-0.5 size-4 shrink-0" /> Final: votes can&apos;t be changed once cast.
                </li>
              </ul>
              {/* Honeypot: hidden from people and assistive tech; bots tend to fill it. */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
                <label>
                  Website
                  <input ref={honeypot} name="website" type="text" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={phase === "submitting"}
                  className="border-border hover:bg-muted h-13 rounded-xl border px-5 font-semibold transition disabled:opacity-50"
                >
                  Change
                </button>
                <motion.button
                  type="submit"
                  data-autofocus
                  disabled={phase === "submitting"}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  className="inline-flex h-13 items-center justify-center gap-2 rounded-xl bg-[var(--party)] text-lg font-extrabold shadow-[0_18px_40px_-18px_var(--party)] disabled:opacity-80"
                  style={{ color: readableOn(c.partyColor) }}
                >
                  {phase === "submitting" ? (
                    <>
                      <Loader2 className="size-5 animate-spin" /> Recording…
                    </>
                  ) : (
                    <>
                      <Vote className="size-5" /> Cast my vote
                    </>
                  )}
                </motion.button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
