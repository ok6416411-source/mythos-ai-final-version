// Erst-Wort-Garantie für die hohen Stufen (Amber High/Ultra, Atlas, Giga Code …).
// Diese Modelle denken vor dem ersten sichtbaren Wort oft minutenlang still nach. Bisher hat der Server
// unbegrenzt darauf gewartet – die Antwort kam nie an, weil vorher Verbindung oder Laufzeit endeten.
// Jetzt starten nach einer Frist zusätzlich schnellere Varianten DESSELBEN Auftrags (gleicher Verlauf,
// gleiche Anweisungen, gleiches Wissen) – wer zuerst echten Text liefert, antwortet; der Rest wird abgebrochen.

/** Ab hier gilt die Anfrage als „denkt lange“ und bekommt die Ersatz-Varianten. */
export const SLOW_EFFORTS = new Set(["medium", "high", "xhigh"]);
/** Nach so vielen Millisekunden ohne erstes Wort startet die Variante mit weniger Nachdenken. */
export const FIRST_WORD_MS = 8_000;
/** Kommt dann immer noch nichts, startet die schnelle Variante ohne Nachdenk-Phase. */
export const FAST_WORD_MS = 15_000;
/** Auch ohne lange Nachdenk-Stufe: hängt ein Modell so lange ohne erstes Wort, startet das schnelle Modell dazu. */
export const PLAIN_FAST_MS = 10_000;
/** Schnelles, starkes Ersatzmodell (gleiche Aufgabe, keine Nachdenk-Phase). */
export const FAST_MODEL = "google/gemini-3.5-flash";

export type Variant = { delayMs: number; body: Record<string, unknown>; label: string };

/** Denkt diese Anfrage lange nach (hohe Stufe oder „stark“-Hinweis)? Dann gibt es zusätzlich die „weniger nachdenken“-Variante. */
export function thinksLong(body: Record<string, unknown>, strongHint = false): boolean {
  if (body?.stream !== true) return false;
  if (Array.isArray(body.modalities) && (body.modalities as unknown[]).includes("image")) return false;
  const effort = String(body.reasoning_effort ?? "").toLowerCase();
  return SLOW_EFFORTS.has(effort) || strongHint;
}

/** Gleicher Auftrag, weniger Nachdenken: erst dasselbe Modell mit „low“, dann ein schnelles Modell ohne Nachdenken. */
export function firstWordVariants(body: Record<string, unknown>, strongHint = false): Variant[] {
  // Jede gestreamte Antwort bekommt die Garantie – nicht nur die hohen Stufen. Bilder ausgenommen.
  if (body?.stream !== true) return [];
  if (Array.isArray(body.modalities) && (body.modalities as unknown[]).includes("image")) return [];
  const slow = thinksLong(body, strongHint);
  const out: Variant[] = [];
  const effort = String(body.reasoning_effort ?? "").toLowerCase();
  if (slow && effort && effort !== "low" && effort !== "none" && effort !== "minimal") {
    out.push({ delayMs: FIRST_WORD_MS, body: { ...body, reasoning_effort: "low" }, label: "weniger nachdenken" });
  }
  if (body.model === FAST_MODEL && !effort) return out;
  const fast: Record<string, unknown> = { ...body, model: FAST_MODEL };
  delete fast.reasoning_effort;
  delete fast.reasoning;
  // OpenAI-Feldname → allgemeiner Feldname, sonst ignoriert das schnelle Modell die Längenvorgabe.
  if (fast.max_completion_tokens != null && fast.max_tokens == null) fast.max_tokens = fast.max_completion_tokens;
  delete fast.max_completion_tokens;
  out.push({ delayMs: slow ? FAST_WORD_MS : PLAIN_FAST_MS, body: fast, label: "schnelles Modell" });
  return out;
}

/** Wartet ms Millisekunden; endet sofort (mit false), wenn das Signal abbricht. */
export function waitUnlessAborted(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(false);
    const t = setTimeout(() => { signal.removeEventListener("abort", stop); resolve(true); }, ms);
    const stop = () => { clearTimeout(t); resolve(false); };
    signal.addEventListener("abort", stop, { once: true });
  });
}
