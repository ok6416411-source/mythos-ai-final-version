export const OFFLOAD_BASE = "https://hwxrfawfnyigtsheemol.supabase.co/functions/v1/offload-cloud/v1";

// Preserve identity, tools, messages and usage; only map the provider model.
export function offloadBody(body: Record<string, unknown>) {
  const out: Record<string, unknown> = { ...body, model: "auto" };
  for (const name of Object.keys(out)) {
    if (name.startsWith("mythos_")) delete out[name];
  }
  return out;
}

// ---------- Welcher Anbieter für welche Anfrage? ----------
// Offload Cloud kennt jeden Anbieter einzeln (Modellname „groq“, „gemini“ …). „auto“ nimmt sie in fester Reihenfolge
// und wechselt nur bei Fehlern – so antwortete praktisch immer Groq, auch bei Anfragen, die dort gar nicht hineinpassen.
// Mythos stellt die Reihenfolge deshalb selbst auf: nach Größe, Schwere und danach, wer gerade ausgelastet ist.
// Antwortet einer nicht rechtzeitig, startet in derselben Anfrage der nächste dazu.

/** Größte Anfrage in Tokens (Eingabe + Platz für die Antwort), die der Gratis-Zugang des Anbieters sicher schafft. */
export const OFFLOAD_LIMITS: Record<string, number> = { groq: 6_500, cerebras: 30_000, openrouter: 60_000, nvidia: 60_000, mistral: 110_000, gemini: 900_000 };
/** Kleine, schnelle Anfragen: wer am schnellsten schreibt. */
const QUICK = ["groq", "cerebras", "gemini", "mistral", "openrouter", "nvidia"];
/** Bauen, Code, lange Texte: wer viel lesen und lange schreiben kann. */
const DEEP = ["gemini", "cerebras", "openrouter", "mistral", "nvidia", "groq"];

/** Grobe Schätzung ohne Tokenizer: gut drei Zeichen je Token (Deutsch und Code), dazu die Werkzeug-Listen. */
export function requestTokens(body: Record<string, unknown>): number {
  const msgs = Array.isArray(body.messages) ? body.messages as Array<Record<string, unknown>> : [];
  let chars = 0;
  for (const m of msgs) {
    if (typeof m?.content === "string") chars += m.content.length;
    else if (Array.isArray(m?.content)) for (const c of m.content as Array<Record<string, unknown>>) chars += typeof c?.text === "string" ? c.text.length : 0;
    if (m?.tool_calls) chars += JSON.stringify(m.tool_calls).length;
  }
  if (body.tools) chars += JSON.stringify(body.tools).length;
  return Math.ceil(chars / 3.2);
}

const isMedia = (c: Record<string, unknown>) => !!c && c.type !== "text";
/** Bilder aus dem Verlauf: nur die der neuesten Nachricht mit Bild mitschicken, und nur, wenn sie zu den letzten beiden gehört. */
export function recentMedia<T extends Record<string, any>>(body: T): T {
  const msgs = Array.isArray(body.messages) ? body.messages as Array<Record<string, any>> : [];
  const users = msgs.map((m, i) => (m?.role === "user" ? i : -1)).filter((i) => i >= 0);
  const keep = users.slice(-2).filter((i) => Array.isArray(msgs[i].content) && msgs[i].content.some(isMedia)).pop() ?? -1;
  if (!msgs.some((m, i) => i !== keep && Array.isArray(m?.content) && m.content.some(isMedia))) return body;
  return { ...body, messages: msgs.map((m, i) => i === keep || !Array.isArray(m?.content) ? m : { ...m, content: m.content.map((c: Record<string, unknown>) => isMedia(c) ? { type: "text", text: "[Bild aus einer früheren Nachricht]" } : c) }) };
}
/** Ohne Bilder: Kann gerade kein Anbieter sehen, antwortet Mythos trotzdem und sagt ehrlich, was fehlt. null = es waren keine da. */
export function withoutMedia<T extends Record<string, any>>(body: T): T | null {
  const msgs = Array.isArray(body.messages) ? body.messages as Array<Record<string, any>> : [];
  if (!msgs.some((m) => Array.isArray(m?.content) && m.content.some(isMedia))) return null;
  const note = "[Hier hängt ein Bild. Du kannst es gerade nicht ansehen, weil kein Bild-Modell frei ist. Sag das in einem kurzen Satz, erfinde nichts über den Inhalt, und hilf mit allem, was im Text steht.]";
  return { ...body, messages: msgs.map((m) => Array.isArray(m?.content) ? { ...m, content: m.content.map((c: Record<string, any>) => isMedia(c) ? note : String(c.text ?? "")).join("\n") } : m) };
}

