import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, GitCompareArrows } from "lucide-react";
import { getPrivateElection } from "@/lib/elections/queries";
import { diffSnapshots } from "@/lib/elections/diff";
import type { ElectionSnapshot } from "@/lib/elections/dto";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/elections/status";
import { HttpError } from "@/lib/http-error";
import type { AuthUser } from "@/lib/rbac";
import { StatusPill } from "@/components/admin/status-pill";
import { ReviewFeedback, ReviewTimeline } from "@/components/election/review-history";
import { ReviewWorkspace } from "@/components/review/review-workspace";
import { formatDateTime } from "@/lib/utils";

/** One campaign under review: summary, what changed since the last submission, workspace and history. */
export async function ReviewDetail({ user, id, basePath }: { user: AuthUser; id: string; basePath: string }) {
  const e = await getPrivateElection(user, id).catch((err) => {
    if (err instanceof HttpError && err.status === 404) notFound();
    throw err;
  });
  // Drafts are private to the organiser until submitted.
  if (e.status === "DRAFT") notFound();

  const [latest, previous] = e.revisions; // newest first
  const changes =
    latest && previous
      ? diffSnapshots(previous.snapshot as ElectionSnapshot, latest.snapshot as ElectionSnapshot)
      : null;
  const priorFeedback = e.status === "PENDING_REVIEW" ? e.reviewActions[0] : undefined;

  return (
    <div className="space-y-6">
      <Link
        href={basePath}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Back to queue
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <StatusPill tone={STATUS_TONE[e.effective]} label={STATUS_LABEL[e.effective]} />
            {latest ? <span className="text-muted-foreground text-xs">Revision {latest.version}</span> : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{e.title}</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            By {e.creator.name} · {e.category} · submitted {e.submittedAt ? formatDateTime(e.submittedAt) : "—"}
          </p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Opens</dt>
          <dd>{formatDateTime(e.startAt, e.timezone)}</dd>
          <dt className="text-muted-foreground">Closes</dt>
          <dd>{formatDateTime(e.endAt, e.timezone)}</dd>
          <dt className="text-muted-foreground">Results</dt>
          <dd>{e.resultsVisibility === "LIVE" ? "Live while voting" : "After voting closes"}</dd>
          <dt className="text-muted-foreground">Link</dt>
          <dd className="font-mono text-xs leading-5">/elections/{e.slug}</dd>
        </dl>
      </div>

      {changes ? (
        <div className="border-primary/30 bg-primary/5 rounded-xl border p-4 text-sm">
          <p className="flex items-center gap-2 font-semibold">
            <GitCompareArrows className="text-primary size-4" /> Changed since revision {previous!.version}
          </p>
          {changes.length ? (
            <ul className="mt-2 list-disc space-y-0.5 pl-5">
              {changes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground mt-1">Nothing changed. It was resubmitted as-is.</p>
          )}
        </div>
      ) : null}

      {priorFeedback ? (
        <div>
          <p className="text-muted-foreground mb-2 text-xs font-semibold tracking-wider uppercase">
            Last feedback to the organiser
          </p>
          <ReviewFeedback action={priorFeedback} />
        </div>
      ) : null}

      <ReviewWorkspace election={e.view} canDecide={e.status === "PENDING_REVIEW"} queueHref={basePath} />

      <section aria-labelledby="hist-h" className="max-w-2xl">
        <h2 id="hist-h" className="mb-4 text-lg font-semibold">
          History
        </h2>
        <ReviewTimeline revisions={e.revisions} actions={e.reviewActions} />
      </section>
    </div>
  );
}
