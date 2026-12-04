"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ExternalLink, FilePenLine, Flag, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { ElectionPreview } from "@/components/election/election-preview";
import { api, ApiError } from "@/lib/api-client";
import type { CandidateFlag, ElectionView } from "@/lib/elections/dto";
import { cn } from "@/lib/utils";

type Action = "APPROVE" | "REQUEST_CHANGES" | "REJECT";
type Draft = Omit<CandidateFlag, "candidateId" | "candidateName">;

const ACTIONS: { key: Action; label: string; hint: string; icon: typeof CheckCircle2; cls: string }[] = [
  {
    key: "APPROVE",
    label: "Approve",
    hint: "Goes public and opens on schedule.",
    icon: CheckCircle2,
    cls: "peer-checked:border-live peer-checked:bg-live/10 [&_svg]:text-live",
  },
  {
    key: "REQUEST_CHANGES",
    label: "Request changes",
    hint: "Organiser edits and resubmits.",
    icon: FilePenLine,
    cls: "peer-checked:border-upcoming peer-checked:bg-upcoming/10 [&_svg]:text-upcoming",
  },
  {
    key: "REJECT",
    label: "Reject",
    hint: "Not suitable for the platform.",
    icon: XCircle,
    cls: "peer-checked:border-destructive peer-checked:bg-destructive/10 [&_svg]:text-destructive",
  },
];

const CONFIRM: Record<Action, { title: string; body: string; cta: string }> = {
  APPROVE: {
    title: "Approve this election?",
    body: "It becomes public right away and voting opens at the scheduled time. The organiser gets the share link by email.",
    cta: "Approve",
  },
  REQUEST_CHANGES: {
    title: "Send it back for changes?",
    body: "The organiser sees your comment and candidate notes, edits the campaign and submits it again.",
    cta: "Request changes",
  },
  REJECT: {
    title: "Reject this election?",
    body: "The organiser is told why. They can still edit and resubmit if the problem can be fixed.",
    cta: "Reject",
  },
};

const LINK_LABEL: Record<string, string> = {
  website: "Website",
  x: "X",
  instagram: "Instagram",
  facebook: "Facebook",
  linkedin: "LinkedIn",
};

