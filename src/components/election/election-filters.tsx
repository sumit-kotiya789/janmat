"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Loader2, Search } from "lucide-react";
import { cn } from "@/lib/utils";

const PHASES = [
  { value: "", label: "All" },
  { value: "live", label: "Live" },
  { value: "upcoming", label: "Upcoming" },
  { value: "closed", label: "Closed" },
];

/** Search + phase pills + state, all kept in the URL so results are server-rendered and shareable. */
export function ElectionFilters({ states }: { states: { slug: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const status = params.get("status") ?? "";

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };

  useEffect(() => {
    if (q === (params.get("q") ?? "")) return;
    const t = setTimeout(() => update({ q }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center">
      <div className="relative flex-1">
        <Search className="text-muted-foreground absolute top-1/2 left-4 size-5 -translate-y-1/2" aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search seats, elections or candidates"
          aria-label="Search seats, elections or candidates"
          className="border-border bg-card focus-visible:ring-primary/40 h-13 w-full rounded-2xl border pr-11 pl-12 text-base shadow-sm outline-none focus-visible:ring-4"
        />
        {pending ? (
          <Loader2 className="text-muted-foreground absolute top-1/2 right-4 size-5 -translate-y-1/2 animate-spin" />
        ) : null}
      </div>
      <div
        role="radiogroup"
        aria-label="Status"
        className="border-border bg-card flex rounded-2xl border p-1 shadow-sm"
      >
        {PHASES.map((p) => {
          const active = status === p.value;
          return (
            <button
              key={p.value || "all"}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => update({ status: p.value })}
              className={cn(
                "relative rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors",
                active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="phase-pill"
                  className="bg-primary absolute inset-0 rounded-xl"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              <span className="relative">{p.label}</span>
            </button>
          );
        })}
      </div>
      <select
        aria-label="State"
        value={params.get("state") ?? ""}
        onChange={(e) => update({ state: e.target.value })}
        className="border-border bg-card h-13 rounded-2xl border px-4 text-sm font-semibold shadow-sm"
      >
        <option value="">All states</option>
        {states.map((s) => (
          <option key={s.slug} value={s.slug}>
            {s.name}
          </option>
        ))}
      </select>
    </div>
  );
}
