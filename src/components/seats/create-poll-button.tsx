"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { PENDING_SEAT_KEY } from "@/components/creator/new-election-wizard";
import type { SeatRef } from "@/lib/elections/dto";
import { cn } from "@/lib/utils";

/** Remembers the seat in this browser, so it's still chosen after a detour through sign-up or login. */
export function CreatePollButton({ seat, className }: { seat: SeatRef; className?: string }) {
  return (
    <Link
      href={`/dashboard/elections/new?seat=${encodeURIComponent(seat.id)}`}
      onClick={() => localStorage.setItem(PENDING_SEAT_KEY, JSON.stringify(seat))}
      className={cn(
        "bg-primary text-primary-foreground inline-flex h-12 items-center gap-2 rounded-xl px-6 font-bold shadow-[0_18px_40px_-14px_var(--primary)] transition hover:-translate-y-0.5",
        className,
      )}
    >
      <Plus className="size-5" aria-hidden="true" /> Start a poll for this seat
    </Link>
  );
}
