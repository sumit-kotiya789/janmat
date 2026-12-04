"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { ResultRow } from "@/lib/elections/results";
import { formatNumber } from "@/lib/utils";

/** Vote share donut. Loaded lazily (Recharts is heavy). */
export default function ResultsDonut({ rows, total }: { rows: ResultRow[]; total: number }) {
  const data = rows.filter((r) => r.votes > 0);
  return (
    <div className="relative aspect-square w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data.length ? data : [{ name: "No votes yet", votes: 1, partyColor: "var(--muted)", id: "none" }]}
            dataKey="votes"
            nameKey="name"
            innerRadius="62%"
            outerRadius="92%"
            paddingAngle={data.length > 1 ? 2 : 0}
            cornerRadius={8}
            stroke="none"
            animationDuration={900}
            isAnimationActive
          >
            {(data.length ? data : [{ id: "none", partyColor: "var(--muted)" }]).map((r) => (
              <Cell key={r.id} fill={r.partyColor} />
            ))}
          </Pie>
          {data.length ? (
            <Tooltip
              formatter={(v) => [`${formatNumber(Number(v))} votes`, ""]}
              separator=""
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: 12,
                color: "var(--popover-foreground)",
              }}
            />
          ) : null}
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-5xl leading-none font-extrabold tabular-nums">{formatNumber(total)}</span>
        <span className="text-muted-foreground text-sm font-semibold">votes</span>
      </div>
    </div>
  );
}
