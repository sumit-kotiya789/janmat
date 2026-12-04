import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BarChart3, MapPin, PauseCircle, Vote } from "lucide-react";
import { getSeat } from "@/lib/seats/queries";
import { getPublicElection } from "@/lib/elections/queries";
import { toSeatRef } from "@/lib/elections/dto";
import { isFrozen } from "@/lib/seats/freeze";
import { ElectionBody } from "@/components/election/election-body";
import { CreatePollButton } from "@/components/seats/create-poll-button";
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

  return (
    <div className="mx-auto w-full max-w-7xl space-y-14 px-4 pt-6 pb-32 sm:px-6">
      <nav aria-label="Seat" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <Link
          href={`/${seat.state.slug}`}
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 font-semibold"
        >
          <ArrowLeft className="size-4" /> {seat.state.name}
        </Link>
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <MapPin className="text-primary size-4" aria-hidden="true" />
          {seat.name}
          {seat.nameLocal ? ` (${seat.nameLocal})` : ""} · Vidhan Sabha seat #{seat.number} · {seat.district} district
        </span>
      </nav>

      {election ? (
        <ElectionBody data={election} />
      ) : (
        <section className="border-border bg-card relative overflow-hidden rounded-[2rem] border p-8 text-center sm:p-14">
          <div className="mesh-bg absolute inset-0 opacity-15" />
          <div className="relative flex flex-col items-center">
            <div className="bg-ink flex size-16 items-center justify-center rounded-3xl text-white">
              <Vote className="size-8" aria-hidden="true" />
            </div>
            <p className="font-stencil text-primary mt-6 text-base tracking-[0.2em] uppercase">
              {seat.state.name} · {seat.nameLocal ?? seat.district}
            </p>
            <h1 className="font-display text-5xl leading-none font-extrabold sm:text-6xl">{seat.name}</h1>
            <p className="text-muted-foreground mt-4 max-w-md text-lg">
              No poll is running for this seat right now. Start one: add the candidates, and it goes live once our team
              approves it.
            </p>
            {frozen ? (
              <p className="border-upcoming/50 bg-upcoming/10 mt-5 flex max-w-md items-start gap-2 rounded-2xl border p-3 text-left text-sm">
                <PauseCircle className="text-upcoming size-5 shrink-0" aria-hidden="true" />
                Voting and results in {seat.state.name} are paused for the election silence period until{" "}
                {formatDateTime(seat.state.frozenUntil!, DEFAULT_TIMEZONE)}.
              </p>
            ) : null}
            <CreatePollButton className="mt-8" seat={toSeatRef(seat)} />
          </div>
        </section>
      )}

      {past.length ? (
        <section aria-labelledby="past-h">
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
