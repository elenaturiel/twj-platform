import { Decoder, Stream } from "@garmin/fitsdk";
import { finalizeActivity } from "./summary";
import { FOOT_SPORTS, sportFromFit } from "./sport";
import type { ActivityExtra, ActivityLap, ActivitySample, ParsedActivity } from "./types";

type Msg = Record<string, unknown>;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const date = (v: unknown): Date | null => (v instanceof Date && !Number.isNaN(v.getTime()) ? v : null);
const es = (v: number, d = 1) => v.toLocaleString("es-ES", { maximumFractionDigits: d, minimumFractionDigits: 0 });

export class ActivityFileError extends Error {}

/** «garmin» + «fr965» → «Garmin fr965» */
function deviceName(messages: Record<string, Msg[] | undefined>): string | null {
  const id = messages.fileIdMesgs?.[0];
  const creator = messages.deviceInfoMesgs?.find((d) => d.deviceIndex === "creator") ?? messages.deviceInfoMesgs?.[0];
  const maker = String(id?.manufacturer ?? creator?.manufacturer ?? "").trim();
  const product = String(
    creator?.productName ?? id?.garminProduct ?? creator?.garminProduct ?? id?.productName ?? "",
  ).trim();
  const name = [maker && maker[0]!.toUpperCase() + maker.slice(1), product].filter(Boolean).join(" ");
  return name && !/^\d+$/.test(name) ? name.slice(0, 120) : null;
}

/** Métricas avanzadas del reloj, solo las que trae el archivo. */
function extras(s: Msg): ActivityExtra[] {
  const out: ActivityExtra[] = [];
  const add = (label: string, v: number | null, fmt: (n: number) => string) => {
    if (v !== null && v > 0) out.push({ label, value: fmt(v) });
  };
  add("Efecto aeróbico", num(s.totalTrainingEffect), (v) => es(v));
  add("Efecto anaeróbico", num(s.totalAnaerobicTrainingEffect), (v) => es(v));
  add("Carga de entrenamiento", num(s.trainingLoadPeak), (v) => es(v, 0));
  add("Tiempo de contacto con el suelo", num(s.avgStanceTime), (v) => `${es(v, 0)} ms`);
  add("Oscilación vertical", num(s.avgVerticalOscillation), (v) => `${es(v / 10)} cm`);
  add("Ratio vertical", num(s.avgVerticalRatio), (v) => `${es(v)} %`);
  add("Longitud de zancada", num(s.avgStepLength), (v) => `${es(v / 1000, 2)} m`);
  add("Potencia normalizada", num(s.normalizedPower), (v) => `${es(v, 0)} W`);
  add("TSS", num(s.trainingStressScore), (v) => es(v, 0));
  add("Factor de intensidad", num(s.intensityFactor), (v) => es(v, 2));
  add("Respiración media", num(s.enhancedAvgRespirationRate), (v) => `${es(v, 0)} resp/min`);
  add("Temperatura media", num(s.avgTemperature), (v) => `${es(v, 0)} °C`);
  add("Piscina", num(s.poolLength), (v) => `${es(v, 0)} m`);
  add("Largos", num(s.numActiveLengths), (v) => es(v, 0));
  add("Brazadas totales", num(s.totalCycles), (v) => es(v, 0));
  return out;
}

/** Lee un archivo .FIT (Garmin, Coros, Polar, Suunto, Wahoo…) con el SDK oficial de Garmin. */
export function parseFit(bytes: ArrayBuffer | Uint8Array): ParsedActivity {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const stream = Stream.fromByteArray(Array.from(u8));
  if (!Decoder.isFIT(stream)) throw new ActivityFileError("No es un archivo .FIT válido.");
  const decoder = new Decoder(stream);
  const { messages, errors } = decoder.read({
    applyScaleAndOffset: true,
    expandSubFields: true,
    expandComponents: true,
    convertTypesToStrings: true,
    convertDateTimesToDates: true,
    mergeHeartRates: true,
  });
  const m = messages as unknown as Record<string, Msg[] | undefined>;
  const session = m.sessionMesgs?.[0];
  const records = m.recordMesgs ?? [];
  if (!session && !records.length)
    throw new ActivityFileError(
      errors.length ? "El archivo .FIT está dañado o incompleto." : "El archivo no tiene ninguna actividad.",
    );

  const sport = sportFromFit(
    session?.sport ?? m.sportMesgs?.[0]?.sport,
    session?.subSport ?? m.sportMesgs?.[0]?.subSport,
  );
  const foot = FOOT_SPORTS.includes(sport);
  // Cadencia: a pie el reloj la guarda por pierna (zancadas) → pasos/min
  const cad = (c: unknown, frac: unknown) => {
    const v = num(c);
    if (v === null) return null;
    const full = v + (num(frac) ?? 0);
    return foot ? Math.round(full * 2) : Math.round(full);
  };

  const start =
    date(session?.startTime) ?? date(records[0]?.timestamp) ?? date(m.activityMesgs?.[0]?.timestamp) ?? null;
  if (!start) throw new ActivityFileError("El archivo no dice cuándo se hizo la actividad.");
  const t0 = start.getTime();

  const series: ActivitySample[] = records
    .map((r) => {
      const ts = date(r.timestamp);
      if (!ts) return null;
      return {
        t: (ts.getTime() - t0) / 1000,
        hr: num(r.heartRate),
        speed: num(r.enhancedSpeed) ?? num(r.speed),
        cadence: cad(r.cadence, r.fractionalCadence),
        altitude: num(r.enhancedAltitude) ?? num(r.altitude),
        power: num(r.power),
        distance: num(r.distance),
      } satisfies ActivitySample;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null && x.t >= 0);

  const laps: ActivityLap[] = (m.lapMesgs ?? []).map((l, i) => ({
    index: i + 1,
    durationS: Math.round(num(l.totalTimerTime) ?? num(l.totalElapsedTime) ?? 0),
    distanceM: num(l.totalDistance),
    avgHr: num(l.avgHeartRate),
    maxHr: num(l.maxHeartRate),
    avgCadence: cad(l.avgCadence ?? l.avgRunningCadence, l.avgFractionalCadence),
    avgSpeed: num(l.enhancedAvgSpeed) ?? num(l.avgSpeed),
    ascentM: num(l.totalAscent),
    avgPower: num(l.avgPower),
  }));

  const s = session ?? {};
  return finalizeActivity({
    source: "fit",
    sport,
    title: null,
    device: deviceName(m),
    startedAt: start.toISOString(),
    elapsedS: Math.round(num(s.totalElapsedTime) ?? 0),
    movingS: num(s.totalTimerTime) === null ? null : Math.round(num(s.totalTimerTime)!),
    distanceM: num(s.totalDistance),
    avgHr: num(s.avgHeartRate),
    maxHr: num(s.maxHeartRate),
    avgCadence: cad(s.avgCadence ?? s.avgRunningCadence, s.avgFractionalCadence),
    maxCadence: cad(s.maxCadence ?? s.maxRunningCadence, s.maxFractionalCadence),
    avgSpeed: num(s.enhancedAvgSpeed) ?? num(s.avgSpeed),
    maxSpeed: num(s.enhancedMaxSpeed) ?? num(s.maxSpeed),
    ascentM: num(s.totalAscent),
    descentM: num(s.totalDescent),
    calories: num(s.totalCalories),
    avgPower: num(s.avgPower),
    maxPower: num(s.maxPower),
    extra: extras(s),
    laps: laps.length > 1 ? laps : [],
    series,
  });
}