export type OffloadTry = { model: string; maxTokens?: number };

/** Reihenfolge der Anbieter für diese Anfrage. `have` = Anbieter mit Schlüssel (leer = unbekannt, dann nur „auto“). */
export function offloadPlan(body: Record<string, unknown>, have: string[] = [], opts: { strong?: boolean; busy?: (id: string) => boolean } = {}): OffloadTry[] {
  const msgs = Array.isArray(body.messages) ? body.messages as Array<Record<string, unknown>> : [];
  const media = msgs.some((m) => Array.isArray(m?.content) && (m.content as Array<Record<string, unknown>>).some((c) => c && c.type !== "text"));
  const known = have.filter((id) => id in OFFLOAD_LIMITS);
  // Bilder und Videos versteht von den Gratis-Anbietern nur Gemini sicher.
  if (media) return known.includes("gemini") ? [{ model: "gemini" }, { model: "auto" }] : [{ model: "auto" }];
  if (!known.length) return [{ model: "auto" }];
  const input = requestTokens(body);
  const want = Number(body.max_tokens ?? body.max_completion_tokens) || 0;
  const out: OffloadTry[] = [];
  for (const id of opts.strong || input > 9_000 ? DEEP : QUICK) {
    if (!known.includes(id) || opts.busy?.(id)) continue;
    const room = OFFLOAD_LIMITS[id] - input;
    // Schwere Aufgaben brauchen Platz für ganze Dateien, sonst bricht die Antwort mittendrin ab.
    const need = opts.strong ? Math.min(want || 8_000, 8_000) : Math.min(want || 1_500, 1_500);
    if (room < need) continue;
    out.push(want && want > room ? { model: id, maxTokens: room } : { model: id });
  }
  // Alle ausgelastet oder zu klein: Offload selbst wählen lassen.
  return out.length ? out.slice(0, 5) : [{ model: "auto" }];
}

/** Ausgelastete Anbieter (429, zu groß, Fehler) eine Weile überspringen, statt bei jeder Anfrage neu anzuklopfen. */
const pause = new Map<string, number>();
const again = new Map<string, { ms: number; at: number }>();
export const offloadBusy = (id: string, now = Date.now()) => (pause.get(id) ?? 0) > now;
/** Kontingent leer: Tagesmenge eine Stunde, sonst zehn Minuten Pause. 0 = nur kurz ausgelastet. */
export function quotaPause(status: number, why: string): number {
  if (status !== 429) return 0;
  return /per.?day|daily/i.test(why) ? 60 * 60_000 : /exceeded your current quota/i.test(why) ? 10 * 60_000 : 0;
}
/** Pause übernehmen, die eine andere Server-Instanz gemerkt hat. */
export function offloadPause(id: string, until: number) { if (id in OFFLOAD_LIMITS && until > (pause.get(id) ?? 0)) pause.set(id, until); }
/** Gibt zurück, bis wann der Anbieter ausgelassen wird, wenn sein Kontingent leer ist (sonst 0). */
export function offloadFailed(id: string, status: number, now = Date.now(), why = ""): number {
  if (id === "auto") return 0;
  const quota = quotaPause(status, why);
  if (quota) { pause.set(id, now + quota); return now + quota; }
  // Wiederholt „zu viele Anfragen“ heißt meist: Tagesmenge leer. Dann nicht jede Minute neu anklopfen.
  const last = again.get(id), long = status === 429 ? (last && now - last.at < last.ms + 10 * 60_000 ? Math.min(20 * 60_000, last.ms * 2) : 45_000) : 0;
  if (long) again.set(id, { ms: long, at: now });
  pause.set(id, now + (long || status === 402 ? long || 60 * 60_000 : status === 408 ? 90_000 : status === 413 ? 5_000 : status === 401 || status === 403 ? 10 * 60_000 : 20_000));
  return 0;
}

/** So lange bekommt ein Anbieter allein, bevor der nächste dazustartet. */
export const OFFLOAD_HEDGE_MS = 1_200;
/** Kein einziges Zeichen in dieser Zeit, während ein anderer schon antwortet: Anbieter hängt. */
export const OFFLOAD_SILENT_MS = 3_000;
/** So lange hat Offload Vorrang; liefert es bis dahin kein erstes Wort, starten die anderen Anbieter dazu. */
export const OFFLOAD_GRACE_MS = 2_500;

export async function offloadFirst(
  attempt: () => Promise<Response | null>,
  fallback: () => Promise<Response>,
): Promise<Response> {
  try {
    const response = await attempt();
    if (response?.ok) return response;
    await response?.body?.cancel().catch(() => {});
  } catch { /* Unavailable or timed out: keep existing providers available. */ }
  return fallback();
}