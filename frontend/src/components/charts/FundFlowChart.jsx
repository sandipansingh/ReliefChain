/**
 * FundFlowChart.jsx — Animated area chart showing cumulative fund flow.
 * Uses Recharts with custom styling to match the dark theme.
 */

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { formatDate, formatMatic } from "../../lib/formatters";

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-raised border border-border rounded-lg px-4 py-3 shadow-surface font-mono text-sm">
      <p className="text-text-muted text-xs mb-1">{formatDate(label)}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <span
            className="w-2 h-2 rounded-full"
            style={{ background: p.color }}
          />
          <span className="text-text-dim capitalize">{p.name}:</span>
          <span className="text-text font-semibold">
            {formatMatic(p.value)} MATIC
          </span>
        </div>
      ))}
    </div>
  );
}

export default function FundFlowChart({ data = [], height = 260 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart
        data={data}
        margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
      >
        <defs>
          <linearGradient id="gradRaised" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.25} />
            <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="gradDisbursed" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.2} />
            <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="rgb(var(--chart-grid) / 0.7)"
          vertical={false}
        />
        <XAxis
          dataKey="date"
          tickFormatter={formatDate}
          tick={{
            fill: "rgb(var(--color-text-muted))",
            fontSize: 11,
            fontFamily: "JetBrains Mono",
          }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tickFormatter={(v) => `${formatMatic(v, 0)}`}
          tick={{
            fill: "rgb(var(--color-text-muted))",
            fontSize: 11,
            fontFamily: "JetBrains Mono",
          }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<CustomTooltip />} />
        <Area
          type="monotone"
          dataKey="totalRaised"
          name="raised"
          stroke="#f59e0b"
          strokeWidth={2}
          fill="url(#gradRaised)"
          dot={false}
          activeDot={{
            r: 4,
            fill: "rgb(var(--color-amber))",
            stroke: "rgb(var(--color-surface))",
            strokeWidth: 2,
          }}
        />
        <Area
          type="monotone"
          dataKey="totalDisbursed"
          name="disbursed"
          stroke="#22d3ee"
          strokeWidth={2}
          fill="url(#gradDisbursed)"
          dot={false}
          activeDot={{
            r: 4,
            fill: "rgb(var(--color-cyan))",
            stroke: "rgb(var(--color-surface))",
            strokeWidth: 2,
          }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
