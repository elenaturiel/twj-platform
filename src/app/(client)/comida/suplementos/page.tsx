import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Pill } from "lucide-react";
import { requireClientWithAccess } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { getPublicSettings } from "@/lib/settings";
import { EmptyState } from "@/components/twj/empty-state";

export const metadata: Metadata = { title: "Suplementación honesta" };

export default async function SupplementsPage() {
  const ctx = await requireClientWithAccess();
  const supabase = await createClient();
  const [{ data: links }, { data: disclaimer }, { data: mine }] = await Promise.all([
    supabase.from("affiliate_links").select("id, label, description, code").eq("is_active", true).order("sort_order"),
    supabase.from("settings").select("value").eq("key", "nutrition.affiliate_disclaimer").maybeSingle(),
    supabase
      .from("client_supplements")
      .select("id, name, dose, timing, notes, affiliate_links(id, code, is_active)")
      .eq("client_id", ctx.client.id)
      .order("sort_order")
      .order("created_at"),
  ]);
  await getPublicSettings();
  return (
    <div className="space-y-4">
      <Link href="/comida" className="text-sm text-muted-foreground hover:underline">
        ← Comida
      </Link>
      <h1 className="text-3xl font-extrabold">Suplementación honesta</h1>
      <p className="text-sm text-muted-foreground">
        Primero la comida, el sueño y el entreno. Los suplementos son la guinda, no el pastel. Aquí solo lo que tiene
        evidencia.
      </p>
      {mine?.length ? (
        <section className="space-y-2" aria-label="Tu pauta">
          <h2 className="text-xl font-bold">Tu pauta</h2>
          <p className="text-sm text-muted-foreground">Lo que Jaime ha pautado para ti.</p>
          <ul className="space-y-2">
            {mine.map((s) => (
              <li key={s.id} className="flex gap-3 rounded-2xl border border-accent/40 bg-accent/5 p-4">
                <Pill className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
                <div className="space-y-1">
                  <p className="font-semibold">
                    {s.name}
                    {s.dose ? <span className="font-normal"> · {s.dose}</span> : null}
                  </p>
                  {s.timing ? <p className="text-sm">{s.timing}</p> : null}
                  {s.notes ? <p className="text-sm text-muted-foreground">{s.notes}</p> : null}
                  {s.affiliate_links?.is_active ? (
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <a
                        href={`/api/r/${s.affiliate_links.id}`}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        className="inline-flex items-center gap-1 font-medium text-accent underline"
                      >
                        Comprar en HSN <ExternalLink className="size-3.5" aria-hidden />
                      </a>
                      {s.affiliate_links.code ? (
                        <span>
                          Código:{" "}
                          <code className="rounded bg-muted px-1.5 py-0.5 font-semibold">{s.affiliate_links.code}</code>
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          {links?.length ? <h2 className="pt-2 text-xl font-bold">Recomendaciones de Jaime</h2> : null}
        </section>
      ) : null}
      {links?.length ? (
        <ul className="space-y-3">
          {links.map((l) => (
            <li key={l.id} className="space-y-2 rounded-2xl border p-4">
              <p className="font-semibold">{l.label}</p>
              {l.description ? <p className="text-sm">{l.description}</p> : null}
              {l.code ? (
                <p className="text-sm">
                  Código: <code className="rounded bg-muted px-1.5 py-0.5 font-semibold">{l.code}</code>
                </p>
              ) : null}
              <a
                href={`/api/r/${l.id}`}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="inline-flex items-center gap-1 text-sm font-medium text-accent underline"
              >
                Ver en HSN <ExternalLink className="size-3.5" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Jaime aún no ha añadido recomendaciones." />
      )}
      <p className="rounded-lg bg-muted p-3 text-xs">{String(disclaimer?.value ?? "Enlaces de afiliado.")}</p>
    </div>
  );
}
