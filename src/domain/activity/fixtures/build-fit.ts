import { Encoder, Profile, type Mesg } from "@garmin/fitsdk";

/**
 * Genera un .FIT de prueba como el de un Garmin: 10 min corriendo a 5:00/km con dos
 * vueltas, pulso subiendo de 120 a 160 y cadencia de 85 zancadas/min (= 170 pasos/min).
 */
export function buildRunFit(start = new Date("2026-12-01T07:30:00Z")) {
  const enc = new Encoder();
  const put = (num: number, m: Record<string, unknown>) => enc.onMesg(num, m as Mesg);
  const at = (s: number) => new Date(start.getTime() + s * 1000);
  put(Profile.MesgNum.FILE_ID, {
    type: "activity",
    manufacturer: "garmin",
    product: 4315,
    timeCreated: start,
    serialNumber: 1234,
  });
  const speed = 1000 / 300; // 5:00/km
  for (let s = 0; s <= 600; s++) {
    put(Profile.MesgNum.RECORD, {
      timestamp: at(s),
      heartRate: Math.round(120 + (40 * s) / 600),
      enhancedSpeed: speed,
      cadence: 85,
      fractionalCadence: 0,
      enhancedAltitude: 600 + (s < 300 ? s / 10 : 30 - (s - 300) / 10),
      distance: speed * s,
      power: 250,
    });
  }
  for (const [i, from] of [0, 300].entries())
    put(Profile.MesgNum.LAP, {
      messageIndex: i,
      timestamp: at(from + 300),
      startTime: at(from),
      totalElapsedTime: 300,
      totalTimerTime: 300,
      totalDistance: 1000,
      avgHeartRate: i === 0 ? 130 : 150,
      maxHeartRate: i === 0 ? 140 : 160,
      avgCadence: 85,
      enhancedAvgSpeed: speed,
      totalAscent: i === 0 ? 30 : 0,
      avgPower: 250,
    });
  put(Profile.MesgNum.SESSION, {
    messageIndex: 0,
    timestamp: at(600),
    startTime: start,
    sport: "running",
    subSport: "street",
    totalElapsedTime: 600,
    totalTimerTime: 600,
    totalDistance: 2000,
    avgHeartRate: 140,
    maxHeartRate: 160,
    avgCadence: 85,
    maxCadence: 90,
    enhancedAvgSpeed: speed,
    enhancedMaxSpeed: 3.6,
    totalAscent: 30,
    totalDescent: 30,
    totalCalories: 150,
    avgPower: 250,
    maxPower: 300,
    totalTrainingEffect: 3.2,
    avgStanceTime: 245,
    avgVerticalOscillation: 85,
    avgStepLength: 1180,
    firstLapIndex: 0,
    numLaps: 2,
  });
  put(Profile.MesgNum.ACTIVITY, {
    timestamp: at(600),
    totalTimerTime: 600,
    numSessions: 1,
    type: "manual",
  });
  return enc.close();
}
