import { Watch } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  SPORT_LABELS,
  type ActivityExtra,
  type ActivityLap,
  type ActivitySample,
  type ActivitySport,
} from "@/domain/activity/types";
import { cadenceUnit, formatDistance, formatSpeed, PACE_SPORTS } from "@/domain/activity/summary";
import { formatDuration } from "@/domain/training/time";
import { ActivityMetricChart } from "./activity-charts";
import { DeleteActivityButton } from "./delete-activity";

export const ACTIVITY_SELECT =
  "id, sport, title, device, source, started_at, elapsed_s, moving_s, distance_m, avg_hr, max_hr, avg_cadence, max_cadence, avg_speed_mps, max_speed_mps, ascent_m, descent_m, calories, avg_power, max_power, extra, laps, series, comment, workout_logs(title)";

export type ActivityRow = {
  id: string;
  sport: string;
  title: string | null;
  device: string | null;
  source: string;
  started_at: string;
  elapsed_s: number;
  moving_s: number | null;
  distance_m: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  avg_cadence: number | null;
  max_cadence: number | null;
  avg_speed_mps: number | null;
  max_speed_mps: number | null;
  ascent_m: number | null;
  descent_m: number | null;
  calories: number | null;
  avg_power: number | null;
  max_power: number | null;
  extra: unknown;
  laps: unknown;
  series: unknown;
  comment: string | null;
  workout_logs: { title: string | null } | null;
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", {
    timeZone: "Europe/Madrid",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

function Stat({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="rounded-lg bg-muted/50 px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** Actividades del reloj (las ve el cliente en su historial y Jaime en la ficha del cliente). */
export function ActivityList({ activities, canDelete = false }: { activities: ActivityRow[]; canDelete?: boolean }) {
  if (!activities.length) return <p className="text-sm text-muted-foreground">Aún no hay actividades del reloj.</p>;
  return (
    <ul className="space-y-3">
      {activities.map((a) => (
        <li key={a.id}>
          <ActivityCard a={a} canDelete={canDelete} />
        </li>
      ))}
    </ul>
  );
}

function ActivityCard({ a, canDelete }: { a: ActivityRow; canDelete: boolean }) {
  const sport = (a.sport in SPORT_LABELS ? a.sport : "other") as ActivitySport;
  const pace = PACE_SPORTS.includes(sport);
  const time = a.moving_s ?? a.elapsed_s;
  const unit = cadenceUnit(sport);
  const extra = (Array.isArray(a.extra) ? a.extra : []) as ActivityExtra[];
  const laps = (Array.isArray(a.laps) ? a.laps : []) as ActivityLap[];
  const series = (Array.isArray(a.series) ? a.series : []) as ActivitySample[];
  const pick = (k: keyof ActivitySample) =>
    series
      .filter((s) => typeof s[k] === "number" && (k === "altitude" || (s[k] as number) > 0))
      .map((s) => ({
        t: s.t,
        value: s[k] as number,
      }));
  // Ritmo en s/km (o /100 m, /500 m): más intuitivo que la velocidad a pie
  const speedPoints = pick("speed").filter((p) => p.value > 0.5);
  const usesPace = pace || sport === "swimming" || sport === "rowing";

  return (
    <article className="rounded-xl border p-3 text-sm" aria-label={`${SPORT_LABELS[sport]} del ${when(a.started_at)}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 font-semibold">
            <Watch className="size-4 text-accent" aria-hidden />
            {a.title ?? SPORT_LABELS[sport]}
            {a.title && a.title !== SPORT_LABELS[sport] ? <Badge variant="outline">{SPORT_LABELS[sport]}</Badge> : null}
          </p>
          <p className="text-xs text-muted-foreground">
            {when(a.started_at)}
            {a.device ? ` · ${a.device}` : ""}
            {a.workout_logs?.title ? ` · Sesión del plan: ${a.workout_logs.title}` : ""}
          </p>
        </div>
        {canDelete ? <DeleteActivityButton id={a.id} /> : null}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Distancia" value={a.distance_m ? formatDistance(a.distance_m) : null} />
        <Stat label="Tiempo" value={formatDuration(time)} />
        <Stat
          label={usesPace ? "Ritmo medio" : "Velocidad media"}
          value={a.avg_speed_mps ? formatSpeed(sport, a.avg_speed_mps) : null}
        />
        <Stat label="Pulso medio" value={a.avg_hr ? `${a.avg_hr} ppm` : null} />
        <Stat label="Pulso máximo" value={a.max_hr ? `${a.max_hr} ppm` : null} />
        <Stat label="Cadencia media" value={a.avg_cadence ? `${a.avg_cadence} ${unit}` : null} />
        <Stat label="Desnivel +" value={a.ascent_m ? `${a.ascent_m} m` : null} />
        <Stat label="Calorías" value={a.calories ? `${a.calories} kcal` : null} />
        <Stat label="Potencia media" value={a.avg_power ? `${a.avg_power} W` : null} />
        <Stat
          label={usesPace ? "Ritmo máximo" : "Velocidad máxima"}
          value={a.max_speed_mps ? formatSpeed(sport, a.max_speed_mps) : null}
        />
        <Stat
          label="Tiempo total"
          value={a.moving_s && a.elapsed_s - a.moving_s > 30 ? formatDuration(a.elapsed_s) : null}
        />
        <Stat label="Cadencia máxima" value={a.max_cadence ? `${a.max_cadence} ${unit}` : null} />
        {extra.map((e) => (
          <Stat key={e.label} label={e.label} value={e.value} />
        ))}
      </dl>

      {a.comment ? <p className="mt-3 rounded-lg bg-muted/50 p-2 italic">«{a.comment}»</p> : null}

      {series.length > 1 || laps.length ? (
        <details className="mt-3">
          <summary className="cursor-pointer font-medium text-accent">Ver gráficas y vueltas</summary>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <ActivityMetricChart name="Pulso (ppm)" points={pick("hr")} color="var(--chart-1)" />
            <ActivityMetricChart
              name={pace ? "Ritmo (min/km)" : usesPace ? "Ritmo" : "Velocidad (km/h)"}
              points={speedPoints}
              invert={usesPace}
              speedOf={sport}
              color="var(--chart-2)"
            />
            <ActivityMetricChart name={`Cadencia (${unit})`} points={pick("cadence")} color="var(--chart-1)" />
            <ActivityMetricChart name="Potencia (W)" points={pick("power")} color="var(--chart-2)" />
            <ActivityMetricChart name="Altitud (m)" points={pick("altitude")} color="var(--chart-3)" />
          </div>
          {laps.length ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-xs tabular-nums">
                <caption className="mb-1 text-left text-xs font-medium text-muted-foreground">Vueltas</caption>
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1 pr-2 font-medium">#</th>
                    <th className="py-1 pr-2 font-medium">Tiempo</th>
                    <th className="py-1 pr-2 font-medium">Distancia</th>
                    <th className="py-1 pr-2 font-medium">{usesPace ? "Ritmo" : "Velocidad"}</th>
                    <th className="py-1 pr-2 font-medium">Pulso medio</th>
                    <th className="py-1 pr-2 font-medium">Pulso máx.</th>
                    <th className="py-1 pr-2 font-medium">Cadencia</th>
                    <th className="py-1 pr-2 font-medium">Potencia</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {laps.map((l) => (
                    <tr key={l.index}>
                      <td className="py-1 pr-2">{l.index}</td>
                      <td className="py-1 pr-2">{formatDuration(l.durationS)}</td>
                      <td className="py-1 pr-2">{l.distanceM ? formatDistance(l.distanceM) : "—"}</td>
                      <td className="py-1 pr-2">{formatSpeed(sport, l.avgSpeed)}</td>
                      <td className="py-1 pr-2">{l.avgHr ?? "—"}</td>
                      <td className="py-1 pr-2">{l.maxHr ?? "—"}</td>
                      <td className="py-1 pr-2">{l.avgCadence ?? "—"}</td>
                      <td className="py-1 pr-2">{l.avgPower ? `${l.avgPower} W` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </details>
      ) : null}
    </article>
  );
}
