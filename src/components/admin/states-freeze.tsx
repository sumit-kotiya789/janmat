"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/admin/status-pill";
import { DataTable, td, th, tr } from "@/components/admin/page-header";
import { api, ApiError } from "@/lib/api-client";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import { zonedLocalToUtc } from "@/lib/time";
import { formatDateTime } from "@/lib/utils";

export type StateRow = {
  id: string;
  slug: string;
  name: string;
  seats: number;
  activePolls: number;
  frozenFrom: string | null;
  frozenUntil: string | null;
};

function windowState(s: StateRow, now: number) {
  if (!s.frozenFrom || !s.frozenUntil) return null;
  if (now >= new Date(s.frozenUntil).getTime()) return { tone: "muted" as const, label: "Ended" };
  if (now >= new Date(s.frozenFrom).getTime()) return { tone: "danger" as const, label: "Frozen now" };
  return { tone: "warn" as const, label: "Scheduled" };
}

/** Pick states, set an IST window, apply. Inside the window nobody can vote and no results show in those states. */
export function StatesFreeze({ states, now }: { states: StateRow[]; now: number }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  const [busy, setBusy] = useState(false);
  const allPicked = picked.size === states.length;

  async function apply(clear: boolean) {
    if (!picked.size) return toast.error("Pick at least one state.");
    if (!clear && (!from || !until)) return toast.error("Set both the start and the end of the freeze.");
    setBusy(true);
    try {
      await api("/api/admin/states", {
        method: "PATCH",
        body: {
          stateIds: [...picked],
          frozenFrom: clear ? null : zonedLocalToUtc(from, DEFAULT_TIMEZONE).toISOString(),
          frozenUntil: clear ? null : zonedLocalToUtc(until, DEFAULT_TIMEZONE).toISOString(),
        },
      });
      toast.success(clear ? `Freeze cleared for ${picked.size} state(s)` : `Freeze set for ${picked.size} state(s)`);
      setPicked(new Set());
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save the freeze.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="border-border bg-card flex flex-wrap items-end gap-3 rounded-xl border p-4">
        <label className="space-y-1 text-sm">
          <span className="font-medium">Freeze starts (IST)</span>
          <Input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} className="w-56" />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium">Freeze ends (IST)</span>
          <Input type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} className="w-56" />
        </label>
        <Button onClick={() => apply(false)} disabled={busy}>
          Set freeze for {picked.size} state{picked.size === 1 ? "" : "s"}
        </Button>
        <Button variant="outline" onClick={() => apply(true)} disabled={busy}>
          Clear freeze
        </Button>
        <p className="text-muted-foreground w-full text-xs">
          Typical window: 48 hours before polling ends in the first phase, until 30 minutes after polling ends in the
          last phase (Sections 126 and 126A). Check every date with the election notification and your lawyer.
        </p>
      </div>

      <DataTable>
        <thead>
          <tr>
            <th className={th}>
              <input
                type="checkbox"
                aria-label="Select all states"
                checked={allPicked}
                onChange={() => setPicked(allPicked ? new Set() : new Set(states.map((s) => s.id)))}
              />
            </th>
            <th className={th}>State</th>
            <th className={th}>Seats</th>
            <th className={th}>Active polls</th>
            <th className={th}>Freeze window (IST)</th>
          </tr>
        </thead>
        <tbody>
          {states.map((s) => {
            const w = windowState(s, now);
            return (
              <tr key={s.id} className={tr}>
                <td className={td}>
                  <input
                    type="checkbox"
                    aria-label={`Select ${s.name}`}
                    checked={picked.has(s.id)}
                    onChange={() =>
                      setPicked((p) => {
                        const next = new Set(p);
                        if (next.has(s.id)) next.delete(s.id);
                        else next.add(s.id);
                        return next;
                      })
                    }
                  />
                </td>
                <td className={td}>
                  <a href={`/${s.slug}`} target="_blank" rel="noopener" className="font-medium hover:underline">
                    {s.name}
                  </a>
                </td>
                <td className={td}>{s.seats}</td>
                <td className={td}>{s.activePolls}</td>
                <td className={td}>
                  {w ? (
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusPill tone={w.tone} label={w.label} />
                      <span className="text-muted-foreground text-xs">
                        {formatDateTime(s.frozenFrom!, DEFAULT_TIMEZONE)} →{" "}
                        {formatDateTime(s.frozenUntil!, DEFAULT_TIMEZONE)}
                      </span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </DataTable>
    </div>
  );
}
