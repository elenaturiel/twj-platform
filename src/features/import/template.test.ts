import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

vi.mock("server-only", () => ({}));

import { buildImportTemplate, DIET_EXAMPLE_ROWS, DIET_SHEET, TRAINING_SHEET } from "./template.server";
import { readImportWorkbook } from "@/lib/excel-import";
import { parseWorkoutRows, suggestMapping, TEMPLATE_HEADERS, TEMPLATE_ROWS } from "@/domain/training/import";
import { DIET_HEADERS, parseDietRows } from "@/domain/nutrition/import";

describe("plantilla de Excel", () => {
  it("tiene las pestañas y cabeceras exactas que lee la plataforma", async () => {
    const buf = await buildImportTemplate({ exercises: ["Sentadilla trasera"], foods: ["Huevo"] });
    const wb = XLSX.read(buf);
    expect(wb.SheetNames).toEqual([
      "Instrucciones",
      TRAINING_SHEET,
      DIET_SHEET,
      "Ejemplo entreno",
      "Ejemplo dieta",
      "Listas",
    ]);
    const read = readImportWorkbook(buf);
    expect(read.training?.headers).toEqual(TEMPLATE_HEADERS);
    expect(read.diet?.headers).toEqual([...DIET_HEADERS]);
    // Vacía: no hay filas que importar
    expect(parseDietRows(read.diet!.rows, read.diet!.headers).rowCount).toBe(0);
  });

  it("rellenada como en los ejemplos, se lee a la primera y sin errores", async () => {
    const buf = await buildImportTemplate({ exercises: [], foods: [] });
    const wb = XLSX.read(buf);
    XLSX.utils.sheet_add_json(wb.Sheets[TRAINING_SHEET]!, TEMPLATE_ROWS, {
      header: TEMPLATE_HEADERS,
      skipHeader: true,
      origin: "A2",
    });
    XLSX.utils.sheet_add_json(wb.Sheets[DIET_SHEET]!, DIET_EXAMPLE_ROWS, {
      header: [...DIET_HEADERS],
      skipHeader: true,
      origin: "A2",
    });
    const filled = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

    const read = readImportWorkbook(filled);
    const training = parseWorkoutRows(read.training!.rows, suggestMapping(read.training!.headers));
    expect(training.errors).toEqual([]);
    expect(training.blocks).toHaveLength(1);
    expect(training.blocks[0]!.weeks[0]!.sessions.map((s) => s.title)).toEqual(["Pierna", "Carrera suave", "WOD"]);

    const diet = parseDietRows(read.diet!.rows, read.diet!.headers);
    expect(diet.errors).toEqual([]);
    expect(diet.weeks[0]!.days[0]!.meals.map((m) => m.slot)).toEqual(["breakfast", "lunch", "snack", "dinner"]);
  });

  it("rellenada a mano (bloque, día y comida solo en la primera fila) se lee igual", async () => {
    const blankAfterFirst = (rows: Record<string, string>[], keys: string[]) =>
      rows.map((r, i) => {
        const prev = rows[i - 1];
        const out = { ...r };
        for (const k of keys) if (prev && prev[k] === r[k]) out[k] = "";
        return out;
      });
    const buf = await buildImportTemplate({ exercises: [], foods: [] });
    const wb = XLSX.read(buf);
    XLSX.utils.sheet_add_json(
      wb.Sheets[TRAINING_SHEET]!,
      blankAfterFirst(TEMPLATE_ROWS, ["Bloque", "Semana", "Día", "Sesión", "Modalidad", "Formato"]),
      { header: TEMPLATE_HEADERS, skipHeader: true, origin: "A2" },
    );
    XLSX.utils.sheet_add_json(
      wb.Sheets[DIET_SHEET]!,
      blankAfterFirst(DIET_EXAMPLE_ROWS, ["Semana", "Día", "Comida", "Plato"]),
      { header: [...DIET_HEADERS], skipHeader: true, origin: "A2" },
    );
    const read = readImportWorkbook(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer);

    const reference = parseWorkoutRows(
      TEMPLATE_ROWS.map((r) => ({ ...r })),
      suggestMapping(TEMPLATE_HEADERS),
    );
    const training = parseWorkoutRows(read.training!.rows, suggestMapping(read.training!.headers));
    expect(training.errors).toEqual([]);
    expect(training.blocks).toEqual(reference.blocks);

    const dietRef = parseDietRows(DIET_EXAMPLE_ROWS, [...DIET_HEADERS]);
    const diet = parseDietRows(read.diet!.rows, read.diet!.headers);
    expect(diet.errors).toEqual([]);
    expect(diet.weeks).toEqual(dietRef.weeks);
  });

  it("encuentra las cabeceras aunque haya un título encima y la pestaña se llame distinto", () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ["Rutina de Marta · noviembre"],
      [],
      TEMPLATE_HEADERS,
      ...TEMPLATE_ROWS.map((r) => TEMPLATE_HEADERS.map((h) => r[h] ?? "")),
    ]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(TEMPLATE_ROWS), "Ejemplo entreno");
    XLSX.utils.book_append_sheet(wb, ws, "Entreno - Tabla 1");
    const read = readImportWorkbook(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
    expect(read.training?.name).toBe("Entreno - Tabla 1");
    expect(read.training?.headers).toEqual(TEMPLATE_HEADERS);
    const training = parseWorkoutRows(read.training!.rows, suggestMapping(read.training!.headers));
    expect(training.errors).toEqual([]);
    expect(training.blocks).toHaveLength(1);
  });

  it("un Excel antiguo de una sola pestaña se lee como entreno", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(TEMPLATE_ROWS, { header: TEMPLATE_HEADERS }), "Hoja1");
    const read = readImportWorkbook(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
    expect(read.training?.name).toBe("Hoja1");
    expect(read.diet).toBeNull();
  });
});
