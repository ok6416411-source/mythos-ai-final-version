// Wie stark muss das Modell für eine Anfrage sein? Ohne Abhängigkeiten, damit Tests es direkt laden können.
export type Tier = "strong" | "mid" | "fast";

/** Wie stark muss das Modell sein? Aus dem gewünschten Modellnamen abgeleitet. */
export function tierOf(model: unknown): Tier {
  const m = String(model || "").toLowerCase();
  if (/lite|nano|luna|[-_]mini|terra/.test(m)) return "fast";
  if (/pro|ultra|sol|opus|gpt-5\.5|gpt-5\.4|gpt-6/.test(m)) return "strong";
  return "mid";
}

/** Schwere Aufgabe (Code, Dateien, gründliche Stufen)? „fast“ schaltet den Vorrang für starke Modelle ausdrücklich ab. */
export function wantsStrong(body: Record<string, any>): boolean {
  if (body.stream !== true || body.mythos_tier === "fast" || body.mythos_variant === true) return false;
  return body.mythos_tier === "strong" || tierOf(body.model) === "strong";
}
