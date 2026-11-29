import * as XLSX from "xlsx";

export type SheetData = { name: string; headers: string[]; rows: Record<string, unknown>[] };

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

const TRAINING_NAMES = ["entreno", "entrenamiento", "rutinas", "rutina", "training"];
const DIET_NAMES = ["dieta", "menu", "menus", "nutricion", "comidas"];

/**
 * Las cabeceras suelen ir en la fila 1, pero si alguien añade un título encima se buscan
 * en las 10 primeras filas (la primera que tenga la columna clave: «Ejercicio» o «Alimento»).
 */
function readSheet(ws: XLSX.WorkSheet, name: string, key: string): SheetData {
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "", raw: false, blankrows: true });
  const found = grid.slice(0, 10).findIndex((r) => r.some((c) => norm(String(c ?? "")).startsWith(key)));
  const at = Math.max(found, 0);
  const headers = (grid[at] ?? []).map((h) => String(h ?? "").trim());
  const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
  range.s.r += at;
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: "",
    raw: false,
    range,
    blankrows: true,
  });
  return { name, headers: headers.filter(Boolean), rows };
}

/**
 * Lee el Excel de Jaime y localiza cada pestaña por su nombre (da igual el orden).
 * Un Excel antiguo de una sola pestaña sin nombre reconocible se toma como Entreno.
 */
export function readImportWorkbook(data: ArrayBuffer | Uint8Array): {
  training: SheetData | null;
  diet: SheetData | null;
} {
  const wb = XLSX.read(data, { cellDates: false });
  // Nombre exacto primero; si no, que lo contenga («Entreno - Tabla 1» al exportar desde
  // Numbers), sin confundirlo con las pestañas de ejemplo de la plantilla
  const find = (names: string[]) =>
    wb.SheetNames.find((n) => names.includes(norm(n))) ??
    wb.SheetNames.find((n) => {
      const words = norm(n).split(/[^a-z0-9]+/);
      return !words.includes("ejemplo") && names.some((k) => words.includes(k));
    });
  const t = find(TRAINING_NAMES);
  const d = find(DIET_NAMES);
  const fallback = !t && !d && wb.SheetNames.length ? wb.SheetNames[0] : undefined;
  const trainingName = t ?? fallback;
  return {
    training: trainingName ? readSheet(wb.Sheets[trainingName]!, trainingName, "ejercicio") : null,
    diet: d ? readSheet(wb.Sheets[d]!, d, "alimento") : null,
  };
}
