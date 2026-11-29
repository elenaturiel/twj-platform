import { describe, expect, it } from "vitest";
import { fillDown } from "./fill-down";

describe("fillDown", () => {
  it("rellena las columnas de grupo como lo leería una persona", () => {
    const rows = [
      { B: "Bloque 1", S: "1", D: "Lunes", Ses: "Pierna", M: "gym", E: "Sentadilla" },
      { B: "", S: "", D: "", Ses: "", M: "", E: "Prensa" },
      {},
      { B: "", S: "", D: "Miércoles", Ses: "Torso", M: "", E: "Press banca" },
      { B: "", S: "2", D: "", Ses: "", M: "", E: "Remo" },
    ];
    const out = fillDown(rows, { always: ["B", "S"], group: "Ses", followers: ["D", "M"] });
    expect(out[1]).toEqual({ B: "Bloque 1", S: "1", D: "Lunes", Ses: "Pierna", M: "gym", E: "Prensa" });
    expect(out[2]).toEqual({});
    // Sesión nueva: no hereda la modalidad de la anterior
    expect(out[3]).toEqual({ B: "Bloque 1", S: "1", D: "Miércoles", Ses: "Torso", M: "", E: "Press banca" });
    expect(out[4]).toEqual({ B: "Bloque 1", S: "2", D: "Miércoles", Ses: "Torso", M: "", E: "Remo" });
  });

  it("si repite el grupo, hereda lo que deja en blanco; si cambia, no", () => {
    const rows = [
      { D: "Lunes", C: "Desayuno", P: "Tostadas", A: "Pan" },
      { D: "Lunes", C: "Desayuno", P: "", A: "Huevo" },
      { D: "Lunes", C: "Comida", P: "", A: "Arroz" },
      { D: "Martes", C: "Comida", P: "", A: "Pasta" },
    ];
    const out = fillDown(rows, { always: ["D"], group: "C", followers: ["P"] });
    expect(out.map((r) => r.P)).toEqual(["Tostadas", "Tostadas", "", ""]);
  });

  it("no toca lo que ya está escrito", () => {
    const rows = [
      { A: "x", B: "1" },
      { A: "y", B: "2" },
    ];
    expect(fillDown(rows, { always: ["A", "B"] })).toEqual(rows);
  });
});
