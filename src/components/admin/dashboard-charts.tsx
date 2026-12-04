"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatNumber } from "@/lib/utils";

const axis = { stroke: "var(--muted-foreground)", fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  color: "var(--popover-foreground)",
  fontSize: 12,
  boxShadow: "0 8px 24px -12px rgba(0,0,0,0.35)",
};

const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" });

/** Single series (votes/day): one hue, 2px line, soft fill, crosshair tooltip, no legend. */
export function VotesOverTime({ data }: { data: { day: string; votes: number }[] }) {
  return (
    <figure>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <defs>
              <linearGradient id="votes-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
            <XAxis dataKey="day" tickFormatter={dayLabel} minTickGap={28} {...axis} />
            <YAxis allowDecimals={false} width={44} tickFormatter={(v) => formatNumber(Number(v))} {...axis} />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1, strokeDasharray: "3 3" }}
              contentStyle={tooltipStyle}
              labelFormatter={(l) => dayLabel(String(l))}
              formatter={(v) => [formatNumber(Number(v)), "Votes"]}
            />
            <Area
              type="monotone"
              dataKey="votes"
              stroke="var(--primary)"
              strokeWidth={2}
              fill="url(#votes-fill)"
              activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }}
              animationDuration={700}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-xs">
        <summary className="text-muted-foreground cursor-pointer">View as table</summary>
        <table className="mt-2 w-full max-w-xs">
          <thead>
            <tr className="text-muted-foreground text-left">
              <th className="py-1 font-medium">Day (UTC)</th>
              <th className="py-1 text-right font-medium">Votes</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.day} className="border-border border-t">
                <td className="py-1">{d.day}</td>
                <td className="py-1 text-right tabular-nums">{d.votes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Count per status: one hue, horizontal bars with rounded data-ends and a direct value label. */
export function ElectionsByStatus({ data }: { data: { label: string; count: number }[] }) {
  return (
    <figure>
      <div style={{ height: Math.max(160, data.length * 34 + 16) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 36, bottom: 0, left: 8 }} barCategoryGap={6}>
            <XAxis type="number" hide allowDecimals={false} />
            <YAxis type="category" dataKey="label" width={120} {...axis} fontSize={12} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              contentStyle={tooltipStyle}
              formatter={(v) => [formatNumber(Number(v)), "Elections"]}
            />
            <Bar dataKey="count" fill="var(--primary)" radius={[0, 4, 4, 0]} maxBarSize={22} animationDuration={600}>
              <LabelList dataKey="count" position="right" fill="var(--foreground)" fontSize={12} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
