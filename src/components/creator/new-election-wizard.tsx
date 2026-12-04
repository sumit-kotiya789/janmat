"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { ElectionWizard } from "@/components/creator/election-wizard";
import { emptyWizard } from "@/components/creator/wizard-model";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import type { SeatRef } from "@/lib/elections/dto";

/** Set by "Create election" on a seat page, so the seat survives a detour through sign-up and login. */
export const PENDING_SEAT_KEY = "janmat:pending-seat";

const noop = () => () => {};
const readPending = () => localStorage.getItem(PENDING_SEAT_KEY) ?? "";

function parseSeat(raw: string): SeatRef | null {
  try {
    const v = JSON.parse(raw) as SeatRef;
    return typeof v?.id === "string" && typeof v.name === "string" ? v : null;
  } catch {
    return null;
  }
}

/** Starts with the seat from the URL, else the one remembered from a seat page. Renders on the client only. */
export function NewElectionWizard({ seat }: { seat: SeatRef | null }) {
  const raw = useSyncExternalStore(noop, readPending, () => null);
  const initial = useMemo(
    () => (raw === null ? null : emptyWizard(DEFAULT_TIMEZONE, seat ?? parseSeat(raw))),
    [raw, seat],
  );
  useEffect(() => {
    if (raw !== null) localStorage.removeItem(PENDING_SEAT_KEY);
  }, [raw]);
  if (!initial) return <div className="bg-muted/50 h-[60vh] animate-pulse rounded-3xl" aria-busy="true" />;
  return <ElectionWizard mode="creator" initial={initial} />;
}
