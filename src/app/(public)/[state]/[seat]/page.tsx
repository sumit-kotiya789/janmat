import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BarChart3, PauseCircle } from "lucide-react";
import { getSeat } from "@/lib/seats/queries";
import { getPublicElection } from "@/lib/elections/queries";
import { toSeatRef } from "@/lib/elections/dto";
import { isFrozen } from "@/lib/seats/freeze";
import { seatGlobe } from "@/lib/seats/geo";
import { ElectionBody } from "@/components/election/election-body";
import { CreatePollButton } from "@/components/seats/create-poll-button";
import { SeatStage } from "@/components/seats/seat-stage";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import { formatDateTime } from "@/lib/utils";

type Props = { params: Promise<{ state: string; seat: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params;
  const data = await getSeat(p.state, p.seat);
  if (!data) return { title: "Seat not found" };
  const { seat } = data;
  const title = `${seat.name} Vidhan Sabha, ${seat.state.name}`;
  return { title, description: `Janmat opinion poll for ${title}.`, openGraph: { title } };
}

/** The shareable seat link: shows the current poll if there is one, otherwise invites people to start one. */
export default async function SeatPage({ params }: Props) {
  const p = await params;
  const data = await getSeat(p.state, p.seat);
  if (!data) notFound();
  const { seat, current, past } = data;
  const election = current ? await getPublicElection(current.slug) : null;
  const frozen = isFrozen(seat.state);
  const ref = toSeatRef(seat);

  return (
    <div className="pb-32">
      {election ? (
        <ElectionBody data={election} />
      ) : (
        <SeatStage
          globe={await seatGlobe(ref)}
          top={
            <Link
              href={`/${seat.state.slug}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold ring-1 ring-white/15 backdrop-blur-md hover:bg-white/20"
            >
              <ArrowLeft className="size-4" aria-hidden="true" /> {seat.state.name}
              <span className="text-white/60">· {seat.district} district</span>
            </Link>
          }
        >
          <p className="font-stencil text-lg tracking-[0.2em] text-violet-200 uppercase">
            Vidhan Sabha seat #{seat.number}
          </p>
          <h1 className="font-display text-6xl leading-[0.9] font-extrabold sm:text-8xl">{seat.name}</h1>
          {seat.nameLocal ? <p className="mt-1 text-2xl font-semibold text-white/80">{seat.nameLocal}</p> : null}
          <p className="mt-5 max-w-md text-lg text-white/75">
            No poll is running for this seat right now. Start one: add the candidates, and it goes live once our team
            approves it.
          </p>
          {frozen ? (
            <p className="border-upcoming/50 bg-upcoming/15 mt-5 flex max-w-md items-start gap-2 rounded-2xl border p-3 text-sm">
              <PauseCircle className="text-upcoming size-5 shrink-0" aria-hidden="true" />
              Voting and results in {seat.state.name} are paused for the election silence period until{" "}
              {formatDateTime(seat.state.frozenUntil!, DEFAULT_TIMEZONE)}.
            </p>
          ) : null}
          <CreatePollButton className="mt-8" seat={ref} />
        </SeatStage>
      )}

      {past.length ? (
        <section aria-labelledby="past-h" className="mx-auto mt-16 w-full max-w-7xl px-4 sm:px-6">
          <h2 id="past-h" className="font-display mb-4 text-3xl font-extrabold">
            Past polls for this seat
          </h2>
          <ul className="divide-border border-border bg-card divide-y overflow-hidden rounded-2xl border">
            {past.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/elections/${e.slug}/results`}
                  className="hover:bg-muted/60 flex items-center justify-between gap-3 px-4 py-3 transition-colors"
                >
                  <span>
                    <span className="block font-semibold">{e.title}</span>
                    <span className="text-muted-foreground text-xs">Closed {formatDateTime(e.endAt, e.timezone)}</span>
                  </span>
                  <span className="text-primary inline-flex items-center gap-1.5 text-sm font-bold">
                    <BarChart3 className="size-4" aria-hidden="true" /> Results
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
