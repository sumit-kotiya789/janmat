import type { Metadata } from "next";
import { NewElectionWizard } from "@/components/creator/new-election-wizard";
import { requirePageRole } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { SEAT_INCLUDE, toSeatRef } from "@/lib/elections/dto";

export const metadata: Metadata = { title: "New election" };

export default async function NewElectionPage({ searchParams }: { searchParams: Promise<{ seat?: string }> }) {
  await requirePageRole("CREATOR", "/login", { verified: true });
  const id = (await searchParams).seat;
  const seat = id
    ? await db.constituency.findUnique({
        where: { id: String(id).slice(0, 40) },
        include: SEAT_INCLUDE.constituency.include,
      })
    : null;
  return <NewElectionWizard seat={seat ? toSeatRef(seat) : null} />;
}
