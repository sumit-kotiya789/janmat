import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, PauseCircle } from "lucide-react";
import { getStateWithSeats } from "@/lib/seats/queries";
import { isFrozen } from "@/lib/seats/freeze";
import { SeatList } from "@/components/seats/seat-list";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import { formatDateTime } from "@/lib/utils";

type Props = { params: Promise<{ state: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const state = await getStateWithSeats((await params).state);
  if (!state) return { title: "State not found" };
  return {
    title: `${state.name} Vidhan Sabha seats`,
    description: `Opinion polls for all ${state.constituencies.length} Vidhan Sabha seats in ${state.name}.`,
  };
}

export default async function StatePage({ params }: Props) {
  const state = await getStateWithSeats((await params).state);
  if (!state) notFound();
  const seats = state.constituencies.map((c) => ({ ...c, state: { slug: state.slug } }));
  // seats arrive sorted by district, so grouping keeps that order (Map.groupBy needs Node 21+)
  const districts = new Map<string, typeof seats>();
  for (const s of seats) districts.set(s.district, [...(districts.get(s.district) ?? []), s]);
  const live = seats.filter((c) => c.activity).length;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-10 pb-24 sm:px-6">
      <Link
        href="/seats"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm font-semibold"
      >
        <ArrowLeft className="size-4" /> All states
      </Link>
      <p className="font-stencil text-primary mt-6 text-lg tracking-[0.2em] uppercase">{state.nameHi}</p>
      <h1 className="font-display text-6xl leading-[0.88] font-extrabold sm:text-7xl">{state.name}</h1>
      <p className="text-muted-foreground mt-3">
        {state.constituencies.length} Vidhan Sabha seats in {districts.size} districts ·{" "}
        {live ? `${live} with a poll running or coming up` : "no polls running yet"}
      </p>

      {isFrozen(state) ? (
        <p
          role="note"
          className="border-upcoming/50 bg-upcoming/10 mt-6 flex items-start gap-2.5 rounded-2xl border p-4 text-sm"
        >
          <PauseCircle className="text-upcoming size-5 shrink-0" aria-hidden="true" />
          Voting and results in {state.name} are paused for the election silence period until{" "}
          {formatDateTime(state.frozenUntil!, DEFAULT_TIMEZONE)}.
        </p>
      ) : null}

      <div className="mt-10 space-y-10">
        {[...districts.keys()].map((district) => (
          <section key={district} aria-labelledby={`d-${district}`}>
            <h2 id={`d-${district}`} className="mb-3 text-lg font-bold">
              {district}{" "}
              <span className="text-muted-foreground text-sm font-normal">
                {districts.get(district)![0]!.districtLocal ?? ""}
              </span>
            </h2>
            <SeatList seats={districts.get(district)!} />
          </section>
        ))}
      </div>
    </div>
  );
}
