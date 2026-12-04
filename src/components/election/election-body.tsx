import Link from "next/link";
import { cookies } from "next/headers";
import { BarChart3, ScrollText } from "lucide-react";
import type { getPublicElection } from "@/lib/elections/queries";
import { resultsVisible } from "@/lib/elections/results";
import { hasVoted } from "@/lib/voting/service";
import { issueFormToken } from "@/lib/voting/form-token";
import { VOTER_COOKIE } from "@/lib/constants";
import { ElectionHero } from "@/components/election/election-hero";
import { ElectionCountdown } from "@/components/election/election-countdown";
import { VotingBooth } from "@/components/voting/voting-booth";
import { Reveal } from "@/components/animation/reveal";
import { formatNumber } from "@/lib/utils";

type Data = NonNullable<Awaited<ReturnType<typeof getPublicElection>>>;

/** Hero, description and ballot of a public election: the election page and its seat page both render this. */
export async function ElectionBody({ data }: { data: Data }) {
  const { view } = data;
  const voterToken = (await cookies()).get(VOTER_COOKIE)?.value;
  const voted = view.status === "LIVE" && (await hasVoted(view.id, voterToken));
  const showResults = !view.frozenUntil && resultsVisible(view.status, view.resultsVisibility);

  return (
    <>
      <ElectionHero election={view}>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-6">
          <ElectionCountdown status={view.status} startAt={view.startAt} endAt={view.endAt} />
          <div className="flex flex-wrap items-center gap-3">
            {data.votes !== null ? (
              <span className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold ring-1 ring-white/20">
                {formatNumber(data.votes)} vote{data.votes === 1 ? "" : "s"} cast
              </span>
            ) : null}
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
          <h2 className="font-display text-4xl font-extrabold">What&apos;s this poll about?</h2>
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
    </>
  );
}
