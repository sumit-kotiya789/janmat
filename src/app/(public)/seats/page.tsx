import type { Metadata } from "next";
import { z } from "zod";
import { listStates, searchSeats } from "@/lib/seats/queries";
import { explorerSeats } from "@/lib/seats/geo";
import { Explorer } from "@/components/explorer/explorer";

export const metadata: Metadata = {
  title: "Find your seat",
  description: "Find your Vidhan Sabha seat among all 4,123 on a 3D satellite globe, and the poll for it.",
};

const querySchema = z.object({ q: z.string().trim().max(80).catch("") });

export default async function SeatsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { q } = querySchema.parse(await searchParams);
  const [states, { activity, approx }, results] = await Promise.all([
    listStates(),
    explorerSeats(),
    q.length >= 2 ? searchSeats(q) : null,
  ]);
  return (
    <Explorer
      states={states.map((s) => ({
        slug: s.slug,
        name: s.name,
        nameHi: s.nameHi,
        seats: s.seats,
        activePolls: s.activePolls,
      }))}
      activity={activity}
      approx={approx}
      search={
        results && {
          q,
          results: results.map((s) => ({
            href: `/${s.state.slug}/${s.slug}`,
            name: s.name,
            place: `${s.district}, ${s.state.name}`,
            activity: s.activity,
          })),
        }
      }
    />
  );
}
