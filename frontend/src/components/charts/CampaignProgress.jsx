/**
 * CampaignProgress.jsx — Stacked bar showing raised vs target for campaigns.
 */

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { formatMatic } from "../../lib/formatters";

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-raised border border-border rounded-lg px-4 py-3 shadow-surface font-mono text-sm">
      <p className="text-text font-semibold mb-2">{label}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-sm">
          <span
            className="w-2 h-2 rounded-full"
            style={{ background: p.fill }}
          />
          <span className="text-text-dim capitalize">{p.name}:</span>
          <span className="text-text">{formatMatic(p.value)} MATIC</span>
        </div>
      ))}
    </div>
  );
}

export default function CampaignProgress({ data = [], height = 240 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={data}
        margin={{ top: 4, right: 8, left: -16, bottom: 0 }}
        barSize={20}
        barGap={2}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="rgb(var(--chart-grid) / 0.7)"
          vertical={false}
        />
        <XAxis
          dataKey="tag"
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
        <Bar dataKey="totalRaised" name="Raised" radius={[3, 3, 0, 0]}>
          {data.map((_, i) => (
            <Cell key={i} fill="#f59e0b" fillOpacity={0.8} />
          ))}
        </Bar>
        <Bar dataKey="totalDisbursed" name="Disbursed" radius={[3, 3, 0, 0]}>
          {data.map((_, i) => (
            <Cell key={i} fill="#22d3ee" fillOpacity={0.8} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
