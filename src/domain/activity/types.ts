/** Una actividad del reloj ya leída (FIT, GPX o TCX), lista para guardar. Sin GPS. */
export const ACTIVITY_SPORTS = [
  "running",
  "trail_running",
  "treadmill",
  "cycling",
  "indoor_cycling",
  "swimming",
  "walking",
  "hiking",
  "strength",
  "hiit",
  "rowing",
  "other",
] as const;
export type ActivitySport = (typeof ACTIVITY_SPORTS)[number];

export const SPORT_LABELS: Record<ActivitySport, string> = {
  running: "Carrera",
  trail_running: "Trail",
  treadmill: "Cinta",
  cycling: "Bici",
  indoor_cycling: "Bici indoor",
  swimming: "Natación",
  walking: "Caminata",
  hiking: "Senderismo",
  strength: "Fuerza",
  hiit: "HIIT",
  rowing: "Remo",
  other: "Actividad",
};

/** Muestra de la serie (s desde el inicio). Velocidad en m/s, cadencia en pasos o rpm por minuto. */
export type ActivitySample = {
  t: number;
  hr?: number | null;
  speed?: number | null;
  cadence?: number | null;
  altitude?: number | null;
  power?: number | null;
  distance?: number | null;
};

export type ActivityLap = {
  index: number;
  durationS: number;
  distanceM: number | null;
  avgHr: number | null;
  maxHr: number | null;
  avgCadence: number | null;
  avgSpeed: number | null;
  ascentM: number | null;
  avgPower: number | null;
};

export type ActivityExtra = { label: string; value: string };

export type ParsedActivity = {
  source: "fit" | "gpx" | "tcx";
  sport: ActivitySport;
  title: string | null;
  device: string | null;
  startedAt: string; // ISO
  elapsedS: number;
  movingS: number | null;
  distanceM: number | null;
  avgHr: number | null;
  maxHr: number | null;
  avgCadence: number | null;
  maxCadence: number | null;
  avgSpeed: number | null;
  maxSpeed: number | null;
  ascentM: number | null;
  descentM: number | null;
  calories: number | null;
  avgPower: number | null;
  maxPower: number | null;
  extra: ActivityExtra[];
  laps: ActivityLap[];
  series: ActivitySample[];
};

/** Lo que va a la base de datos: la serie reducida a lo justo para las gráficas. */
export const MAX_SERIES_POINTS = 400;
