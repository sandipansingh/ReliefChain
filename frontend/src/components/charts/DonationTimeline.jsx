/**
 * DonationTimeline.jsx — Scatter / dot timeline of recent donations.
 */

import {
  ComposedChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { formatMatic, formatDatetime } from "../../lib/formatters";

function CustomTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;

  return (
    <div className="bg-raised border border-border rounded-lg px-4 py-3 shadow-surface font-mono text-sm">
      <p className="text-amber font-semibold">{formatMatic(d.amount)} MATIC</p>
      <p className="text-text-dim text-xs mt-0.5">
        {formatDatetime(d.timestamp)}
      </p>
      {d.campaignTag && (
        <p className="text-text-muted text-xs mt-1">{d.campaignTag}</p>
      )}
    </div>
  );
}

export default function DonationTimeline({ data = [], height = 200 }) {
  const processed = data.map((d) => ({
    ...d,
    ts: new Date(d.timestamp).getTime(),
    amount: d.amount ? Number(d.amount) / 1e18 : 0,
  }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart
        data={processed}
        margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="rgb(var(--chart-grid) / 0.7)"
          vertical={false}
        />
        <XAxis
          dataKey="ts"
          type="number"
          scale="time"
          domain={["auto", "auto"]}
          tickFormatter={(v) => formatDatetime(v)}
          tick={{
            fill: "rgb(var(--color-text-muted))",
            fontSize: 10,
            fontFamily: "JetBrains Mono",
          }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          dataKey="amount"
          tickFormatter={(v) => `${v.toFixed(1)}`}
          tick={{
            fill: "rgb(var(--color-text-muted))",
            fontSize: 11,
            fontFamily: "JetBrains Mono",
          }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<CustomTooltip />} />
        <Scatter
          dataKey="amount"
          fill="#f59e0b"
          fillOpacity={0.75}
          r={4}
          shape={(props) => (
            <circle
              cx={props.cx}
              cy={props.cy}
              r={Math.max(3, Math.min(8, props.payload.amount * 2))}
              fill="#f59e0b"
              fillOpacity={0.7}
              stroke="#f59e0b"
              strokeWidth={1}
              strokeOpacity={0.4}
            />
          )}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
