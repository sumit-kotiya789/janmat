import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BarChart3, ExternalLink, Hourglass, PencilLine, Users, Vote } from "lucide-react";
import { requirePageRole } from "@/lib/auth/guard";
import { getPrivateElection } from "@/lib/elections/queries";
import { StatusBadge } from "@/components/election/status-badge";
import { ReviewFeedback, ReviewTimeline } from "@/components/election/review-history";
import { SharePanel } from "@/components/creator/share-panel";
import { DeleteElectionButton } from "@/components/creator/delete-election-button";
import { ElectionPreview } from "@/components/election/election-preview";
import { buttonVariants } from "@/components/ui/button";
import { appUrl } from "@/lib/mail";
import { can } from "@/lib/rbac";
import { HttpError } from "@/lib/http-error";
import { cn, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Campaign" };

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageRole("CREATOR", "/login");
  const { id } = await params;
  const e = await getPrivateElection(user, id).catch((err) => {
    if (err instanceof HttpError && err.status === 404) notFound();
    throw err;
  });
  const status = e.effective;
  const isPublic = ["APPROVED", "LIVE", "CLOSED"].includes(status);
  const latestFeedback = e.reviewActions[0];

  return (
    <div className="space-y-8">
      <Link
        href="/dashboard"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> All campaigns
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          <StatusBadge status={status} />
          <h1 className="font-display text-5xl leading-none font-extrabold sm:text-6xl">{e.title}</h1>
          <p className="text-muted-foreground text-sm">
            {formatDateTime(e.startAt, e.timezone)} → {formatDateTime(e.endAt, e.timezone)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can.editElection(user, e) ? (
            <Link href={`/dashboard/elections/${e.id}/edit`} className={cn(buttonVariants(), "rounded-xl")}>
              <PencilLine /> {e.status === "DRAFT" ? "Continue editing" : "Edit and resubmit"}
            </Link>
          ) : null}
          {isPublic ? (
            <Link href={`/elections/${e.slug}`} className={cn(buttonVariants({ variant: "outline" }), "rounded-xl")}>
              <ExternalLink /> Public page
            </Link>
          ) : null}
          {isPublic ? (
            <Link
              href={`/elections/${e.slug}/results`}
              className={cn(buttonVariants({ variant: "outline" }), "rounded-xl")}
            >
              <BarChart3 /> Results
            </Link>
          ) : null}
          {can.deleteElection(user, e) ? (
            <DeleteElectionButton id={e.id} title={e.title} redirectTo="/dashboard" />
          ) : null}
        </div>
      </div>

      {status === "PENDING_REVIEW" ? (
        <div className="border-primary/30 bg-primary/5 flex items-start gap-3 rounded-[1.5rem] border p-5">
          <Hourglass className="text-primary mt-0.5 size-5" />
          <div>
            <p className="font-semibold">Waiting for a reviewer</p>
            <p className="text-muted-foreground text-sm">
              Submitted {e.submittedAt ? formatDateTime(e.submittedAt) : "recently"}. It&apos;s locked for editing until
              a decision is made — we&apos;ll email you.
            </p>
          </div>
        </div>
      ) : null}

      {(status === "REJECTED" || status === "CHANGES_REQUESTED") && latestFeedback ? (
        <ReviewFeedback action={latestFeedback} />
      ) : null}

      {status === "SUSPENDED" ? (
        <div className="border-destructive/40 bg-destructive/10 rounded-[1.5rem] border p-5">
          <p className="text-destructive font-semibold">Suspended by an administrator</p>
          <p className="text-sm">This election is hidden from the public. Contact the site team for details.</p>
        </div>
      ) : null}

      {isPublic ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { icon: Vote, label: "Votes cast", value: e._count.votes },
              { icon: Users, label: "Candidates", value: e.candidates.length },
              {
                icon: Hourglass,
                label: status === "APPROVED" ? "Opens" : status === "LIVE" ? "Closes" : "Closed",
                value: formatDateTime(status === "APPROVED" ? e.startAt : e.endAt, e.timezone),
              },
            ].map((s) => (
              <div key={s.label} className="border-border bg-card rounded-2xl border p-5">
                <s.icon className="text-primary size-5" />
                <p className="font-display mt-3 text-4xl font-extrabold tabular-nums">{s.value}</p>
                <p className="text-muted-foreground text-sm">{s.label}</p>
              </div>
            ))}
          </div>
          <SharePanel url={appUrl(`/elections/${e.slug}`)} embedUrl={appUrl(`/embed/${e.slug}`)} title={e.title} />
        </>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="preview-title" className="min-w-0">
          <h2 id="preview-title" className="font-display mb-4 text-3xl font-extrabold">
            Ballot preview
          </h2>
          <ElectionPreview election={e.view} compact />
        </section>
        <section aria-labelledby="history-title">
          <h2 id="history-title" className="font-display mb-4 text-3xl font-extrabold">
            Review history
          </h2>
          <ReviewTimeline revisions={e.revisions} actions={e.reviewActions} />
        </section>
      </div>
    </div>
  );
}
