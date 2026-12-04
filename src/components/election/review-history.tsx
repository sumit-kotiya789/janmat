import { CheckCircle2, FilePenLine, Send, XCircle } from "lucide-react";
import type { ElectionSnapshot } from "@/lib/elections/dto";
import { formatDateTime } from "@/lib/utils";

type ReviewAction = {
  id: string;
  action: "APPROVE" | "REJECT" | "REQUEST_CHANGES";
  comment: string | null;
  candidateFlags: unknown;
  createdAt: Date;
  reviewer: { name: string; role: string };
};
type Revision = { id: string; version: number; snapshot: unknown; createdAt: Date };

export type CandidateFlag = { candidateId: string; candidateName?: string; field: "photo" | "content"; note: string };

export function flagsOf(a: { candidateFlags: unknown }): CandidateFlag[] {
  return Array.isArray(a.candidateFlags) ? (a.candidateFlags as CandidateFlag[]) : [];
}

const ACTION = {
  APPROVE: { icon: CheckCircle2, label: "Approved", cls: "text-live" },
  REJECT: { icon: XCircle, label: "Rejected", cls: "text-destructive" },
  REQUEST_CHANGES: { icon: FilePenLine, label: "Changes requested", cls: "text-upcoming" },
} as const;

/** Latest reviewer feedback with per-candidate flags. */
export function ReviewFeedback({ action }: { action: ReviewAction }) {
  const meta = ACTION[action.action];
  const flags = flagsOf(action);
  return (
    <div className="border-upcoming/40 bg-upcoming/10 rounded-[1.5rem] border p-5" role="note">
      <p className={`flex items-center gap-2 font-semibold ${meta.cls}`}>
        <meta.icon className="size-5" /> {meta.label} by {action.reviewer.name} · {formatDateTime(action.createdAt)}
      </p>
      {action.comment ? <p className="mt-3 whitespace-pre-line">{action.comment}</p> : null}
      {flags.length ? (
        <ul className="mt-4 space-y-2">
          {flags.map((f, i) => (
            <li key={i} className="bg-card rounded-xl px-3 py-2 text-sm">
              <span className="font-semibold">{f.candidateName ?? "Candidate"}</span>{" "}
              <span className="text-muted-foreground">({f.field === "photo" ? "photo" : "text"})</span>: {f.note}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Submissions and review decisions, newest first, with expandable snapshots of each submitted revision. */
export function ReviewTimeline({ revisions, actions }: { revisions: Revision[]; actions: ReviewAction[] }) {
  const items = [
    ...revisions.map((r) => ({ kind: "rev" as const, at: r.createdAt, r })),
    ...actions.map((a) => ({ kind: "act" as const, at: a.createdAt, a })),
  ].sort((x, y) => y.at.getTime() - x.at.getTime());

  if (!items.length) return <p className="text-muted-foreground text-sm">No submissions yet.</p>;

  return (
    <ol className="border-border relative space-y-5 border-l-2 pl-6">
      {items.map((it) => {
        if (it.kind === "rev") {
          const snap = it.r.snapshot as ElectionSnapshot;
          return (
            <li key={`r-${it.r.id}`} className="relative">
              <span className="bg-primary text-primary-foreground absolute top-0.5 -left-[2.1rem] flex size-6 items-center justify-center rounded-full">
                <Send className="size-3" />
              </span>
              <p className="font-semibold">Submitted revision {it.r.version}</p>
              <p className="text-muted-foreground text-xs">{formatDateTime(it.at)}</p>
              <details className="border-border bg-card mt-2 rounded-xl border px-3 py-2 text-sm">
                <summary className="text-muted-foreground cursor-pointer">What was submitted</summary>
                <dl className="mt-2 grid gap-1 sm:grid-cols-[120px_1fr]">
                  <dt className="text-muted-foreground">Title</dt>
                  <dd>{snap.title}</dd>
                  <dt className="text-muted-foreground">Window</dt>
                  <dd>
                    {formatDateTime(snap.startAt, snap.timezone)} → {formatDateTime(snap.endAt, snap.timezone)}
                  </dd>
                  <dt className="text-muted-foreground">Candidates</dt>
                  <dd>{snap.candidates.map((c) => c.name).join(", ")}</dd>
                </dl>
              </details>
            </li>
          );
        }
        const meta = ACTION[it.a.action];
        return (
          <li key={`a-${it.a.id}`} className="relative">
            <span className="bg-card ring-border absolute top-0.5 -left-[2.1rem] flex size-6 items-center justify-center rounded-full ring-2">
              <meta.icon className={`size-4 ${meta.cls}`} />
            </span>
            <p className="font-semibold">
              {meta.label} <span className="text-muted-foreground font-normal">by {it.a.reviewer.name}</span>
            </p>
            <p className="text-muted-foreground text-xs">{formatDateTime(it.at)}</p>
            {it.a.comment ? <p className="mt-1 text-sm whitespace-pre-line">{it.a.comment}</p> : null}
            {flagsOf(it.a).length ? (
              <p className="text-muted-foreground mt-1 text-xs">{flagsOf(it.a).length} candidate note(s)</p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
