"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDuration } from "@/domain/training/time";
import { formatSpeed } from "@/domain/activity/summary";
import type { ActivitySport } from "@/domain/activity/types";

type Point = { t: number; value: number };

/**
 * Una gráfica por métrica (pulso, ritmo, cadencia, altitud…): una sola serie, sin
 * doble eje; el título la nombra y el tooltip da el valor exacto en cada momento.
 */
export function ActivityMetricChart({
  name,
  points,
  speedOf,
  invert = false,
  color = "var(--chart-1)",
}: {
  name: string;
  points: Point[];
  /** Si es velocidad, se formatea como ritmo o km/h según el deporte; si no, número entero */
  speedOf?: ActivitySport;
  /** Ritmo: más arriba = más rápido */
  invert?: boolean;
  color?: string;
}) {
  if (points.length < 2) return null;
  const format = (v: number) =>
    speedOf
      ? formatSpeed(speedOf, v)
          .replace(/\/(km|100 m|500 m)$/, "")
          .replace(" km/h", "")
      : String(Math.round(v));
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  // Margen mínimo para que una línea casi plana no se vea como montaña ni repita marcas en el eje
  const pad = Math.max((max - min) * 0.1, Math.abs(max) * 0.05, speedOf ? 0.2 : 2);
  return (
    <figure className="space-y-1">
      <figcaption className="text-xs font-medium text-muted-foreground">{name}</figcaption>
      <div className="h-32 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 4, right: 8, bottom: 0, left: -8 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="t"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(t: number) => formatDuration(t)}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              minTickGap={32}
            />
            <YAxis
              domain={[min - pad, max + pad]}
              reversed={invert}
              tickCount={4}
              allowDecimals={Boolean(speedOf)}
              tickFormatter={format}
              tickLine={false}
              axisLine={false}
              width={52}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 12,
                color: "var(--popover-foreground)",
              }}
              labelFormatter={(t) => `Minuto ${formatDuration(Number(t))}`}
              labelStyle={{ color: "var(--muted-foreground)" }}
              formatter={(v) => [format(Number(v)), name]}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke={color}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
