"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteActivity } from "../actions";

export function DeleteActivityButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      disabled={pending}
      aria-label="Borrar actividad"
      onClick={() => {
        if (!confirm("¿Borrar esta actividad? La sesión del plan, si la marcaste, sigue como hecha.")) return;
        start(async () => {
          const r = await deleteActivity(id);
          if (!r.ok) return void toast.error("No se ha podido borrar.");
          toast.success("Actividad borrada");
          router.refresh();
        });
      }}
    >
      <Trash2 className="size-4" aria-hidden />
    </Button>
  );
}