/** Staff review: the public preview, every candidate in full with optional flags, and the decision form. */
export function ReviewWorkspace({
  election,
  canDecide,
  queueHref,
}: {
  election: ElectionView;
  canDecide: boolean;
  queueHref: string;
}) {
  const router = useRouter();
  const [action, setAction] = useState<Action | null>(null);
  const [comment, setComment] = useState("");
  const [flags, setFlags] = useState<Record<string, Draft>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const flagList = Object.entries(flags).map(([candidateId, f]) => ({ candidateId, ...f }));

  function toggleFlag(id: string) {
    setFlags((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = { field: "content", note: "" };
      return next;
    });
  }

  function validate() {
    const e: Record<string, string> = {};
    if (!action) e.action = "Choose a decision.";
    if (action && action !== "APPROVE" && comment.trim().length < 5) {
      e.comment = "Explain the decision so the organiser knows what to change.";
    }
    for (const f of flagList) if (f.note.trim().length < 3) e[`flag-${f.candidateId}`] = "Add a short note.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit() {
    if (!action) return;
    setBusy(true);
    try {
      await api(`/api/elections/${election.id}/review`, {
        body: { action, comment: comment.trim(), candidateFlags: action === "APPROVE" ? [] : flagList },
      });
      toast.success(
        action === "APPROVE" ? "Approved. The organiser has been emailed." : "Decision sent to the organiser.",
      );
      router.push(queueHref);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save the decision.");
      if (err instanceof ApiError && err.status === 409) router.refresh();
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-10">
        <section aria-labelledby="preview-h">
          <h2 id="preview-h" className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
            Public preview
          </h2>
          <div className="border-border bg-background rounded-[1.75rem] border p-4 sm:p-6">
            <ElectionPreview election={election} />
          </div>
        </section>

        <section aria-labelledby="cands-h" className="space-y-4">
          <h2 id="cands-h" className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
            Candidates in full ({election.candidates.length})
          </h2>
          {election.candidates.map((c, i) => {
            const flag = flags[c.id];
            const links = Object.entries(c.links).filter(([, v]) => v);
            return (
              <article
                key={c.id}
                className={cn(
                  "border-border bg-card rounded-2xl border p-4 transition-colors sm:p-5",
                  flag && "border-upcoming ring-upcoming/30 ring-2",
                )}
              >
                <div className="flex flex-wrap items-start gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.photoUrl} alt={`Photo of ${c.name}`} className="size-24 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="text-muted-foreground text-xs">#{i + 1}</p>
                    <h3 className="text-lg leading-tight font-semibold">{c.name}</h3>
                    <p className="text-muted-foreground flex items-center gap-2 text-sm">
                      <span className="size-3 rounded-full" style={{ background: c.partyColor }} aria-hidden="true" />
                      {c.partyName ?? "Independent"}
                      {c.partyLogoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.partyLogoUrl} alt="Party logo" className="size-6 rounded object-contain" />
                      ) : null}
                    </p>
                    {c.tagline ? <p className="mt-1 text-sm italic">“{c.tagline}”</p> : null}
                  </div>
                  {canDecide ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={flag ? "secondary" : "outline"}
                      aria-pressed={!!flag}
                      onClick={() => toggleFlag(c.id)}
                    >
                      <Flag /> {flag ? "Flagged" : "Flag"}
                    </Button>
                  ) : null}
                </div>
                <div className="mt-4 grid gap-4 text-sm md:grid-cols-2">
                  <div>
                    <p className="text-muted-foreground mb-1 text-xs font-semibold uppercase">Bio</p>
                    <p className="whitespace-pre-line">
                      {c.bio ?? <span className="text-muted-foreground">None</span>}
                    </p>
                    {links.length ? (
                      <ul className="mt-3 space-y-1">
                        {links.map(([k, v]) => (
                          <li key={k} className="truncate">
                            <span className="text-muted-foreground">{LINK_LABEL[k] ?? k}: </span>
                            <a href={v} target="_blank" rel="noopener noreferrer nofollow" className="text-primary">
                              {v}
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  <div>
                    <p className="text-muted-foreground mb-1 text-xs font-semibold uppercase">Manifesto</p>
                    {c.manifestoHtml ? (
                      <div className="prose-ink" dangerouslySetInnerHTML={{ __html: c.manifestoHtml }} />
                    ) : (
                      <p className="text-muted-foreground">None</p>
                    )}
                  </div>
                </div>
                <AnimatePresence initial={false}>
                  {flag ? (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="border-border mt-4 flex flex-wrap items-start gap-2 border-t pt-4">
                        <select
                          aria-label={`What needs fixing for ${c.name}`}
                          value={flag.field}
                          onChange={(e) =>
                            setFlags((p) => ({ ...p, [c.id]: { ...flag, field: e.target.value as Draft["field"] } }))
                          }
                          className="border-input bg-background h-9 rounded-lg border px-2 text-sm"
                        >
                          <option value="content">Text</option>
                          <option value="photo">Photo</option>
                        </select>
                        <div className="min-w-56 flex-1">
                          <Input
                            value={flag.note}
                            maxLength={500}
                            placeholder="What should the organiser fix?"
                            aria-label={`Note for ${c.name}`}
                            aria-invalid={!!errors[`flag-${c.id}`]}
                            onChange={(e) => setFlags((p) => ({ ...p, [c.id]: { ...flag, note: e.target.value } }))}
                          />
                          {errors[`flag-${c.id}`] ? (
                            <p className="text-destructive mt-1 text-xs">{errors[`flag-${c.id}`]}</p>
                          ) : null}
                        </div>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </article>
            );
          })}
        </section>
      </div>

      <aside className="xl:sticky xl:top-20 xl:self-start">
        {canDecide ? (
          <form
            className="border-border bg-card space-y-4 rounded-2xl border p-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (validate()) setConfirming(true);
            }}
          >
            <h2 className="font-semibold">Decision</h2>
            <fieldset className="space-y-2" aria-describedby={errors.action ? "action-err" : undefined}>
              <legend className="sr-only">Decision</legend>
              {ACTIONS.map((a) => (
                <label key={a.key} className="block cursor-pointer">
                  <input
                    type="radio"
                    name="action"
                    value={a.key}
                    checked={action === a.key}
                    onChange={() => setAction(a.key)}
                    className="peer sr-only"
                  />
                  <span
                    className={cn(
                      "border-border peer-focus-visible:ring-ring/50 flex items-start gap-3 rounded-xl border p-3 transition-colors peer-focus-visible:ring-3",
                      a.cls,
                    )}
                  >
                    <a.icon className="mt-0.5 size-5 shrink-0" />
                    <span>
                      <span className="block text-sm font-semibold">{a.label}</span>
                      <span className="text-muted-foreground block text-xs">{a.hint}</span>
                    </span>
                  </span>
                </label>
              ))}
              {errors.action ? (
                <p id="action-err" className="text-destructive text-xs">
                  {errors.action}
                </p>
              ) : null}
            </fieldset>
            <div>
              <label htmlFor="review-comment" className="mb-1 block text-sm font-medium">
                Comment to the organiser{" "}
                <span className="text-muted-foreground font-normal">
                  {action === "APPROVE" || !action ? "(optional)" : "(required)"}
                </span>
              </label>
              <Textarea
                id="review-comment"
                rows={5}
                maxLength={4000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                aria-invalid={!!errors.comment}
                placeholder={
                  action === "REJECT" ? "Why can't this be approved?" : "What should change? Be specific and kind."
                }
              />
              {errors.comment ? <p className="text-destructive mt-1 text-xs">{errors.comment}</p> : null}
            </div>
            {flagList.length ? (
              <p className="text-muted-foreground text-xs">
                {flagList.length} candidate note{flagList.length === 1 ? "" : "s"} will be sent
                {action === "APPROVE" ? " (ignored when approving)" : ""}.
              </p>
            ) : null}
            <Button type="submit" className="h-10 w-full" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : null} Continue
            </Button>
          </form>
        ) : (
          <div className="border-border bg-card space-y-3 rounded-2xl border p-5 text-sm">
            <h2 className="font-semibold">No decision needed</h2>
            <p className="text-muted-foreground">
              This campaign isn&apos;t waiting for review. Decisions are listed in the history below.
            </p>
            {["APPROVED", "LIVE", "CLOSED"].includes(election.status) ? (
              <a
                href={`/elections/${election.slug}`}
                target="_blank"
                rel="noreferrer"
                className="text-primary inline-flex items-center gap-1 font-semibold"
              >
                Open public page <ExternalLink className="size-3.5" />
              </a>
            ) : null}
          </div>
        )}
      </aside>

      <AlertDialog open={confirming} onOpenChange={(o) => !busy && setConfirming(o)}>
        <AlertDialogContent>
          {action ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>{CONFIRM[action].title}</AlertDialogTitle>
                <AlertDialogDescription>{CONFIRM[action].body}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={busy}>Back</AlertDialogCancel>
                <AlertDialogAction
                  variant={action === "REJECT" ? "destructive" : "default"}
                  onClick={submit}
                  disabled={busy}
                >
                  {busy ? <Loader2 className="animate-spin" /> : null} {CONFIRM[action].cta}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          ) : null}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
