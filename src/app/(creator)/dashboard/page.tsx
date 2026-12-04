import type { Metadata } from "next";
import Link from "next/link";
import { MailWarning, Plus, Users, Vote } from "lucide-react";
import { db } from "@/lib/db";
import { requirePageRole } from "@/lib/auth/guard";
import { effectiveStatus } from "@/lib/elections/status";
import { StatusBadge } from "@/components/election/status-badge";
import { Stagger, StaggerItem } from "@/components/animation/reveal";
import { buttonVariants } from "@/components/ui/button";
import { cn, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "My campaigns" };

export default async function DashboardPage() {
  const user = await requirePageRole("CREATOR", "/login");
  const elections = await db.election.findMany({
    where: { creatorId: user.id },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      startAt: true,
      endAt: true,
      timezone: true,
      bannerUrl: true,
      updatedAt: true,
      candidates: { select: { photoUrl: true, id: true }, orderBy: { sortOrder: "asc" }, take: 4 },
      _count: { select: { candidates: true, votes: true } },
      reviewActions: { orderBy: { createdAt: "desc" }, take: 1, select: { comment: true, action: true } },
    },
  });

  return (
    <div className="space-y-8">
      {!user.emailVerified ? (
        <div
          className="border-upcoming/40 bg-upcoming/10 flex flex-wrap items-center gap-3 rounded-2xl border p-4"
          role="alert"
        >
          <MailWarning className="text-upcoming size-5" />
          <p className="flex-1 text-sm">
            <strong>Confirm your email to create campaigns.</strong> We sent a link and a code to {user.email}.
          </p>
          <Link href="/verify-email" className={cn(buttonVariants({ variant: "outline" }), "rounded-xl")}>
            Enter code
          </Link>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-muted-foreground text-sm font-semibold">Hi {user.name.split(" ")[0]}</p>
          <h1 className="font-display text-6xl leading-none font-extrabold">Your campaigns</h1>
        </div>
        {user.emailVerified ? (
          <Link
            href="/dashboard/elections/new"
            className={cn(
              buttonVariants(),
              "h-11 rounded-xl px-5 shadow-[0_10px_30px_-10px_var(--primary)] transition hover:-translate-y-0.5",
            )}
          >
            <Plus /> New election
          </Link>
        ) : null}
      </div>

      {elections.length === 0 ? (
        <div className="border-border bg-card relative overflow-hidden rounded-[2rem] border p-10 text-center sm:p-16">
          <div className="mesh-bg absolute inset-0 opacity-25" />
          <div className="relative">
            <p className="font-display text-5xl font-extrabold">Start your first ballot</p>
            <p className="text-muted-foreground mx-auto mt-3 max-w-md">
              Add the details, upload your candidates, and send it for a quick review. Voters just need the link.
            </p>
            {user.emailVerified ? (
              <Link href="/dashboard/elections/new" className={cn(buttonVariants(), "mt-6 h-11 rounded-xl px-5")}>
                <Plus /> Create an election
              </Link>
            ) : null}
          </div>
        </div>
      ) : (
        <Stagger className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {elections.map((e) => {
            const status = effectiveStatus(e);
            const last = e.reviewActions[0];
            return (
              <StaggerItem key={e.id}>
                <Link
                  href={`/dashboard/elections/${e.id}`}
                  className="group border-border bg-card flex h-full flex-col overflow-hidden rounded-[1.6rem] border transition duration-300 hover:-translate-y-1 hover:shadow-[0_30px_60px_-30px_rgba(22,18,58,0.45)]"
                >
                  <div className="bg-ink relative h-32 overflow-hidden">
                    {e.bannerUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={e.bannerUrl}
                        alt=""
                        className="size-full object-cover opacity-80 transition duration-700 group-hover:scale-105"
                      />
                    ) : (
                      <div className="mesh-bg size-full opacity-80" />
                    )}
                    <StatusBadge status={status} className="bg-background/85 absolute top-3 left-3" />
                  </div>
                  <div className="flex flex-1 flex-col gap-3 p-5">
                    <h2 className="font-display text-3xl leading-none font-extrabold">{e.title}</h2>
                    <p className="text-muted-foreground text-xs">
                      {formatDateTime(e.startAt, e.timezone)} → {formatDateTime(e.endAt, e.timezone)}
                    </p>
                    {(status === "REJECTED" || status === "CHANGES_REQUESTED") && last?.comment ? (
                      <p className="bg-upcoming/10 line-clamp-2 rounded-xl px-3 py-2 text-sm">“{last.comment}”</p>
                    ) : null}
                    <div className="mt-auto flex items-center justify-between pt-2">
                      <div className="flex -space-x-2">
                        {e.candidates.map((c) =>
                          c.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              key={c.id}
                              src={c.photoUrl}
                              alt=""
                              className="ring-card size-8 rounded-full object-cover ring-2"
                            />
                          ) : (
                            <span key={c.id} className="bg-muted ring-card size-8 rounded-full ring-2" />
                          ),
                        )}
                      </div>
                      <div className="text-muted-foreground flex items-center gap-3 text-xs">
                        <span className="inline-flex items-center gap-1">
                          <Users className="size-3.5" /> {e._count.candidates}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Vote className="size-3.5" /> {e._count.votes}
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              </StaggerItem>
            );
          })}
        </Stagger>
      )}
    </div>
  );
}
