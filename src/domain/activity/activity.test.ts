import { describe, expect, it } from "vitest";
import { buildRunFit } from "./fixtures/build-fit";
import { ActivityFileError, parseActivityFile } from "./index";
import { downsample, elevation, formatDistance, formatSpeed } from "./summary";
import { sportFromFit, sportFromText } from "./sport";

describe("archivo .FIT (Garmin)", () => {
  const a = parseActivityFile("carrera.fit", buildRunFit());

  it("lee el resumen tal cual lo da el reloj", () => {
    expect(a).toMatchObject({
      source: "fit",
      sport: "running",
      startedAt: "2026-12-01T07:30:00.000Z",
      elapsedS: 600,
      movingS: 600,
      distanceM: 2000,
      avgHr: 140,
      maxHr: 160,
      avgCadence: 170, // 85 zancadas/min → pasos/min, como lo enseña Garmin
      maxCadence: 180,
      ascentM: 30,
      calories: 150,
      avgPower: 250,
      maxPower: 300,
    });
    expect(a.device).toMatch(/^Garmin/);
    expect(formatSpeed(a.sport, a.avgSpeed)).toBe("5:00/km");
  });

  it("trae las métricas avanzadas, las vueltas y una serie corta para las gráficas", () => {
    expect(a.extra).toEqual(
      expect.arrayContaining([
        { label: "Efecto aeróbico", value: "3,2" },
        { label: "Tiempo de contacto con el suelo", value: "245 ms" },
        { label: "Oscilación vertical", value: "8,5 cm" },
        { label: "Longitud de zancada", value: "1,18 m" },
      ]),
    );
    expect(a.laps.map((l) => [l.index, l.durationS, l.distanceM, l.avgHr, l.avgCadence])).toEqual([
      [1, 300, 1000, 130, 170],
      [2, 300, 1000, 150, 170],
    ]);
    expect(a.series.length).toBeLessThanOrEqual(400);
    expect(a.series[0]).toMatchObject({ t: 0, hr: 120, cadence: 170 });
    expect(a.series.at(-1)!.t).toBeGreaterThan(590);
    // Sin GPS: en la serie no hay coordenadas
    expect(Object.keys(a.series[0]!)).not.toContain("lat");
  });

  it("rechaza lo que no es un .FIT", () => {
    expect(() => parseActivityFile("x.fit", new TextEncoder().encode("hola"))).toThrow(ActivityFileError);
    expect(() => parseActivityFile("x.zip", new Uint8Array([1]))).toThrow(/\.zip/);
    expect(() => parseActivityFile("x.pdf", new Uint8Array([1]))).toThrow(/\.fit, \.gpx o \.tcx/);
  });
});

/** Punto cada 10 s hacia el norte: ~0,0009° de latitud son ~100 m. */
function gpx({ withExtensions = true } = {}) {
  const pts = Array.from({ length: 31 }, (_, i) => {
    const t = new Date(Date.UTC(2026, 11, 2, 18, 0, i * 10)).toISOString();
    const ext = withExtensions
      ? `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${150 + (i % 3)}</gpxtpx:hr><gpxtpx:cad>88</gpxtpx:cad></gpxtpx:TrackPointExtension></extensions>`
      : "";
    return `<trkpt lat="${(40.4 + i * 0.000449).toFixed(6)}" lon="-3.7"><ele>${650 + i}</ele><time>${t}</time>${ext}</trkpt>`;
  }).join("");
  return `<?xml version="1.0"?><gpx creator="Apple Watch (HealthFit)" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><name>Rodaje Retiro</name><type>running</type><trkseg>${pts}</trkseg></trk></gpx>`;
}

