import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/election/status-badge";
import type { SeatActivity } from "@/lib/seats/queries";

export type SeatListItem = {
  id: string;
  slug: string;
  number: number;
  name: string;
  nameLocal: string | null;
  district: string;
  activity: SeatActivity | null;
  state: { slug: string; name?: string };
};

/** Seat rows linking to the seat page, with a Live / Upcoming badge where a poll is running. */
export function SeatList({ seats, showState }: { seats: SeatListItem[]; showState?: boolean }) {
  return (
    <ul className="divide-border border-border bg-card divide-y overflow-hidden rounded-2xl border">
      {seats.map((s) => (
        <li key={s.id}>
          <Link
            href={`/${s.state.slug}/${s.slug}`}
            className="hover:bg-muted/60 flex items-center gap-3 px-4 py-3 transition-colors"
          >
            <span className="text-muted-foreground w-10 shrink-0 text-right text-xs tabular-nums">#{s.number}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">
                {s.name}
                {s.nameLocal ? <span className="text-muted-foreground font-normal"> · {s.nameLocal}</span> : null}
              </span>
              <span className="text-muted-foreground block text-xs">
                {s.district} district{showState && s.state.name ? `, ${s.state.name}` : ""}
              </span>
            </span>
            {s.activity ? <StatusBadge status={s.activity} /> : null}
            <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
