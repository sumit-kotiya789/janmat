"use client";

import Link from "next/link";
import { StatusBadge } from "@/components/election/status-badge";
import type { SeatActivity } from "@/lib/seats/queries";

export type SeatListItem = {
  id: string;
  slug: string;
  number: number;
  name: string;
  nameLocal: string | null;
  activity: SeatActivity | null;
  stateSlug: string;
  /** Shown under the name in search results, where seats from many places mix. */
  place?: string;
};

/**
 * Seat rows linking to the seat page, with a Live / Upcoming badge where a poll is running.
 * A client component on purpose: a state page lists up to 403 seats, and rendering them on the
 * server costs ~15 ms a row in dev (React serializes a debug stack per element). As props they
 * travel as plain data. No prefetch: a screenful of rows would otherwise prefetch a dozen seat pages.
 */
export function SeatList({ seats }: { seats: SeatListItem[] }) {
  return (
    <ul className="divide-border border-border bg-card divide-y overflow-hidden rounded-2xl border">
      {seats.map((s) => (
        <li key={s.id}>
          <Link
            href={`/${s.stateSlug}/${s.slug}`}
            prefetch={false}
            className="hover:bg-muted/60 flex items-center gap-3 px-4 py-3 transition-colors"
          >
            <span className="text-muted-foreground w-10 shrink-0 text-right text-xs tabular-nums">#{s.number}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">
                {s.name}
                {s.nameLocal ? <span className="text-muted-foreground font-normal"> · {s.nameLocal}</span> : null}
              </span>
              {s.place ? <span className="text-muted-foreground block text-xs">{s.place}</span> : null}
            </span>
            {s.activity ? <StatusBadge status={s.activity} /> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
