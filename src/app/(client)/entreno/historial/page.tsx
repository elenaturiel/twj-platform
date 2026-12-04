import type { Metadata } from "next";
import Link from "next/link";
import { requireClientWithAccess } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { todayInMadrid } from "@/lib/dates";
import { DAY_NAMES } from "@/domain/training/week";
import { getTrainingOverview } from "@/features/training/queries";
import { LOG_SELECT, LogsList, type LogWithSets } from "@/features/training/ui/logs-list";
import { ActivityUpload } from "@/features/activity/ui/activity-upload";
import { ACTIVITY_SELECT, ActivityList, type ActivityRow } from "@/features/activity/ui/activity-list";

export const metadata: Metadata = { title: "Historial" };

export default async function HistoryPage() {
  const ctx = await requireClientWithAccess();
  const supabase = await createClient();
  const [{ data }, { data: activities }, overview] = await Promise.all([
    supabase
      .from("workout_logs")
      .select(LOG_SELECT)
      .eq("client_id", ctx.client.id)
      .order("started_at", { ascending: false })
      .limit(50),
    supabase
      .from("activities")
      .select(ACTIVITY_SELECT)
      .eq("client_id", ctx.client.id)
      .order("started_at", { ascending: false })
      .limit(30),
    getTrainingOverview(ctx.client.id, todayInMadrid()),
  ]);

  // Sesiones de esta semana y la anterior que aún no están hechas (para «¿es una sesión de tu plan?»)
  const { block, weekIndex, done } = overview;
  const sessions = (block?.workout_weeks ?? [])
    .filter((w) => weekIndex !== null && (w.week_index === weekIndex || w.week_index === weekIndex - 1))
    .sort((a, b) => b.week_index - a.week_index)
    .flatMap((w) =>
      w.workout_sessions
        .filter((s) => !done.has(s.id))
        .map((s) => ({
          id: s.id,
          label: `${s.day_index != null ? `${DAY_NAMES[s.day_index]} · ` : ""}${s.title}${
            w.week_index === weekIndex ? "" : " (semana pasada)"
          }`,
        })),
    );

  return (
    <div className="space-y-4">
      <Link href="/entreno" className="text-sm text-muted-foreground hover:underline">
        ← Entreno
      </Link>
      <h1 className="text-3xl font-extrabold">Historial</h1>
      <section id="reloj" className="scroll-mt-20 space-y-3" aria-label="Actividades del reloj">
        <ActivityUpload sessions={sessions} />
        {activities?.length ? (
          <>
            <h2 className="text-xl font-bold">Actividades del reloj</h2>
            <ActivityList activities={activities as unknown as ActivityRow[]} canDelete />
          </>
        ) : null}
      </section>
      <section className="space-y-3" aria-label="Entrenos registrados">
        <h2 className="text-xl font-bold">Entrenos</h2>
        <LogsList logs={(data ?? []) as unknown as LogWithSets[]} />
      </section>
    </div>
  );
}
