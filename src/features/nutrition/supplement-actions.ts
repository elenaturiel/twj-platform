"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireScope } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type SupplementResult = { ok: true } | { ok: false; error: string };

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);
const schema = z.object({
  id: z.uuid().optional(),
  clientId: z.uuid(),
  name: z.string().trim().min(1, { error: "Ponle nombre al suplemento." }).max(80),
  dose: opt(80),
  timing: opt(160),
  notes: opt(500),
  affiliateLinkId: z.uuid().nullable(),
});

function refresh(clientId: string) {
  revalidatePath(`/panel/clientes/${clientId}/nutricion`);
  revalidatePath("/comida", "layout");
}

/** Jaime añade o cambia un suplemento de la pauta de un cliente (y le avisa). */
export async function saveClientSupplement(input: z.input<typeof schema>): Promise<SupplementResult> {
  const viewer = await requireScope("clients");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const { id, clientId, name, dose, timing, notes, affiliateLinkId } = parsed.data;
  const supabase = await createClient();
  const row = { name, dose, timing, notes, affiliate_link_id: affiliateLinkId };
  const { error } = id
    ? await supabase.from("client_supplements").update(row).eq("id", id).eq("client_id", clientId)
    : await supabase.from("client_supplements").insert({ ...row, client_id: clientId, created_by: viewer.id });
  if (error) return { ok: false, error: "No se ha podido guardar." };

  const { data: client } = await supabase.from("clients").select("profile_id").eq("id", clientId).single();
  if (client)
    await createAdminClient().rpc("notify", {
      p_profile_id: client.profile_id,
      p_type: "supplements_updated",
      p_title: id ? "Jaime ha cambiado tu pauta de suplementos" : "Jaime te ha añadido un suplemento",
      p_body: [name, dose, timing].filter(Boolean).join(" · "),
      p_link: "/comida/suplementos",
      p_client_id: clientId,
    });
  refresh(clientId);
  return { ok: true };
}

export async function deleteClientSupplement(id: string, clientId: string): Promise<SupplementResult> {
  await requireScope("clients");
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(clientId).success)
    return { ok: false, error: "No válido." };
  const supabase = await createClient();
  const { error } = await supabase.from("client_supplements").delete().eq("id", id).eq("client_id", clientId);
  if (error) return { ok: false, error: "No se ha podido quitar." };
  refresh(clientId);
  return { ok: true };
}
