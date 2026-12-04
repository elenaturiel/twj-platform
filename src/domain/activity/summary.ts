import { formatPace } from "@/domain/training/time";
import { MAX_SERIES_POINTS, type ActivitySample, type ActivitySport, type ParsedActivity } from "./types";

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const round = (v: number | null | undefined, d = 0) => (finite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);

/** Distancia en metros entre dos coordenadas (fórmula del haversine). */
export function haversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371008.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function avg(values: (number | null | undefined)[]) {
  const v = values.filter((x): x is number => finite(x) && x > 0);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
function max(values: (number | null | undefined)[]) {
  const v = values.filter((x): x is number => finite(x));
  return v.length ? Math.max(...v) : null;
}

/** Desnivel positivo y negativo, ignorando el ruido del altímetro (umbral de 2 m). */
export function elevation(samples: ActivitySample[], threshold = 2) {
  let up = 0;
  let down = 0;
  let ref: number | null = null;
  for (const s of samples) {
    if (!finite(s.altitude)) continue;
    if (ref === null) {
      ref = s.altitude;
      continue;
    }
    const d = s.altitude - ref;
    if (d >= threshold) {
      up += d;
      ref = s.altitude;
    } else if (d <= -threshold) {
      down -= d;
      ref = s.altitude;
    }
  }
  return { ascentM: Math.round(up), descentM: Math.round(down) };
}

/** Tiempo en movimiento: suma de tramos donde se avanza (>0,5 m/s) y no hay pausas largas. */
export function movingTime(samples: ActivitySample[]) {
  let moving = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!;
    const b = samples[i]!;
    const dt = b.t - a.t;
    if (dt <= 0 || dt > 30) continue;
    const speed = finite(b.speed)
      ? b.speed
      : finite(a.distance) && finite(b.distance)
        ? (b.distance - a.distance) / dt
        : null;
    if (speed === null || speed > 0.5) moving += dt;
  }
  return Math.round(moving);
}

/**
 * Completa el resumen con lo que se pueda calcular de la serie (GPX y TCX no siempre lo
 * traen). Nunca pisa un valor que ya vino del reloj.
 */
export function fillSummaryFromSeries(a: ParsedActivity): ParsedActivity {
  const s = a.series;
  if (!s.length) return a;
  const last = s[s.length - 1]!;
  const distanceM = a.distanceM ?? (finite(last.distance) ? last.distance : null);
  const elapsedS = a.elapsedS || Math.round(last.t);
  const movingS = a.movingS ?? (s.length > 1 ? movingTime(s) : null);
  const elev = a.ascentM == null || a.descentM == null ? elevation(s) : null;
  const avgSpeed =
    a.avgSpeed ?? (distanceM && (movingS || elapsedS) ? distanceM / (movingS || elapsedS) : avg(s.map((x) => x.speed)));
  return {
    ...a,
    distanceM: round(distanceM, 1),
    elapsedS,
    movingS,
    avgHr: a.avgHr ?? round(avg(s.map((x) => x.hr))),
    maxHr: a.maxHr ?? round(max(s.map((x) => x.hr))),
    avgCadence: a.avgCadence ?? round(avg(s.map((x) => x.cadence))),
    maxCadence: a.maxCadence ?? round(max(s.map((x) => x.cadence))),
    avgSpeed: round(avgSpeed, 3),
    maxSpeed: a.maxSpeed ?? round(max(s.map((x) => x.speed)), 3),
    ascentM: a.ascentM ?? elev?.ascentM ?? null,
    descentM: a.descentM ?? elev?.descentM ?? null,
    avgPower: a.avgPower ?? round(avg(s.map((x) => x.power))),
    maxPower: a.maxPower ?? round(max(s.map((x) => x.power))),
  };
}

/**
 * Reduce la serie a `maxPoints` como mucho, promediando cada tramo (las gráficas no
 * necesitan un punto por segundo y así la actividad pesa poco).
 */
export function downsample(samples: ActivitySample[], maxPoints = MAX_SERIES_POINTS): ActivitySample[] {
  if (samples.length <= maxPoints) return samples.map(compact);
  const size = samples.length / maxPoints;
  const out: ActivitySample[] = [];
  for (let i = 0; i < maxPoints; i++) {
    const chunk = samples.slice(Math.floor(i * size), Math.floor((i + 1) * size));
    if (!chunk.length) continue;
    const mid = chunk[Math.floor(chunk.length / 2)]!;
    out.push(
      compact({
        t: mid.t,
        hr: round(avg(chunk.map((c) => c.hr))),
        speed: round(avg(chunk.map((c) => c.speed)), 2),
        cadence: round(avg(chunk.map((c) => c.cadence))),
        altitude: round(avg(chunk.map((c) => c.altitude)), 1),
        power: round(avg(chunk.map((c) => c.power))),
        distance: round(chunk[chunk.length - 1]!.distance, 1),
      }),
    );
  }
  return out;
}

/** Quita campos vacíos para que el JSON ocupe lo mínimo. */
function compact(s: ActivitySample): ActivitySample {
  const out: ActivitySample = { t: Math.round(s.t) };
  for (const k of ["hr", "speed", "cadence", "altitude", "power", "distance"] as const) {
    const v = s[k];
    if (finite(v))
      out[k] = k === "speed" ? round(v, 2) : k === "altitude" || k === "distance" ? round(v, 1) : Math.round(v);
  }
  return out;
}

/** Deportes donde se habla de ritmo (min/km) en vez de velocidad (km/h). */
export const PACE_SPORTS: ActivitySport[] = ["running", "trail_running", "treadmill", "walking", "hiking"];

/** «5:12/km» para correr y caminar; «28,4 km/h» para bici; «1:55/100 m» para nadar. */
export function formatSpeed(sport: ActivitySport, mps: number | null | undefined): string {
  if (!finite(mps) || mps <= 0) return "—";
  if (sport === "swimming") return `${formatPace(Math.round(100 / mps)).replace("/km", "")}/100 m`;
  if (sport === "rowing") return `${formatPace(Math.round(500 / mps)).replace("/km", "")}/500 m`;
  if (PACE_SPORTS.includes(sport)) return formatPace(Math.round(1000 / mps));
  return `${(mps * 3.6).toLocaleString("es-ES", { maximumFractionDigits: 1 })} km/h`;
}

export function formatDistance(m: number | null | undefined): string {
  if (!finite(m) || m <= 0) return "—";
  return m >= 1000
    ? `${(m / 1000).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`
    : `${Math.round(m)} m`;
}

/** Unidad de cadencia según deporte (pasos/min corriendo, rpm en bici, paladas/min nadando). */
export function cadenceUnit(sport: ActivitySport) {
  if (sport === "cycling" || sport === "indoor_cycling") return "rpm";
  if (sport === "swimming") return "paladas/min";
  if (sport === "rowing") return "paladas/min";
  return "pasos/min";
}

/** Prepara la actividad para guardar: completa el resumen y reduce la serie. */
export function finalizeActivity(a: ParsedActivity): ParsedActivity {
  const filled = fillSummaryFromSeries(a);
  return { ...filled, series: downsample(filled.series) };
}
