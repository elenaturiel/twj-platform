import { ActivityFileError, parseFit } from "./parse-fit";
import { parseGpx, parseTcx } from "./parse-xml";
import type { ParsedActivity } from "./types";

export { ActivityFileError };

/** Lee el archivo según su extensión (.fit, .gpx, .tcx). Los .zip de Garmin hay que descomprimirlos antes. */
export function parseActivityFile(name: string, data: ArrayBuffer | Uint8Array): ParsedActivity {
  const ext = name.toLowerCase().split(".").pop();
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (ext === "fit") return parseFit(bytes);
  if (ext === "gpx" || ext === "tcx") {
    const xml = new TextDecoder("utf-8").decode(bytes);
    return ext === "gpx" ? parseGpx(xml) : parseTcx(xml);
  }
  if (ext === "zip")
    throw new ActivityFileError("Es un .zip: ábrelo en el móvil o el ordenador y sube el archivo .fit que hay dentro.");
  throw new ActivityFileError("Sube un archivo .fit, .gpx o .tcx.");
}
