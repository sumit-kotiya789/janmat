import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowDown, ArrowLeft, BarChart3, ScrollText } from "lucide-react";
import type { getPublicElection } from "@/lib/elections/queries";
import { resultsVisible } from "@/lib/elections/results";
import { hasVoted } from "@/lib/voting/service";
import { issueFormToken } from "@/lib/voting/form-token";
import { seatGlobe } from "@/lib/seats/geo";
import { VOTER_COOKIE } from "@/lib/constants";
import { ElectionHeadline } from "@/components/election/election-hero";
import { ElectionCountdown } from "@/components/election/election-countdown";
import { SeatStage } from "@/components/seats/seat-stage";
import { VotingBooth } from "@/components/voting/voting-booth";
import { Reveal } from "@/components/animation/reveal";
import { formatNumber } from "@/lib/utils";

type Data = NonNullable<Awaited<ReturnType<typeof getPublicElection>>>;

/**
 * A public election: the globe flies to its seat behind the headline, then the description and the
 * ballot. The election page and its seat page both render this.
 */
export async function ElectionBody({ data }: { data: Data }) {
  const { view } = data;
  const voterToken = (await cookies()).get(VOTER_COOKIE)?.value;
  const [voted, globe] = await Promise.all([
    view.status === "LIVE" ? hasVoted(view.id, voterToken) : false,
    seatGlobe(view.seat),
  ]);
  const showResults = !view.frozenUntil && resultsVisible(view.status, view.resultsVisibility);
  const canVote = view.status === "LIVE" && !view.frozenUntil && !voted;

  return (
    <>
      <SeatStage
        globe={globe}
        top={
          <Link
            href={`/${view.seat.stateSlug}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold ring-1 ring-white/15 backdrop-blur-md hover:bg-white/20"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> {view.seat.stateName}
            <span className="text-white/60">
              · #{view.seat.number} · {view.seat.district} district
            </span>
          </Link>
        }
      >
        <ElectionHeadline election={view}>
          <div className="mt-2 flex flex-wrap items-end gap-x-8 gap-y-5">
            <ElectionCountdown status={view.status} startAt={view.startAt} endAt={view.endAt} />
            <div className="flex flex-wrap items-center gap-3">
              {canVote ? (
                <a
                  href="#ballot"
                  className="bg-primary text-primary-foreground shadow-primary/40 inline-flex h-12 items-center gap-2 rounded-full px-6 text-base font-bold shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl"
                >
                  Cast your vote <ArrowDown className="size-4" aria-hidden="true" />
                </a>
              ) : null}
              {data.votes !== null ? (
                <span className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold ring-1 ring-white/20 backdrop-blur">
                  {formatNumber(data.votes)} vote{data.votes === 1 ? "" : "s"} cast
                </span>
              ) : null}
              {showResults ? (
                <Link
                  href={`/elections/${view.slug}/results`}
                  className="text-ink inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold transition hover:-translate-y-0.5"
                >
                  <BarChart3 className="size-4" /> {view.status === "CLOSED" ? "Final results" : "Live results"}
                </Link>
              ) : null}
            </div>
          </div>
        </ElectionHeadline>
      </SeatStage>

      <div className="mx-auto w-full max-w-7xl space-y-14 px-4 pt-14 sm:px-6">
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
      </div>
    </>
  );
}
