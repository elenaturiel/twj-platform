import type { ActivitySport } from "./types";

/** Deporte y subdeporte del FIT (p. ej. running + trail) → deporte de la plataforma. */
export function sportFromFit(sport: unknown, subSport: unknown): ActivitySport {
  const s = String(sport ?? "");
  const sub = String(subSport ?? "");
  switch (s) {
    case "running":
      return sub === "trail"
        ? "trail_running"
        : sub === "treadmill" || sub === "indoorRunning"
          ? "treadmill"
          : "running";
    case "cycling":
    case "eBiking":
      return sub === "indoorCycling" || sub === "spin" || sub === "virtualActivity" ? "indoor_cycling" : "cycling";
    case "swimming":
      return "swimming";
    case "walking":
      return "walking";
    case "hiking":
    case "mountaineering":
      return "hiking";
    case "rowing":
      return "rowing";
    case "hiit":
      return "hiit";
    case "training":
      return sub === "strengthTraining" ? "strength" : sub === "cardioTraining" || sub === "hiit" ? "hiit" : "other";
    case "fitnessEquipment":
      return sub === "indoorRowing"
        ? "rowing"
        : sub === "treadmill"
          ? "treadmill"
          : sub === "strengthTraining"
            ? "strength"
            : sub === "indoorCycling"
              ? "indoor_cycling"
              : "other";
    default:
      return "other";
  }
}

/** Nombre libre (GPX <type>, TCX Sport="…", títulos) → deporte. */
export function sportFromText(text: string | null | undefined): ActivitySport {
  const t = (text ?? "").toLowerCase();
  if (/trail/.test(t)) return "trail_running";
  if (/treadmill|cinta/.test(t)) return "treadmill";
  if (/run|carrera|correr|footing|rodaje/.test(t)) return "running";
  if (/indoor.?cycl|spin|virtualride|virtual ride|rodillo/.test(t)) return "indoor_cycling";
  if (/bik|ride|cycl|bici/.test(t)) return "cycling";
  if (/swim|nata/.test(t)) return "swimming";
  if (/hik|sender|montaña/.test(t)) return "hiking";
  if (/walk|camina|paseo/.test(t)) return "walking";
  if (/row|remo/.test(t)) return "rowing";
  if (/strength|weight|fuerza|pesas/.test(t)) return "strength";
  if (/hiit|crossfit|hyrox|functional|funcional/.test(t)) return "hiit";
  return "other";
}

/** Deportes a pie: los relojes guardan la cadencia por pierna y se muestra en pasos/min. */
export const FOOT_SPORTS: ActivitySport[] = ["running", "trail_running", "treadmill", "walking", "hiking"];
