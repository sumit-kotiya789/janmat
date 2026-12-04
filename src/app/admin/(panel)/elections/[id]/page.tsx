import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BarChart3, ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/guard";
import { getPrivateElection } from "@/lib/elections/queries";
import { canTransition, STATUS_LABEL, STATUS_TONE } from "@/lib/elections/status";
import { HttpError } from "@/lib/http-error";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill } from "@/components/admin/status-pill";
import { ElectionAdminActions } from "@/components/admin/admin-actions";
import { ElectionPreview } from "@/components/election/election-preview";
import { ReviewTimeline } from "@/components/election/review-history";
import { formatDateTime, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Election" };

export default async function AdminElectionPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePageRole("ADMIN", "/admin/login");
  const { id } = await params;
  const e = await getPrivateElection(admin, id).catch((err) => {
    if (err instanceof HttpError && err.status === 404) notFound();
    throw err;
  });
  const activity = await db.auditLog.findMany({
    where: { entityType: "Election", entityId: id },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { actor: { select: { name: true } } },
  });
  const isPublic = ["APPROVED", "LIVE", "CLOSED"].includes(e.effective);
  const voteCount = e._count.votes;

  return (
    <>
      <Link
        href="/admin/elections"
        className="text-muted-foreground hover:text-foreground mb-4 inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> All elections
      </Link>
      <PageHeader
        title={e.title}
        description={
          <>
            By {e.creator.name} ({e.creator.email}) · /{e.slug}
          </>
        }
        actions={<StatusPill tone={STATUS_TONE[e.effective]} label={STATUS_LABEL[e.effective]} />}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              { label: "Votes", value: formatNumber(voteCount) },
              { label: "Candidates", value: e.candidates.length },
              { label: "Opens", value: formatDateTime(e.startAt, e.timezone) },
              { label: "Closes", value: formatDateTime(e.endAt, e.timezone) },
            ].map((s) => (
              <div key={s.label} className="border-border bg-card rounded-xl border p-3">
                <p className="text-muted-foreground text-xs">{s.label}</p>
                <p className="mt-1 text-sm font-semibold">{s.value}</p>
              </div>
            ))}
          </div>
          {isPublic ? (
            <div className="flex flex-wrap gap-3 text-sm">
              <a
                href={`/elections/${e.slug}`}
                target="_blank"
                rel="noreferrer"
                className="text-primary inline-flex items-center gap-1 font-medium"
              >
                Public page <ExternalLink className="size-3.5" />
              </a>
              <a
                href={`/elections/${e.slug}/results`}
                target="_blank"
                rel="noreferrer"
                className="text-primary inline-flex items-center gap-1 font-medium"
              >
                Results <BarChart3 className="size-3.5" />
              </a>
            </div>
          ) : null}
          <section className="border-border bg-background rounded-2xl border p-4 sm:p-6" aria-label="Preview">
            <ElectionPreview election={e.view} />
          </section>
        </div>

        <aside className="space-y-4">
          <section className="border-border bg-card rounded-xl border p-4">
            <h2 className="mb-3 text-sm font-semibold">Moderation</h2>
            <ElectionAdminActions
              id={e.id}
              title={e.title}
              status={e.status}
              maxVotesPerIp={e.maxVotesPerIp}
              canEdit={can.editElection(admin, { ...e, voteCount })}
              canForceClose={canTransition(e.status, "CLOSED", "ADMIN") && e.effective !== "CLOSED"}
              canSuspend={canTransition(e.status, "SUSPENDED", "ADMIN")}
            />
            {!can.editElection(admin, { ...e, voteCount }) ? (
              <p className="text-muted-foreground mt-3 text-xs">
                Editing is disabled once votes exist, so nobody can change a ballot people have already voted on.
              </p>
            ) : null}
          </section>
          <section className="border-border bg-card rounded-xl border p-4">
            <h2 className="mb-3 text-sm font-semibold">Review history</h2>
            <ReviewTimeline revisions={e.revisions} actions={e.reviewActions} />
          </section>
          <section className="border-border bg-card rounded-xl border p-4">
            <h2 className="mb-3 text-sm font-semibold">Activity</h2>
            <ul className="divide-border divide-y text-sm">
              {activity.map((a) => (
                <li key={a.id} className="py-2">
                  <p>
                    <span className="font-medium">
                      {a.actor?.name ?? (a.actorRole === "SYSTEM" ? "System" : "Someone")}
                    </span>{" "}
                    <code className="bg-muted rounded px-1 text-xs">{a.action}</code>
                  </p>
                  <p className="text-muted-foreground text-xs">{formatDateTime(a.createdAt)}</p>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
