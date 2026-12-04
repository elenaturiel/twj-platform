"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteClientSupplement, saveClientSupplement } from "../supplement-actions";

export type ClientSupplement = {
  id: string;
  name: string;
  dose: string | null;
  timing: string | null;
  notes: string | null;
  affiliate_link_id: string | null;
};

const selectCls = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

/** Panel: la pauta de suplementos de un cliente (qué, cuánto, cuándo y enlace de HSN). */
export function ClientSupplements({
  clientId,
  items,
  links,
}: {
  clientId: string;
  items: ClientSupplement[];
  links: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<string | "new" | null>(items.length ? null : "new");
  const linkLabel = (id: string | null) => links.find((l) => l.id === id)?.label;

  const remove = (s: ClientSupplement) =>
    start(async () => {
      if (!confirm(`¿Quitar «${s.name}» de su pauta?`)) return;
      const r = await deleteClientSupplement(s.id, clientId);
      if (!r.ok) return void toast.error(r.error);
      toast.success("Quitado de la pauta");
      router.refresh();
    });

  return (
    <div className="space-y-3 text-sm">
      {items.length ? (
        <ul className="divide-y rounded-lg border" aria-label="Pauta de suplementos">
          {items.map((s) =>
            editing === s.id ? (
              <li key={s.id} className="p-3">
                <SupplementForm clientId={clientId} item={s} links={links} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li key={s.id} className="flex items-start gap-2 p-3">
                <div className="flex-1 space-y-0.5">
                  <p className="font-semibold">
                    {s.name}
                    {s.dose ? <span className="font-normal"> · {s.dose}</span> : null}
                  </p>
                  {s.timing ? <p>{s.timing}</p> : null}
                  {s.notes ? <p className="text-muted-foreground">{s.notes}</p> : null}
                  {linkLabel(s.affiliate_link_id) ? (
                    <p className="text-xs text-muted-foreground">Enlace: {linkLabel(s.affiliate_link_id)}</p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Editar ${s.name}`}
                  onClick={() => setEditing(s.id)}
                >
                  <Pencil className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  aria-label={`Quitar ${s.name}`}
                  onClick={() => remove(s)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </li>
            ),
          )}
        </ul>
      ) : (
        <p className="text-muted-foreground">No tiene suplementos pautados.</p>
      )}
      {editing === "new" ? (
        <div className="rounded-lg border p-3">
          <SupplementForm clientId={clientId} item={null} links={links} onDone={() => setEditing(null)} />
        </div>
      ) : (
        <Button type="button" size="sm" variant="outline" onClick={() => setEditing("new")}>
          <Plus className="size-4" aria-hidden /> Añadir suplemento
        </Button>
      )}
    </div>
  );
}

function SupplementForm({
  clientId,
  item,
  links,
  onDone,
}: {
  clientId: string;
  item: ClientSupplement | null;
  links: { id: string; label: string }[];
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [f, setF] = useState({
    name: item?.name ?? "",
    dose: item?.dose ?? "",
    timing: item?.timing ?? "",
    notes: item?.notes ?? "",
    link: item?.affiliate_link_id ?? "",
  });
  const k = item?.id ?? "new";
  const set = (key: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [key]: e.target.value });

  function save() {
    start(async () => {
      const r = await saveClientSupplement({
        id: item?.id,
        clientId,
        name: f.name,
        dose: f.dose,
        timing: f.timing,
        notes: f.notes,
        affiliateLinkId: f.link || null,
      });
      if (!r.ok) return void toast.error(r.error);
      toast.success(item ? "Pauta actualizada. Le hemos avisado." : "Suplemento añadido. Le hemos avisado.");
      onDone();
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`sup-name-${k}`}>Suplemento</Label>
          <Input
            id={`sup-name-${k}`}
            value={f.name}
            onChange={set("name")}
            maxLength={80}
            placeholder="Nombre del suplemento"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`sup-dose-${k}`}>Cantidad</Label>
          <Input
            id={`sup-dose-${k}`}
            value={f.dose}
            onChange={set("dose")}
            maxLength={80}
            placeholder="g, cápsulas, cacitos…"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`sup-timing-${k}`}>Cuándo</Label>
          <Input
            id={`sup-timing-${k}`}
            value={f.timing}
            onChange={set("timing")}
            maxLength={160}
            placeholder="Qué días y a qué hora"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`sup-link-${k}`}>Enlace de compra (opcional)</Label>
          <select id={`sup-link-${k}`} className={selectCls} value={f.link} onChange={set("link")}>
            <option value="">Sin enlace</option>
            {links.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`sup-notes-${k}`}>Notas para el cliente (opcional)</Label>
        <Input
          id={`sup-notes-${k}`}
          value={f.notes}
          onChange={set("notes")}
          maxLength={500}
          placeholder="Cómo tomarlo, con qué…"
        />
      </div>
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={save} disabled={pending}>
          {pending ? "Guardando…" : item ? "Guardar cambios" : "Añadir a su pauta"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
