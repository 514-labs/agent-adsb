"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface AltitudeTimeSeriesProps {
  data: Array<{
    minute: string;
    totalAircraft: number;
    avgAltitude: number;
  }>;
}

export function AltitudeTimeSeries({ data }: AltitudeTimeSeriesProps) {
  const formatted = data.map((d) => ({
    time: d.minute.slice(11, 16),
    aircraft: d.totalAircraft,
    altitude: Math.round(d.avgAltitude),
  }));

  return (
    <div className="rounded-3xl border bg-card/85 p-6 shadow-sm">
      <h2 className="text-xl font-semibold">Aircraft & Altitude Over Time</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Tracked aircraft count and average altitude per minute
      </p>
      <div className="mt-4 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={formatted}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
            <XAxis
              dataKey="time"
              tick={{ fontSize: 11 }}
              stroke="currentColor"
              opacity={0.4}
            />
            <YAxis
              yAxisId="aircraft"
              orientation="left"
              tick={{ fontSize: 11 }}
              stroke="currentColor"
              opacity={0.4}
              label={{
                value: "Aircraft",
                angle: -90,
                position: "insideLeft",
                style: { fontSize: 11, fill: "currentColor", opacity: 0.5 },
              }}
            />
            <YAxis
              yAxisId="altitude"
              orientation="right"
              tick={{ fontSize: 11 }}
              stroke="currentColor"
              opacity={0.4}
              label={{
                value: "Avg Alt (ft)",
                angle: 90,
                position: "insideRight",
                style: { fontSize: 11, fill: "currentColor", opacity: 0.5 },
              }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--popover))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
                fontSize: 12,
              }}
            />
            <Area
              yAxisId="aircraft"
              type="monotone"
              dataKey="aircraft"
              stroke="#3b82f6"
              fill="#3b82f6"
              fillOpacity={0.15}
              strokeWidth={2}
              name="Aircraft"
            />
            <Area
              yAxisId="altitude"
              type="monotone"
              dataKey="altitude"
              stroke="#f59e0b"
              fill="#f59e0b"
              fillOpacity={0.1}
              strokeWidth={2}
              name="Avg Altitude (ft)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

interface EmergencyBreakdownProps {
  data: Array<{
    emergency: string;
    count: number;
  }>;
}

export function EmergencyBreakdown({ data }: EmergencyBreakdownProps) {
  const formatted = data
    .filter((d) => d.emergency !== "none")
    .map((d) => ({
      status: d.emergency,
      count: d.count,
    }));

  if (formatted.length === 0) {
    return (
      <div className="rounded-3xl border bg-card/85 p-6 shadow-sm">
        <h2 className="text-xl font-semibold">Emergency Status</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          No active emergencies detected
        </p>
        <div className="mt-8 flex items-center justify-center text-4xl font-semibold text-green-500 opacity-60">
          All Clear
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border bg-card/85 p-6 shadow-sm">
      <h2 className="text-xl font-semibold">Emergency Status</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Aircraft by emergency type (excluding normal)
      </p>
      <div className="mt-4 h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={formatted} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
            <XAxis
              type="number"
              tick={{ fontSize: 11 }}
              stroke="currentColor"
              opacity={0.4}
            />
            <YAxis
              type="category"
              dataKey="status"
              tick={{ fontSize: 11 }}
              stroke="currentColor"
              opacity={0.4}
              width={80}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--popover))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
                fontSize: 12,
              }}
            />
            <Bar
              dataKey="count"
              fill="#ef4444"
              radius={[0, 4, 4, 0]}
              name="Aircraft"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
