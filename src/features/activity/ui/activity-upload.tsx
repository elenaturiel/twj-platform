"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Watch } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ParsedActivity } from "@/domain/activity/types";
import { SPORT_LABELS } from "@/domain/activity/types";
import { formatDistance, formatSpeed } from "@/domain/activity/summary";
import { formatDuration } from "@/domain/training/time";
import { saveActivity } from "../actions";

const selectCls = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

/** Subir una actividad del reloj: se lee aquí mismo, en el móvil, y se guardan solo las métricas. */
export function ActivityUpload({ sessions }: { sessions: { id: string; label: string }[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; activity: ParsedActivity } | null>(null);
  const [reading, setReading] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [comment, setComment] = useState("");
  const [pending, start] = useTransition();

  async function onFile(f: File) {
    if (f.size > 30 * 1024 * 1024) return void toast.error("El archivo es demasiado grande (máx. 30 MB).");
    setReading(true);
    try {
      const { parseActivityFile } = await import("@/domain/activity");
      const activity = parseActivityFile(f.name, await f.arrayBuffer());
      setFile({ name: f.name, activity });
    } catch (e) {
      setFile(null);
      toast.error(e instanceof Error && e.message ? e.message : "No se ha podido leer el archivo.");
      if (input.current) input.current.value = "";
    } finally {
      setReading(false);
    }
  }

  // Si se eligió el archivo antes de que la página terminara de cargar
  useEffect(() => {
    const f = input.current?.files?.[0];
    if (f) void onFile(f);
  }, []);

  function save() {
    if (!file) return;
    start(async () => {
      const r = await saveActivity({
        activity: file.activity,
        fileName: file.name,
        sessionId: sessionId || null,
        comment,
      });
      if (!r.ok) return void toast.error(r.error);
      toast.success("Actividad guardada. Jaime ya la puede ver.");
      setFile(null);
      setSessionId("");
      setComment("");
      if (input.current) input.current.value = "";
      router.refresh();
    });
  }

  const a = file?.activity;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Watch className="size-4 text-accent" aria-hidden /> Subir actividad del reloj
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          Garmin, Apple Watch, Coros, Polar, Suunto… Sube el archivo de la actividad (.fit, .gpx o .tcx) y Jaime verá
          distancia, ritmo, pulsaciones, cadencia, vueltas y todo lo que haya medido tu reloj. No se guarda tu recorrido
          GPS.
        </p>
        <input
          ref={input}
          type="file"
          accept=".fit,.gpx,.tcx,.zip"
          aria-label="Archivo de la actividad"
          className="block w-full max-w-xs text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5"
          onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
        />
        {reading ? <p className="text-muted-foreground">Leyendo el archivo…</p> : null}

        {a ? (
          <div className="space-y-3 rounded-lg border p-3" aria-label="Vista previa de la actividad">
            <p className="font-semibold">
              {a.title ?? SPORT_LABELS[a.sport]} ·{" "}
              {new Date(a.startedAt).toLocaleString("es-ES", {
                timeZone: "Europe/Madrid",
                weekday: "long",
                day: "numeric",
                month: "long",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
            <p className="text-muted-foreground">
              {[
                a.distanceM ? formatDistance(a.distanceM) : null,
                formatDuration(a.movingS ?? a.elapsedS),
                a.avgSpeed ? formatSpeed(a.sport, a.avgSpeed) : null,
                a.avgHr ? `${Math.round(a.avgHr)} ppm de media` : null,
                a.device,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {sessions.length ? (
              <div className="space-y-1">
                <Label htmlFor="activity-session">¿Es una sesión de tu plan?</Label>
                <select
                  id="activity-session"
                  className={selectCls}
                  value={sessionId}
                  onChange={(e) => setSessionId(e.target.value)}
                >
                  <option value="">No, es una actividad aparte</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      Sí: {s.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">Si eliges una sesión, queda marcada como hecha.</p>
              </div>
            ) : null}
            <div className="space-y-1">
              <Label htmlFor="activity-comment">Comentario para Jaime (opcional)</Label>
              <Textarea
                id="activity-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={2000}
                placeholder="Cómo te has sentido, molestias, si hacía mucho calor…"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={save} disabled={pending}>
                {pending ? "Guardando…" : "Guardar actividad"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  setFile(null);
                  if (input.current) input.current.value = "";
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : null}

        <details className="rounded-lg border px-3 py-2">
          <summary className="cursor-pointer font-medium">¿Cómo saco el archivo de mi reloj?</summary>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-muted-foreground">
            <li>
              <strong className="text-foreground">Garmin:</strong> entra en la web de Garmin Connect (desde el ordenador
              o el navegador del móvil), abre la actividad, pulsa el engranaje ⚙ y elige «Exportar original». Te
              descarga un .zip: ábrelo y sube el archivo .fit que hay dentro. También vale «Exportar a TCX» o «Exportar
              a GPX».
            </li>
            <li>
              <strong className="text-foreground">Strava</strong> (si tu reloj se sincroniza con Strava): abre la
              actividad en la web, pulsa los tres puntos «···» y elige «Exportar GPX» o «Exportar original».
            </li>
            <li>
              <strong className="text-foreground">Apple Watch:</strong> la app Salud no exporta entrenos sueltos. Usa
              una app que los exporte (por ejemplo HealthFit o RunGap) o, si lo sincronizas con Strava, descárgalo desde
              Strava como arriba.
            </li>
            <li>
              <strong className="text-foreground">Coros, Polar, Suunto, Wahoo:</strong> desde su app o su web, abre la
              actividad y busca «Exportar» o «Compartir archivo» (.fit, .gpx o .tcx).
            </li>
          </ul>
        </details>
      </CardContent>
    </Card>
  );
}
