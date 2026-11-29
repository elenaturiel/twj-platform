"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireScope } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { normalize } from "@/domain/training/import";
import { MODALITIES } from "@/domain/training/prescription";

export type AddToLibraryResult = { ok: true; added: string[] } | { ok: false; error: string };

const namesSchema = z.array(z.string().trim().min(1).max(120)).min(1).max(500);

/** Quita repetidos (sin mirar mayúsculas ni tildes) y los que ya están en la biblioteca. */
function fresh<T extends { name: string }>(items: T[], existing: string[]) {
  const seen = new Set(existing.map(normalize));
  return items.filter((it) => {
    const k = normalize(it.name);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Añade a la biblioteca los alimentos del Excel que no estaban. Entran SIN datos
 * nutricionales ni verificar (no se inventan): Jaime los completa en Biblioteca → Alimentos.
 */
export async function addFoodsToLibrary(names: string[]): Promise<AddToLibraryResult> {
  await requireScope("clients");
  const parsed = namesSchema.safeParse(names);
  if (!parsed.success) return { ok: false, error: "No hay alimentos que añadir." };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("foods").select("name").eq("is_active", true);
  const toAdd = fresh(
    parsed.data.map((name) => ({ name })),
    (existing ?? []).map((f) => f.name),
  );
  if (toAdd.length) {
    const { error } = await supabase
      .from("foods")
      .insert(toAdd.map(({ name }) => ({ name, source: "manual" as const, verified: false })));
    if (error) return { ok: false, error: "No se han podido añadir los alimentos." };
  }
  revalidatePath("/panel/biblioteca/alimentos");
  revalidatePath("/panel/importar");
  return { ok: true, added: toAdd.map((f) => f.name) };
}

const exercisesSchema = z
  .array(z.object({ name: z.string().trim().min(1).max(120), modality: z.enum(MODALITIES) }))
  .min(1)
  .max(500);

/** Añade a la biblioteca los ejercicios del Excel que no estaban (sin vídeo ni ficha, para completar). */
export async function addExercisesToLibrary(
  items: { name: string; modality: (typeof MODALITIES)[number] }[],
): Promise<AddToLibraryResult> {
  const viewer = await requireScope("clients");
  const parsed = exercisesSchema.safeParse(items);
  if (!parsed.success) return { ok: false, error: "No hay ejercicios que añadir." };
  const supabase = await createClient();
  const { data: existing } = await supabase.from("exercises").select("name");
  const toAdd = fresh(
    parsed.data,
    (existing ?? []).map((e) => e.name),
  );
  if (toAdd.length) {
    const { error } = await supabase
      .from("exercises")
      .insert(toAdd.map((e) => ({ name: e.name, modality: e.modality, created_by: viewer.id })));
    if (error) return { ok: false, error: "No se han podido añadir los ejercicios." };
  }
  revalidatePath("/panel/biblioteca");
  revalidatePath("/panel/importar");
  return { ok: true, added: toAdd.map((e) => e.name) };
}
