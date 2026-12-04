"use client";

import { useEffect, useState } from "react";
import type { SeatRef } from "@/lib/elections/dto";

type StateOpt = { slug: string; name: string; nameHi: string };
type SeatOpt = Omit<SeatRef, "stateSlug" | "stateName">;

const selectCls =
  "h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 dark:bg-input/30";

/** State, then Vidhan Sabha seat: two native selects, seats loaded per state from /api/seats. */
export function SeatPicker({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: SeatRef | null;
  onChange: (seat: SeatRef | null) => void;
  invalid?: boolean;
}) {
  const [states, setStates] = useState<StateOpt[]>([]);
  const [stateSlug, setStateSlug] = useState(value?.stateSlug ?? "");
  const [seatsByState, setSeatsByState] = useState<Record<string, SeatOpt[]>>({});
  const [failed, setFailed] = useState(false);
  const seats = seatsByState[stateSlug];

  useEffect(() => {
    fetch("/api/seats")
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((d: { states: StateOpt[] }) => setStates(d.states))
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (!stateSlug || seatsByState[stateSlug]) return;
    fetch(`/api/seats?state=${encodeURIComponent(stateSlug)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((d: { seats: SeatOpt[] }) => setSeatsByState((m) => ({ ...m, [stateSlug]: d.seats })))
      .catch(() => setFailed(true));
  }, [stateSlug, seatsByState]);

  const stateName = states.find((s) => s.slug === stateSlug)?.name ?? value?.stateName ?? "";

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <select
        aria-label="State"
        className={selectCls}
        value={stateSlug}
        onChange={(e) => {
          setStateSlug(e.target.value);
          onChange(null);
        }}
      >
        <option value="">{states.length ? "Choose a state" : "Loading states…"}</option>
        {/* keep the saved state selectable before the list arrives */}
        {!states.length && value ? <option value={value.stateSlug}>{value.stateName}</option> : null}
        {states.map((s) => (
          <option key={s.slug} value={s.slug}>
            {s.name} ({s.nameHi})
          </option>
        ))}
      </select>
      <select
        id={id}
        aria-label="Vidhan Sabha seat"
        aria-invalid={invalid || undefined}
        className={selectCls}
        disabled={!stateSlug}
        value={value?.id ?? ""}
        onChange={(e) => {
          const s = seats?.find((x) => x.id === e.target.value);
          onChange(s ? { ...s, stateSlug, stateName } : null);
        }}
      >
        <option value="">{!stateSlug ? "Choose a state first" : seats ? "Choose a seat" : "Loading seats…"}</option>
        {!seats && value ? <option value={value.id}>{value.name}</option> : null}
        {seats?.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
            {s.nameLocal ? ` (${s.nameLocal})` : ""} · #{s.number} · {s.district}
          </option>
        ))}
      </select>
      {failed ? (
        <p role="alert" className="text-destructive text-sm sm:col-span-2">
          Couldn&apos;t load the seat list. Check your connection and reload the page.
        </p>
      ) : null}
    </div>
  );
}