describe("archivo .GPX (Apple Watch, Strava…)", () => {
  it("calcula distancia, ritmo, pulso, cadencia y desnivel a partir de los puntos", () => {
    const a = parseActivityFile("rodaje.gpx", new TextEncoder().encode(gpx()));
    expect(a).toMatchObject({
      source: "gpx",
      sport: "running",
      title: "Rodaje Retiro",
      device: "Apple Watch (HealthFit)",
      startedAt: "2026-12-02T18:00:00.000Z",
      elapsedS: 300,
      avgCadence: 176, // 88 por pierna → pasos
      maxHr: 152,
      ascentM: 30,
    });
    expect(a.distanceM).toBeGreaterThan(1480);
    expect(a.distanceM).toBeLessThan(1520);
    expect(formatSpeed(a.sport, a.avgSpeed)).toMatch(/^3:2\d\/km$/);
  });

  it("sin pulsómetro también se lee (solo distancia y tiempo)", () => {
    const a = parseActivityFile("x.gpx", new TextEncoder().encode(gpx({ withExtensions: false })));
    expect(a.avgHr).toBeNull();
    expect(a.distanceM).toBeGreaterThan(1000);
  });

  it("un GPX sin horas no sirve", () => {
    const xml = `<gpx><trk><trkseg><trkpt lat="40" lon="-3"></trkpt></trkseg></trk></gpx>`;
    expect(() => parseActivityFile("x.gpx", new TextEncoder().encode(xml))).toThrow(/hora/);
  });
});

describe("archivo .TCX", () => {
  it("lee vueltas, calorías y pulso", () => {
    const point = (s: number, d: number, hr: number) =>
      `<Trackpoint><Time>${new Date(Date.UTC(2026, 11, 3, 9, 0, s)).toISOString()}</Time><DistanceMeters>${d}</DistanceMeters><HeartRateBpm><Value>${hr}</Value></HeartRateBpm><Cadence>90</Cadence></Trackpoint>`;
    const lap = (start: number, hr: number) =>
      `<Lap StartTime="${new Date(Date.UTC(2026, 11, 3, 9, 0, start)).toISOString()}"><TotalTimeSeconds>60</TotalTimeSeconds><DistanceMeters>500</DistanceMeters><Calories>20</Calories><AverageHeartRateBpm><Value>${hr}</Value></AverageHeartRateBpm><MaximumHeartRateBpm><Value>${hr + 10}</Value></MaximumHeartRateBpm><Track>${point(start, start * (500 / 60), hr)}${point(start + 60, (start + 60) * (500 / 60), hr)}</Track></Lap>`;
    const xml = `<TrainingCenterDatabase><Activities><Activity Sport="Biking"><Id>2026-12-03T09:00:00Z</Id>${lap(0, 130)}${lap(60, 150)}<Creator><Name>Wahoo ELEMNT</Name></Creator></Activity></Activities></TrainingCenterDatabase>`;
    const a = parseActivityFile("bici.tcx", new TextEncoder().encode(xml));
    expect(a).toMatchObject({
      source: "tcx",
      sport: "cycling",
      device: "Wahoo ELEMNT",
      distanceM: 1000,
      calories: 40,
      movingS: 120,
      maxHr: 160,
      avgCadence: 90, // en bici no se duplica
    });
    expect(a.laps.map((l) => [l.index, l.avgHr])).toEqual([
      [1, 130],
      [2, 150],
    ]);
    expect(formatSpeed(a.sport, a.avgSpeed)).toBe("30 km/h");
  });
});

describe("utilidades", () => {
  it("deporte desde el reloj o desde el nombre", () => {
    expect(sportFromFit("running", "trail")).toBe("trail_running");
    expect(sportFromFit("training", "strengthTraining")).toBe("strength");
    expect(sportFromFit("fitnessEquipment", "indoorRowing")).toBe("rowing");
    expect(sportFromText("Morning Ride")).toBe("cycling");
    expect(sportFromText("Natación piscina")).toBe("swimming");
  });

  it("formatos en español", () => {
    expect(formatDistance(10234)).toBe("10,23 km");
    expect(formatDistance(800)).toBe("800 m");
    expect(formatSpeed("swimming", 100 / 115)).toBe("1:55/100 m");
    expect(formatSpeed("running", null)).toBe("—");
  });

  it("el desnivel ignora el ruido del altímetro", () => {
    const noisy = Array.from({ length: 100 }, (_, t) => ({ t, altitude: 100 + (t % 2) }));
    expect(elevation(noisy)).toEqual({ ascentM: 0, descentM: 0 });
  });

  it("reduce series largas a 400 puntos como mucho", () => {
    const long = Array.from({ length: 7200 }, (_, t) => ({ t, hr: 140 }));
    const out = downsample(long);
    expect(out).toHaveLength(400);
    expect(out.every((s) => s.hr === 140)).toBe(true);
  });
});
