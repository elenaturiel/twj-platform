"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { normalize } from "@/domain/training/import";
import type { AddToLibraryResult } from "./library-actions";

/** Nombres del Excel que no coinciden con la biblioteca (sin mirar mayúsculas ni tildes). */
export function notInLibrary(names: string[], library: string[]) {
  const known = new Set(library.map(normalize));
  const seen = new Set<string>();
  return names.filter((n) => {
    const k = normalize(n);
    if (known.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const COPY = {
  food: {
    library: "la biblioteca de alimentos",
    one: "alimento",
    many: "alimentos",
    added: "Se añade sin datos nutricionales: complétalos en Biblioteca → Alimentos.",
    skipped:
      "Los que no añadas se crearán igualmente al importar, sin datos nutricionales, para que completes después.",
  },
  exercise: {
    library: "la biblioteca de ejercicios",
    one: "ejercicio",
    many: "ejercicios",
    added: "Se añade sin vídeo ni ficha: complétalos en Biblioteca → Ejercicios.",
    skipped: "Los que no añadas se guardarán en la rutina con el nombre tal cual, sin vídeo ni ficha.",
  },
} as const;

/**
 * Revisión del Excel: lo que no está en la biblioteca, con «¿Quieres añadirlo? Sí / No»
 * uno a uno y, si hay varios, «¿Quieres añadirlos todos de golpe?».
 */
export function NotInLibrary({
  names,
  kind,
  onAdd,
}: {
  names: string[];
  kind: "food" | "exercise";
  onAdd: (names: string[]) => Promise<AddToLibraryResult>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [added, setAdded] = useState<string[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const t = COPY[kind];
  const done = new Set([...added, ...skipped].map(normalize));
  const open = names.filter((n) => !done.has(normalize(n)));
  if (!open.length && !added.length && !skipped.length) return null;

  const add = (list: string[]) =>
    start(async () => {
      const r = await onAdd(list);
      if (!r.ok) return void toast.error(r.error);
      setAdded((a) => [...a, ...list]);
      toast.success(
        list.length === 1 ? `«${list[0]}» añadido a ${t.library}` : `${list.length} ${t.many} añadidos a ${t.library}`,
      );
      router.refresh();
    });
  const skip = (list: string[]) => setSkipped((s) => [...s, ...list]);

  return (
    <div
      role="note"
      aria-label="No están en tu biblioteca"
      className="space-y-2 rounded-lg border border-warning/40 bg-warning/10 p-3"
    >
      {open.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto">
            <strong>
              {open.length} {t.many} no están en {t.library}.
            </strong>{" "}
            ¿Quieres añadirlos todos de golpe?
          </p>
          <Button type="button" size="sm" disabled={pending} onClick={() => add(open)}>
            Sí, añadir los {open.length}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => skip(open)}>
            No
          </Button>
        </div>
      ) : null}
      {open.length ? (
        <ul className="divide-y divide-warning/30 rounded-md border border-warning/30 bg-background/60">
          {open.map((n) => (
            <li key={n} className="flex flex-wrap items-center gap-2 px-2 py-1.5">
              <span className="mr-auto">
                <strong>{n}</strong> no está en {t.library}. ¿Quieres añadirlo?
              </span>
              <Button
                type="button"
                size="sm"
                disabled={pending}
                onClick={() => add([n])}
                aria-label={`Sí, añadir ${n}`}
              >
                Sí
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => skip([n])}
                aria-label={`No añadir ${n}`}
              >
                No
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {added.length ? (
        <p className="text-success">
          Añadidos: {added.join(" · ")}. {t.added}
        </p>
      ) : null}
      {skipped.length ? (
        <p className="text-muted-foreground">
          No añadidos: {skipped.join(" · ")}. {t.skipped}{" "}
          <button type="button" className="underline" onClick={() => setSkipped([])}>
            Deshacer
          </button>
        </p>
      ) : null}
    </div>
  );
}
