import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { Search, SearchX } from "lucide-react";
import { listStates, searchSeats } from "@/lib/seats/queries";
import { SeatList } from "@/components/seats/seat-list";

export const metadata: Metadata = {
  title: "Find your seat",
  description: "Search all 4,123 Vidhan Sabha seats by name, district or state, in English or your language.",
};

const querySchema = z.object({ q: z.string().trim().max(80).catch("") });

export default async function SeatsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { q } = querySchema.parse(await searchParams);
  const [results, states] = await Promise.all([q.length >= 2 ? searchSeats(q) : null, listStates()]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-10 pb-24 sm:px-6">
      <p className="font-stencil text-primary text-lg tracking-[0.2em] uppercase">Vidhan Sabha</p>
      <h1 className="font-display text-6xl leading-[0.88] font-extrabold sm:text-7xl">Find your seat</h1>

      <form action="/seats" method="get" role="search" className="mt-8 flex gap-2">
        <label htmlFor="q" className="sr-only">
          Seat, district or state
        </label>
        <div className="relative flex-1">
          <Search
            className="text-muted-foreground absolute top-1/2 left-4 size-5 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            minLength={2}
            required
            placeholder="Seat, district or state, e.g. Lucknow Central / लखनऊ"
            className="border-border bg-card focus-visible:ring-primary/40 h-13 w-full rounded-2xl border pr-4 pl-12 text-base shadow-sm outline-none focus-visible:ring-4"
          />
        </div>
        <button className="bg-primary text-primary-foreground h-13 rounded-2xl px-6 font-bold">Search</button>
      </form>

      {results ? (
        <section aria-labelledby="results-h" className="mt-8">
          <h2 id="results-h" className="text-muted-foreground mb-3 text-sm" aria-live="polite">
            {results.length === 0
              ? `No seats match “${q}”`
              : `${results.length === 60 ? "First 60" : results.length} seat${results.length === 1 ? "" : "s"} matching “${q}”`}
          </h2>
          {results.length ? (
            <SeatList
              seats={results.map((s) => ({
                id: s.id,
                slug: s.slug,
                number: s.number,
                name: s.name,
                nameLocal: s.nameLocal,
                activity: s.activity,
                stateSlug: s.state.slug,
                place: `${s.district} district, ${s.state.name}`,
              }))}
            />
          ) : (
            <div className="border-border flex flex-col items-center rounded-[2rem] border border-dashed px-6 py-14 text-center">
              <SearchX className="text-muted-foreground size-10" aria-hidden="true" />
              <p className="text-muted-foreground mt-3 max-w-sm">
                Try the district name, a shorter spelling, or pick your state below.
              </p>
            </div>
          )}
        </section>
      ) : null}

      <section aria-labelledby="states-h" className="mt-14">
        <h2 id="states-h" className="font-display text-4xl font-extrabold">
          Browse by state
        </h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {states.map((s) => (
            <li key={s.slug}>
              <Link
                href={`/${s.slug}`}
                className="border-border bg-card hover:border-primary/40 flex h-full items-center justify-between gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5"
              >
                <span>
                  <span className="block font-bold">{s.name}</span>
                  <span className="text-muted-foreground text-sm">
                    {s.nameHi} · {s.seats} seats
                  </span>
                </span>
                {s.activePolls ? (
                  <span className="bg-live/12 text-live rounded-full px-2.5 py-1 text-xs font-bold">
                    {s.activePolls} poll{s.activePolls === 1 ? "" : "s"}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
