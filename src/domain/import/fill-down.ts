/**
 * Al rellenar una hoja a mano se suele escribir el bloque, el día o la comida solo en la
 * primera fila del grupo (o se combinan celdas, y Excel deja vacías las demás). Esto
 * rellena hacia abajo esas columnas para que cada fila lleve su valor.
 *
 * - `always`: si está vacía, hereda de la fila anterior (bloque, semana…).
 * - `group` + `followers`: si `group` está vacía (o repite el valor de la fila anterior,
 *   con los mismos `always`), la fila continúa ese grupo y hereda también los `followers`
 *   vacíos (p. ej. sesión → día, modalidad, formato).
 */
export type FillDownRule = { always: string[]; group?: string; followers?: string[] };

const blank = (v: unknown) => v === null || v === undefined || String(v).trim() === "";
const same = (a: unknown, b: unknown) =>
  String(a ?? "")
    .trim()
    .toLowerCase() ===
  String(b ?? "")
    .trim()
    .toLowerCase();

export function fillDown(rows: Record<string, unknown>[], rule: FillDownRule): Record<string, unknown>[] {
  let prev: Record<string, unknown> | null = null;
  return rows.map((row) => {
    if (Object.values(row).every(blank)) return row;
    if (!prev) {
      prev = row;
      return row;
    }
    const out = { ...row };
    for (const h of rule.always) if (blank(out[h]) && !blank(prev[h])) out[h] = prev[h];
    const g = rule.group;
    const p = prev;
    if (g && (blank(row[g]) || (same(row[g], p[g]) && rule.always.every((h) => same(out[h], p[h]))))) {
      if (blank(out[g]) && !blank(p[g])) out[g] = p[g];
      for (const h of rule.followers ?? []) if (blank(out[h]) && !blank(prev[h])) out[h] = prev[h];
    }
    prev = out;
    return out;
  });
}
