"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getClientContext } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateQuietly } from "@/features/engagement/engine.server";
import { ACTIVITY_SPORTS, SPORT_LABELS, type ParsedActivity } from "@/domain/activity/types";
import { formatDistance, formatSpeed } from "@/domain/activity/summary";
import { formatDuration } from "@/domain/training/time";

export type SaveActivityResult = { ok: true; id: string } | { ok: false; error: string };

const n = (min: number, max: number) => z.number().min(min).max(max).nullable();
const sample = z.object({
  t: z.number().min(0).max(604800),
  hr: n(20, 260).optional(),
  speed: n(0, 100).optional(),
  cadence: n(0, 400).optional(),
  altitude: n(-500, 9000).optional(),
  power: n(0, 3000).optional(),
  distance: n(0, 2000000).optional(),
});
const lap = z.object({
  index: z.number().int().min(1).max(1000),
  durationS: z.number().min(0).max(604800),
  distanceM: n(0, 2000000),
  avgHr: n(20, 260),
  maxHr: n(20, 260),
  avgCadence: n(0, 400),
  avgSpeed: n(0, 100),
  ascentM: n(0, 100000),
  avgPower: n(0, 3000),
});
const activitySchema = z.object({
  source: z.enum(["fit", "gpx", "tcx"]),
  sport: z.enum(ACTIVITY_SPORTS),
  title: z.string().trim().max(120).nullable(),
  device: z.string().trim().max(120).nullable(),
  startedAt: z.iso.datetime({ offset: true }),
  elapsedS: z.number().int().min(1, { error: "La actividad no tiene duración." }).max(604800),
  movingS: z.number().int().min(0).max(604800).nullable(),
  distanceM: n(0, 2000000),
  avgHr: n(20, 260),
  maxHr: n(20, 260),
  avgCadence: n(0, 400),
  maxCadence: n(0, 400),
  avgSpeed: n(0, 100),
  maxSpeed: n(0, 100),
  ascentM: n(0, 100000),
  descentM: n(0, 100000),
  calories: n(0, 50000),
  avgPower: n(0, 3000),
  maxPower: n(0, 3000),
  extra: z.array(z.object({ label: z.string().max(60), value: z.string().max(60) })).max(40),
  laps: z.array(lap).max(500),
  series: z.array(sample).max(400),
});

const r = (v: number | null) => (v === null ? null : Math.round(v));

/**
 * Guarda una actividad del reloj leída en el móvil del cliente. Si dice que es una
 * sesión de su plan, la sesión queda como hecha (o se enlaza al entreno que ya registró).
 */
export async function saveActivity(input: {
  activity: ParsedActivity;
  fileName: string;
  sessionId: string | null;
  comment: string;
}): Promise<SaveActivityResult> {
  const ctx = await getClientContext();
  if (!ctx || ctx.access.kind !== "ok") return { ok: false, error: "Tu cuenta no tiene acceso ahora mismo." };
  const parsed = activitySchema.safeParse(input.activity);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "La actividad no es válida." };
  const a = parsed.data;
  if (new Date(a.startedAt).getTime() > Date.now() + 36e5)
    return { ok: false, error: "La actividad tiene fecha futura: revisa la hora del reloj." };
  if (input.sessionId && !z.uuid().safeParse(input.sessionId).success) return { ok: false, error: "Sesión no válida." };
  const comment = input.comment.trim().slice(0, 2000) || null;
  const supabase = await createClient();
  const clientId = ctx.client.id;

  // ¿Es una sesión del plan? Se enlaza al entreno ya registrado o se registra como hecha
  let workoutLogId: string | null = null;
  let sessionTitle: string | null = null;
  if (input.sessionId) {
    const { data: session } = await supabase
      .from("workout_sessions")
      .select("id, title")
      .eq("id", input.sessionId)
      .maybeSingle();
    if (!session) return { ok: false, error: "Esa sesión no es tuya." };
    sessionTitle = session.title;
    const { data: existing } = await supabase
      .from("workout_logs")
      .select("id")
      .eq("client_id", clientId)
      .eq("session_id", session.id)
      .not("completed_at", "is", null)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing) workoutLogId = existing.id;
    else {
      const id = crypto.randomUUID();
      const end = new Date(new Date(a.startedAt).getTime() + a.elapsedS * 1000).toISOString();
      const { error } = await supabase.from("workout_logs").insert({
        id,
        client_id: clientId,
        session_id: session.id,
        title: session.title,
        started_at: a.startedAt,
        completed_at: end,
        total_time_s: a.movingS ?? a.elapsedS,
        comment,
      });
      if (error) return { ok: false, error: "No se ha podido marcar la sesión como hecha." };
      workoutLogId = id;
    }
  }

  const { data: saved, error } = await supabase
    .from("activities")
    .insert({
      client_id: clientId,
      workout_log_id: workoutLogId,
      source: a.source,
      file_name: input.fileName.slice(0, 200) || null,
      device: a.device,
      sport: a.sport,
      title: a.title ?? sessionTitle,
      started_at: a.startedAt,
      elapsed_s: a.elapsedS,
      moving_s: a.movingS,
      distance_m: a.distanceM,
      avg_hr: r(a.avgHr),
      max_hr: r(a.maxHr),
      avg_cadence: r(a.avgCadence),
      max_cadence: r(a.maxCadence),
      avg_speed_mps: a.avgSpeed,
      max_speed_mps: a.maxSpeed,
      ascent_m: r(a.ascentM),
      descent_m: r(a.descentM),
      calories: r(a.calories),
      avg_power: r(a.avgPower),
      max_power: r(a.maxPower),
      extra: a.extra,
      laps: a.laps,
      series: a.series,
      comment,
    })
    .select("id")
    .single();
  if (error || !saved)
    return {
      ok: false,
      error: error?.code === "23505" ? "Esta actividad ya la habías subido." : "No se ha podido guardar la actividad.",
    };

  // Aviso a Jaime con lo más importante
  const label = SPORT_LABELS[a.sport];
  await createAdminClient().rpc("notify_staff", {
    p_type: "workout_completed",
    p_title: `${ctx.viewer.fullName} ha subido ${sessionTitle ? `«${sessionTitle}»` : label.toLowerCase()} del reloj`,
    p_body: [
      a.distanceM ? formatDistance(a.distanceM) : null,
      formatDuration(a.movingS ?? a.elapsedS),
      a.avgSpeed ? formatSpeed(a.sport, a.avgSpeed) : null,
      a.avgHr ? `${Math.round(a.avgHr)} ppm` : null,
      comment ? `«${comment.slice(0, 140)}»` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    p_link: `/panel/clientes/${clientId}/entreno`,
    p_client_id: clientId,
  });

  revalidatePath("/entreno", "layout");
  revalidatePath("/hoy");
  await evaluateQuietly(clientId);
  return { ok: true, id: saved.id };
}

/** El cliente borra una actividad suya (la sesión del plan, si se marcó, sigue registrada). */
export async function deleteActivity(id: string): Promise<{ ok: boolean }> {
  const ctx = await getClientContext();
  if (!ctx || !z.uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("activities").delete().eq("id", id).eq("client_id", ctx.client.id);
  revalidatePath("/entreno", "layout");
  return { ok: !error };
}
