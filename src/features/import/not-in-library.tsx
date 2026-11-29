import { normalize } from "@/domain/training/import";

/** Nombres del Excel que no coinciden con la biblioteca (sin mirar mayúsculas ni tildes). */
export function notInLibrary(names: string[], library: string[]) {
  const known = new Set(library.map(normalize));
  const seen = new Set<string>();
  return names.filter((n) => {
    const k = normalize(n);
    if (known.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function NotInLibrary({ names, children }: { names: string[]; children: React.ReactNode }) {
  if (!names.length) return null;
  return (
    <div
      role="note"
      aria-label="No están en tu biblioteca"
      className="rounded-lg border border-warning/40 bg-warning/10 p-2"
    >
      <p>
        <strong>
          {names.length} {names.length === 1 ? "no está" : "no están"} en tu biblioteca:
        </strong>{" "}
        {children}
      </p>
      <p className="mt-1">{names.join(" · ")}</p>
    </div>
  );
}
