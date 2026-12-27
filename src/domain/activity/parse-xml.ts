import { XMLParser } from "fast-xml-parser";
import { finalizeActivity, haversine } from "./summary";
import { ActivityFileError } from "./parse-fit";
import { FOOT_SPORTS, sportFromText } from "./sport";
import type { ActivityLap, ActivitySample, ActivitySport, ParsedActivity } from "./types";

type Node = Record<string, unknown>;
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  removeNSPrefix: true,
  parseTagValue: false,
  // Que los puntos, vueltas y pistas sean siempre listas aunque haya uno solo
  isArray: (name) => ["trk", "trkseg", "trkpt", "Activity", "Lap", "Track", "Trackpoint"].includes(name),
});

const list = (v: unknown): Node[] => (Array.isArray(v) ? (v as Node[]) : v ? [v as Node] : []);
const text = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  if (typeof v === "object") return text((v as Node)["#text"] ?? (v as Node).Value);
  const s = String(v).trim();
  return s || null;
};
const num = (v: unknown): number | null => {
  const s = text(v);
  if (s === null) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const time = (v: unknown): number | null => {
  const s = text(v);
  const t = s ? Date.parse(s) : NaN;
  return Number.isFinite(t) ? t : null;
};
/** Busca un campo dentro de las extensiones, se llame como se llame el espacio de nombres. */
function findDeep(node: unknown, keys: string[], depth = 0): unknown {
  if (!node || typeof node !== "object" || depth > 4) return undefined;
  for (const [k, v] of Object.entries(node as Node)) {
    if (keys.includes(k.toLowerCase())) return v;
    const found = findDeep(v, keys, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** Algunos relojes guardan la cadencia a pie por pierna (≈85) y otros en pasos (≈170). */
function footCadence(sport: ActivitySport, c: number | null) {
  if (c === null || c <= 0) return null;
  return FOOT_SPORTS.includes(sport) && c < 120 ? c * 2 : c;
}

function emptyActivity(source: "gpx" | "tcx", sport: ActivitySport, startedAt: number): ParsedActivity {
  return {
    source,
    sport,
    title: null,
    device: null,
    startedAt: new Date(startedAt).toISOString(),
    elapsedS: 0,
    movingS: null,
    distanceM: null,
    avgHr: null,
    maxHr: null,
    avgCadence: null,
    maxCadence: null,
    avgSpeed: null,
    maxSpeed: null,
    ascentM: null,
    descentM: null,
    calories: null,
    avgPower: null,
    maxPower: null,
    extra: [],
    laps: [],
    series: [],
  };
}

/** Une los puntos: tiempo desde el inicio y distancia acumulada (de las coordenadas si hace falta). */
type RawPoint = {
  at: number;
  lat: number | null;
  lon: number | null;
  distance: number | null;
  hr: number | null;
  cadence: number | null;
  altitude: number | null;
  power: number | null;
  speed: number | null;
};
function toSeries(points: RawPoint[], t0: number): ActivitySample[] {
  // 1) distancia acumulada: la del reloj si la trae; si no, sumando tramos entre coordenadas
  let acc = 0;
  const distances = points.map((p, i) => {
    const prev = points[i - 1];
    if (prev && p.lat !== null && p.lon !== null && prev.lat !== null && prev.lon !== null)
      acc += haversine(prev.lat, prev.lon, p.lat, p.lon);
    return p.distance ?? (p.lat !== null ? acc : null);
  });
  // 2) velocidad: la del reloj, o distancia recorrida / tiempo desde el punto anterior
  return points.map((p, i) => {
    const prev = points[i - 1];
    const d = distances[i] ?? null;
    const dPrev = i > 0 ? (distances[i - 1] ?? null) : null;
    const dt = prev ? (p.at - prev.at) / 1000 : 0;
    const speed = p.speed ?? (dt > 0 && d !== null && dPrev !== null ? Math.max(0, (d - dPrev) / dt) : null);
    return {
      t: (p.at - t0) / 1000,
      hr: p.hr,
      cadence: p.cadence,
      altitude: p.altitude,
      power: p.power,
      distance: d,
      speed,
    };
  });
}

/** Lee un .GPX (Strava, Apple Watch vía HealthFit/RunGap, Polar, Suunto, Coros…). */
export function parseGpx(xml: string): ParsedActivity {
  let doc: Node;
  try {
    doc = parser.parse(xml) as Node;
  } catch {
    throw new ActivityFileError("No se ha podido leer el archivo .GPX.");
  }
  const gpx = doc.gpx as Node | undefined;
  if (!gpx) throw new ActivityFileError("No es un archivo .GPX válido.");
  const trk = list(gpx.trk)[0];
  const sport = sportFromText(`${text(trk?.type) ?? ""} ${text(trk?.name) ?? ""}`);
  const raw: RawPoint[] = list(trk?.trkseg)
    .flatMap((seg) => list(seg.trkpt))
    .map((p) => {
      const ext = p.extensions;
      return {
        at: time(p.time) ?? NaN,
        lat: num(p["@lat"]),
        lon: num(p["@lon"]),
        distance: num(findDeep(ext, ["distance"])),
        hr: num(findDeep(ext, ["hr", "heartrate"])),
        cadence: footCadence(sport, num(findDeep(ext, ["cad", "cadence", "runcadence"]))),
        altitude: num(p.ele),
        power: num(findDeep(ext, ["power", "watts"])),
        speed: num(findDeep(ext, ["speed"])),
      };
    })
    .filter((p) => Number.isFinite(p.at))
    .sort((a, b) => a.at - b.at);
  if (!raw.length) throw new ActivityFileError("El .GPX no tiene puntos con hora: no se puede saber qué hiciste.");
  const t0 = raw[0]!.at;
  const a = emptyActivity("gpx", sport, t0);
  a.title = text(trk?.name)?.slice(0, 120) ?? null;
  a.device = text(gpx["@creator"])?.slice(0, 120) ?? null;
  a.series = toSeries(raw, t0);
  return finalizeActivity(a);
}

/** Lee un .TCX (Garmin, Polar, Wahoo, Zwift…). */
export function parseTcx(xml: string): ParsedActivity {
  let doc: Node;
  try {
    doc = parser.parse(xml) as Node;
  } catch {
    throw new ActivityFileError("No se ha podido leer el archivo .TCX.");
  }
  const db = doc.TrainingCenterDatabase as Node | undefined;
  const act = list((db?.Activities as Node | undefined)?.Activity)[0];
  if (!act) throw new ActivityFileError("El .TCX no tiene ninguna actividad.");
  const sport = sportFromText(text(act["@Sport"]));
  const lapsRaw = list(act.Lap);
  const raw: RawPoint[] = lapsRaw
    .flatMap((l) => list(l.Track).flatMap((t) => list(t.Trackpoint)))
    .map((p) => {
      const pos = p.Position as Node | undefined;
      const ext = p.Extensions;
      return {
        at: time(p.Time) ?? NaN,
        lat: num(pos?.LatitudeDegrees),
        lon: num(pos?.LongitudeDegrees),
        distance: num(p.DistanceMeters),
        hr: num(p.HeartRateBpm),
        cadence: footCadence(sport, num(p.Cadence) ?? num(findDeep(ext, ["runcadence"]))),
        altitude: num(p.AltitudeMeters),
        power: num(findDeep(ext, ["watts"])),
        speed: num(findDeep(ext, ["speed"])),
      };
    })
    .filter((p) => Number.isFinite(p.at))
    .sort((a, b) => a.at - b.at);
  const t0 = time(act.Id) ?? time(lapsRaw[0]?.["@StartTime"]) ?? raw[0]?.at ?? null;
  if (t0 === null) throw new ActivityFileError("El .TCX no dice cuándo se hizo la actividad.");
  const a = emptyActivity("tcx", sport, t0);
  const creator = act.Creator as Node | undefined;
  a.device = text(creator?.Name)?.slice(0, 120) ?? null;
  a.series = toSeries(raw, t0);

  const sum = (f: (l: Node) => number | null) => {
    const v = lapsRaw.map(f).filter((x): x is number => x !== null);
    return v.length ? v.reduce((x, y) => x + y, 0) : null;
  };
  const totalTime = sum((l) => num(l.TotalTimeSeconds));
  a.movingS = totalTime === null ? null : Math.round(totalTime);
  a.distanceM = sum((l) => num(l.DistanceMeters));
  a.calories = sum((l) => num(l.Calories));
  const lastT = a.series.length ? a.series[a.series.length - 1]!.t : 0;
  a.elapsedS = Math.round(Math.max(lastT, totalTime ?? 0));
  const maxes = lapsRaw.map((l) => num(l.MaximumHeartRateBpm)).filter((x): x is number => x !== null);
  a.maxHr = maxes.length ? Math.max(...maxes) : null;
  if (lapsRaw.length > 1)
    a.laps = lapsRaw.map((l, i): ActivityLap => {
      const d = num(l.DistanceMeters);
      const s = num(l.TotalTimeSeconds);
      return {
        index: i + 1,
        durationS: Math.round(s ?? 0),
        distanceM: d,
        avgHr: num(l.AverageHeartRateBpm),
        maxHr: num(l.MaximumHeartRateBpm),
        avgCadence: footCadence(sport, num(l.Cadence) ?? num(findDeep(l.Extensions, ["avgruncadence"]))),
        avgSpeed: d && s ? d / s : null,
        ascentM: null,
        avgPower: num(findDeep(l.Extensions, ["avgwatts"])),
      };
    });
  return finalizeActivity(a);
}
