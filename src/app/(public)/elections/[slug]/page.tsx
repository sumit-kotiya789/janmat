import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { BarChart3, ScrollText } from "lucide-react";
import { getPublicElection } from "@/lib/elections/queries";
import { resultsVisible } from "@/lib/elections/results";
import { hasVoted } from "@/lib/voting/service";
import { issueFormToken } from "@/lib/voting/form-token";
import { VOTER_COOKIE } from "@/lib/constants";
import { ElectionHero } from "@/components/election/election-hero";
import { ElectionCountdown } from "@/components/election/election-countdown";
import { VotingBooth } from "@/components/voting/voting-booth";
import { Reveal } from "@/components/animation/reveal";
import { formatNumber } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await getPublicElection((await params).slug);
  if (!data) return { title: "Election not found" };
  return {
    title: data.view.title,
    description: data.view.description.slice(0, 160),
    openGraph: { title: data.view.title, description: data.view.description.slice(0, 160) },
  };
}

export default async function ElectionPage({ params }: Props) {
  const data = await getPublicElection((await params).slug);
  if (!data) notFound();
  const { view } = data;
  const voterToken = (await cookies()).get(VOTER_COOKIE)?.value;
  const voted = view.status === "LIVE" && (await hasVoted(view.id, voterToken));
  const showResults = resultsVisible(view.status, view.resultsVisibility);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-14 px-4 pt-6 pb-32 sm:px-6">
      <ElectionHero election={view}>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-6">
          <ElectionCountdown status={view.status} startAt={view.startAt} endAt={view.endAt} />
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold ring-1 ring-white/20">
              {formatNumber(data.votes)} vote{data.votes === 1 ? "" : "s"} cast
            </span>
            {showResults ? (
              <Link
                href={`/elections/${view.slug}/results`}
                className="text-ink inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold transition hover:-translate-y-0.5"
              >
                <BarChart3 className="size-4" /> {view.status === "CLOSED" ? "Final results" : "Live results"}
              </Link>
            ) : null}
          </div>
        </div>
      </ElectionHero>

      <Reveal className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <h2 className="font-display text-4xl font-extrabold">What&apos;s this vote about?</h2>
          <p className="text-muted-foreground mt-3 max-w-[68ch] text-lg whitespace-pre-line">{view.description}</p>
        </div>
        {view.rules ? (
          <aside className="border-border bg-card rounded-[1.6rem] border p-5">
            <p className="flex items-center gap-2 font-bold">
              <ScrollText className="text-primary size-4" /> Rules
            </p>
            <p className="text-muted-foreground mt-2 text-sm whitespace-pre-line">{view.rules}</p>
          </aside>
        ) : null}
      </Reveal>

      <VotingBooth
        election={view}
        formToken={issueFormToken(view.id)}
        alreadyVoted={voted}
        resultsVisibleNow={showResults}
      />
    </div>
  );
}
