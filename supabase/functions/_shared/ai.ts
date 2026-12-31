// Shared AI helper: Lovable AI Gateway with automatic Google Gemini fallback.
// Wenn die Lovable-Credits leer sind (402), Rate-Limit (429) oder ein 5xx kommt,
// wird automatisch direkt auf die Google Generative Language API umgeschaltet
// (Primary-Key + Backup-Key). Die Schlüssel kommen entweder als Server-Secret,
// oder – falls in diesem Projekt keine Secrets-Verwaltung verfügbar ist – als per
// /apikeyadmin gespeicherter Wert in der Tabelle app_secrets (siehe nvidia/index.ts).
import { createClient } from "npm:@supabase/supabase-js@2.103.3";
import { geminiUsageToOpenAi } from "./usageParse.ts";
import { cleanStream, nvidiaChat, nvidiaCanHandle, nvidiaKeys, type Tier } from "./nvidia.ts";
import { freeChat, freeProvidersReady } from "./freeProviders.ts";
import { messageCalls, rescueError, textCalls } from "./nativeCalls.ts";
import { OFFLOAD_BASE, OFFLOAD_GRACE_MS, OFFLOAD_HEDGE_MS, OFFLOAD_SILENT_MS, offloadBody, offloadBusy, offloadFailed, offloadPause, offloadPlan, recentMedia, withoutMedia } from "./offload.ts";
import { resilientStream } from "./failover.ts";
import { firstWordVariants, waitUnlessAborted } from "./firstWord.ts";
import { rankedRace, strongWindow, type Runner } from "./race.ts";
import { tierOf, wantsStrong } from "./strength.ts";
export { tierOf };

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const GOOGLE_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

const enc = new TextEncoder();
const sse = (obj: unknown) => enc.encode(`data: ${JSON.stringify(obj)}\n\n`);
const sseDone = () => enc.encode("data: [DONE]\n\n");

let googleKeyCache: { at: number; keys: string[] } | null = null;
/** Schlüssel eine Minute merken: vorher ging vor jeder Antwort eine eigene Datenbank-Abfrage drauf. */
export async function googleKeys(): Promise<string[]> {
  if (googleKeyCache && Date.now() - googleKeyCache.at < 60_000) return googleKeyCache.keys;
  const keys = await readGoogleKeys();
  googleKeyCache = { at: Date.now(), keys };
  return keys;
}
async function readGoogleKeys(): Promise<string[]> {
  const fromEnv = [Deno.env.get("GOOGLE_AI_API_KEY"), Deno.env.get("GOOGLE_AI_API_KEY_BACKUP")];
  if (fromEnv.every((k) => k && k.length > 5)) return fromEnv as string[];
  try {
    const url = Deno.env.get("SUPABASE_URL"), sr = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (url && sr) {
      const admin = createClient(url, sr);
      const { data } = await admin.from("app_secrets").select("name, value").in("name", ["GOOGLE_AI_API_KEY", "GOOGLE_AI_API_KEY_BACKUP"]);
      const stored: Record<string, string> = {}; for (const r of data ?? []) stored[r.name] = r.value;
      fromEnv[0] = fromEnv[0] || stored.GOOGLE_AI_API_KEY;
      fromEnv[1] = fromEnv[1] || stored.GOOGLE_AI_API_KEY_BACKUP;
    }
  } catch (e) { console.warn("[ai] app_secrets lookup failed", e instanceof Error ? e.message : String(e)); }
  return fromEnv.filter((k): k is string => !!k && k.length > 5);
}

/** Lovable-Modell-ID -> Google-Modellkette (erstes verfügbares gewinnt) */
export function geminiChain(model: string): string[] {
  const m = String(model || "").toLowerCase();
  if (m.includes("image")) return ["gemini-3.1-flash-image", "gemini-3.1-flash-image-preview", "gemini-2.5-flash-image"];
  if (m.includes("lite") || m.includes("nano") || m.includes("luna")) {
    return ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-3.6-flash"];
  }
  if (m.includes("pro") || m.includes("ultra") || m.includes("gpt-5.5") || m.includes("sol")) {
    // pro-preview ist im Free-Tier oft quota-gesperrt -> starke Flash-Modelle als Ersatz
    return ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.1-flash-lite"];
  }
  return ["gemini-3.6-flash", "gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.5-flash", "gemini-3.1-flash-lite"];
}

export function mapToGemini(model: string): string {
  return geminiChain(model)[0];
}


type AnyMsg = { role: string; content: unknown };

function b64(buf: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Bild per https laden und als inlineData für Gemini liefern (z. B. Chat-Anhänge aus dem Storage). */
async function inlineFromUrl(url: string): Promise<any | null> {
  try {
    if (!/^https:\/\//i.test(url)) return null;
    const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return null;
    const mimeType = (r.headers.get("content-type") || "").split(";")[0].trim();
    if (!/^image\/(png|jpeg|gif|webp)$/.test(mimeType)) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length > 8_000_000) return null;
    return { inlineData: { mimeType, data: b64(buf) } };
  } catch { return null; }
}

async function partsFromContent(content: unknown): Promise<any[]> {
  if (typeof content === "string") return content ? [{ text: content }] : [];
  if (Array.isArray(content)) {
    const out: any[] = [];
    for (const p of content as any[]) {
      if (!p) continue;
      if (p.type === "text" && p.text) out.push({ text: p.text });
      else if (p.type === "image_url" && p.image_url?.url) {
        const url: string = p.image_url.url;
        const m = url.match(/^data:([^;]+);base64,(.+)$/);
        if (m) out.push({ inlineData: { mimeType: m[1], data: m[2] } });
        else {
          // Vorher wurden https-Bilder hier stillschweigend verworfen -> Gemini "sah" keine Anhänge.
          const part = await inlineFromUrl(url);
          if (part) out.push(part);
        }
      } else if (typeof p.text === "string" && p.text) out.push({ text: p.text });
    }
    return out;
  }
  return [];
}

/** OpenAI-Chat-Body -> Google GenerateContent-Body */
export async function toGeminiBody(body: Record<string, any>) {
  const msgs: AnyMsg[] = Array.isArray(body.messages) ? body.messages : [];
  const systemTexts: string[] = [];
  const contents: any[] = [];
  for (const m of msgs) {
    if (m.role === "system" || m.role === "developer") {
      const parts = await partsFromContent(m.content);
      systemTexts.push(parts.map((p) => p.text || "").join("\n"));
      continue;
    }
    if (m.role === "tool") continue;
    const parts = await partsFromContent(m.content);
    if (parts.length === 0) continue;
    contents.push({ role: m.role === "assistant" ? "model" : "user", parts });
  }
  const gen: Record<string, unknown> = {};
  const maxOut = body.max_tokens ?? body.max_completion_tokens;
  if (maxOut) gen.maxOutputTokens = maxOut;
  if (body.temperature !== undefined) gen.temperature = body.temperature;
  // Bildgenerierung: Gemini muss ausdrücklich Bilder zurückgeben dürfen.
  if (Array.isArray(body.modalities) && body.modalities.includes("image")) gen.responseModalities = ["TEXT", "IMAGE"];

  // Schwierige Aufgaben: das Modell gründlich nachdenken lassen (wird bei „unbekannt“ automatisch ohne wiederholt).
  const eff = String(body.reasoning_effort ?? body.reasoning?.effort ?? "");
  if (eff === "high" || eff === "medium" || tierOf(body.model) === "strong") gen.thinkingConfig = { thinkingLevel: eff === "medium" ? "medium" : "high" };

  const out: Record<string, unknown> = { contents };
  if (systemTexts.length) out.systemInstruction = { parts: [{ text: systemTexts.join("\n\n") }] };
  if (Object.keys(gen).length) out.generationConfig = gen;
  return out;
}

async function googleFetch(model: string, stream: boolean, payload: any, key: string, signal?: AbortSignal) {
  const url = `${GOOGLE_BASE}/${model}:${stream ? "streamGenerateContent?alt=sse" : "generateContent"}`;
  const send = (p: unknown) => fetch(url, { method: "POST", signal, headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(p) });
  const r = await send(payload);
  // Modell kennt die Denk-Einstellung nicht -> gleiche Anfrage ohne.
  if (r.status === 400 && payload?.generationConfig?.thinkingConfig) {
    await r.body?.cancel().catch(() => {});
    const { thinkingConfig: _t, ...gen } = payload.generationConfig;
    return await send({ ...payload, generationConfig: gen });
  }
  return r;
}

/** Wartet bei einem Stream, bis wirklich Text (oder ein Werkzeug-Aufruf) kommt – erst dann zählt der Anbieter
 *  als „hat geantwortet“. Leere Streams zählen als gescheitert. Gibt einen Stream mit allem Gelesenen zurück. */
async function firstContent(r: Response, signal: AbortSignal, tools: boolean, who = ""): Promise<Response | null> {
  if (!r.body) return null;
  // Keine Werkzeuge angemeldet, das Modell ruft trotzdem eins auf: als Text weitergeben, statt leer zu antworten.
  const reader = (tools ? r.body : textCalls(r.body, (why) => console.warn("[ai] Fehler im Stream", who, why))).getReader();
  const dec = new TextDecoder();
  const got: Uint8Array[] = [];
  let text = "";
  const onAbort = () => reader.cancel().catch(() => {});
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return null;
      got.push(value);
      text += dec.decode(value, { stream: true });
      if (/"content":"(?:[^"\\]|\\.)+"|"tool_calls":\s*\[\s*\{/.test(text)) break;
      if (text.includes("[DONE]")) return null;
      if (text.length > 200_000) break;
    }
  } catch { return null; } finally { signal.removeEventListener("abort", onAbort); }
  const stream = new ReadableStream<Uint8Array>({
    start(c) { for (const g of got) c.enqueue(g); },
    async pull(c) { try { const { done, value } = await reader.read(); if (done) c.close(); else c.enqueue(value); } catch (e) { c.error(e); } },
    cancel() { reader.cancel().catch(() => {}); },
  });
  return new Response(stream, { status: r.status, headers: r.headers });
}

/** Google-SSE -> OpenAI-kompatibler SSE-Stream */
function googleSseToOpenAi(src: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const dec = new TextDecoder();
  let buf = "";
  return new ReadableStream({
    async start(c) {
      const reader = src.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) {
            const t = line.trim();
            if (!t.startsWith("data:")) continue;
            const raw = t.slice(5).trim();
            if (!raw || raw === "[DONE]") continue;
            try {
              const j = JSON.parse(raw);
              const parts = j.candidates?.[0]?.content?.parts ?? [];
              const text = parts.filter((p: any) => !p.thought).map((p: any) => p.text || "").join("");
              if (text) c.enqueue(sse({ choices: [{ delta: { content: text } }] }));
              const usage = geminiUsageToOpenAi(j.usageMetadata);
              if (usage) c.enqueue(sse({ choices: [], usage }));
            } catch (_e) { /* ignore partial */ }
          }
        }
      } catch (e) {
        console.error("[gemini-fallback] stream error", e);
      }
      c.enqueue(sseDone());
      c.close();
    },
  });
}

let gatewayEmptyUntil = 0;

function shouldFallback(status: number) {
  return status === 402 || status === 429 || status === 401 || status === 403 || status >= 500;
}

/**
 * Ruft das Lovable Gateway auf und fällt bei Credit-/Limit-/Serverfehlern
 * automatisch auf Google Gemini zurück. Antwort ist immer OpenAI-kompatibel.
 */
/** Lovable-Key nur, wenn wirklich einer da ist (eigenes Supabase hat keinen -> direkt Google). */
export function lovableKeyOrNull(k?: string | null): string | undefined {
  const v = (k ?? "").trim();
  return v && v !== "undefined" && v !== "null" && v.length > 10 ? v : undefined;
}

const googleCooldown = new Map<string, number>();

/** Offload-Schlüssel nur serverseitig aus app_secrets; 60 s Zwischenspeicher, damit nicht jede Anfrage wartet. */
let offloadCache: { key: string | null; at: number } | null = null;
async function offloadKey(): Promise<string | null> {
  if (offloadCache && Date.now() - offloadCache.at < 60_000) return offloadCache.key;
  const url = Deno.env.get("SUPABASE_URL"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return null;
  try {
    const { data } = await createClient(url, service).from("app_secrets").select("value").eq("name", "OFFLOAD_CLOUD_KEY").maybeSingle();
    offloadCache = { key: data?.value ? String(data.value) : null, at: Date.now() };
  } catch { offloadCache = { key: null, at: Date.now() }; }
  return offloadCache.key;
}

/** Leere Kontingente merkt sich die Datenbank: Jede frische Server-Instanz klopfte sonst wieder zuerst beim leeren Anbieter an. */
let pausesAt = 0;
const pauseDb = () => { const url = Deno.env.get("SUPABASE_URL"), sr = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); return url && sr ? createClient(url, sr) : null; };
async function knownPauses(): Promise<void> {
  if (Date.now() - pausesAt < 60_000) return;
  pausesAt = Date.now();
  try {
    const { data } = await (pauseDb()?.from("provider_pause").select("id, until").gt("until", new Date().toISOString()).abortSignal(AbortSignal.timeout(600)) ?? { data: null });
    for (const r of data ?? []) offloadPause(r.id, Date.parse(r.until));
  } catch { /* dann eben ohne */ }
}
function sharePause(id: string, until: number) {
  const done = Promise.resolve(pauseDb()?.from("provider_pause").upsert({ id, until: new Date(until).toISOString() })).then(() => {}, () => {});
  try { (globalThis as any).EdgeRuntime?.waitUntil?.(done); } catch { /* lokal */ }
}

/** Welche Anbieter sind in Offload hinterlegt? 10 Minuten merken; unbekannt = leer (dann „auto“). */
let offloadHave: { at: number; ids: string[] } | null = null;
async function offloadProviders(key: string): Promise<string[]> {
  if (offloadHave && Date.now() - offloadHave.at < (offloadHave.ids.length ? 600_000 : 30_000)) return offloadHave.ids;
  let ids: string[] = [];
  try {
    const r = await fetch(`${OFFLOAD_BASE}/models`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(1_500) });
    if (r.ok) ids = ((await r.json())?.data ?? []).map((m: any) => String(m?.id || "")).filter((x: string) => x && x !== "auto");
    else await r.body?.cancel();
  } catch { /* gleich nochmal */ }
  offloadHave = { at: Date.now(), ids };
  return ids;
}

/** Offload-Anbieter der Reihe nach, zeitlich versetzt: Fehler → sofort der nächste, zu langsam → der nächste startet dazu.
 *  Der erste mit echtem Text antwortet. null = keiner. `skip`: Anbieter, der in dieser Antwort schon ausgefallen ist. */
async function offloadChat(body: Record<string, any>, key: string, strong: boolean, signal: AbortSignal, skip = ""): Promise<Response | null> {
  const streaming = body.stream === true;
  const payload = offloadBody({ ...body, ...(body.mythos_max_tokens && !body.max_tokens && !body.max_completion_tokens ? { max_tokens: body.mythos_max_tokens } : {}) });
  const [have] = await Promise.all([offloadProviders(key), knownPauses()]);
  const plan = offloadPlan(payload, have, { strong, busy: (id) => id === skip || offloadBusy(id) });
  // Ein Anbieter bekommt bei schweren Aufgaben mehr Zeit, bevor der nächste dazustartet.
  const hedge = strong ? OFFLOAD_HEDGE_MS * 3 : OFFLOAD_HEDGE_MS;
  const gone = plan.map(() => { let open: () => void = () => {}; const p = new Promise<void>((r) => (open = r)); return { p, open }; });
  return await rankedRace(plan.map(({ model, maxTokens }, i) => ({ rank: 0, run: async (sig: AbortSignal) => {
    const both = AbortSignal.any([sig, signal]);
    let asked = 0;
    try {
      if (i > 0) await Promise.race([waitUnlessAborted(hedge * i, both), Promise.all(gone.slice(0, i).map((g) => g.p))]);
      if (both.aborted) return null;
      const send: Record<string, unknown> = { ...payload, model };
      if (maxTokens) { delete send.max_completion_tokens; send.max_tokens = maxTokens; }
      asked = Date.now();
      const r = await fetch(`${OFFLOAD_BASE}/chat/completions`, {
        method: "POST", signal: both,
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(send),
      });
      if (!r.ok) {
        const why = await r.text().catch(() => "");
        console.warn("[ai] offload", model, r.status, why.slice(0, 160));
        const text = body.tools ? "" : rescueError(why);
        if (text) {
          const head = { "x-mythos-provider": model };
          return streaming
            ? new Response(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`, { headers: { "Content-Type": "text/event-stream", ...head } })
            : new Response(JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }] }), { headers: { "Content-Type": "application/json", ...head } });
        }
        // Offload meldet Fehler der Anbieter gesammelt als 502 – der eigentliche Grund steht im Text.
        const until = offloadFailed(model, Number(/HTTP (\d{3})/.exec(why)?.[1]) || r.status, Date.now(), why);
        if (until) sharePause(model, until);
        return null;
      }
      const head = new Headers(r.headers); head.set("x-mythos-provider", r.headers.get("x-offload-provider") || model);
      if (streaming) {
        const got = r.body ? await firstContent(new Response(cleanStream(r.body), { headers: head }), both, !!body.tools, model) : null;
        if (!got && !both.aborted) offloadFailed(model, 0);
        return got;
      }
      const j = await r.json();
      const m = j?.choices?.[0]?.message;
      if (!body.tools) messageCalls(m);
      if (m) { delete m.reasoning; delete m.reasoning_content; if (typeof m.content === "string") m.content = m.content.replace(/<think>[\s\S]*?<\/think>\s*/g, ""); }
      if (!m || (!m.content && !m.tool_calls?.length)) { offloadFailed(model, 0); return null; }
      return new Response(JSON.stringify(j), { headers: { "Content-Type": "application/json", "x-mythos-provider": head.get("x-mythos-provider")! } });
    } catch {
      // Ein anderer war schneller, und dieser hat sich sekundenlang gar nicht gemeldet: eine Weile auslassen.
      if (!both.aborted) offloadFailed(model, 0); else if (asked && Date.now() - asked > OFFLOAD_SILENT_MS) offloadFailed(model, 408);
      return null;
    } finally { gone[i].open(); }
  } })), 0);
}

/** Alle Schlüssel schon laden, während die Anfrage noch geprüft wird – dann startet das Modell ohne Umweg. */
export function warmKeys(): void {
  for (const p of [offloadKey().then((k) => (k ? offloadProviders(k) : [])), knownPauses(), googleKeys(), nvidiaKeys(), freeProvidersReady()]) (p as Promise<unknown>).catch(() => {});
}

/** So lange wartet eine schnelle Antwort, ob ein stärkeres Modell noch zu schreiben anfängt. */
const outerWindow = strongWindow(6_000), innerWindow = strongWindow(5_000);
/** Bei schweren Aufgaben starten die starken Anbieter kurz nach Offload mit. */
const STRONG_JOIN_MS = 300;

export async function aiChat(body: Record<string, any>, lovableKey?: string): Promise<Response> {
  if (body.modalities?.includes("image")) return await askProviders(body, lovableKey);
  body = recentMedia(body);
  const resp = await askProviders(body, lovableKey);
  const plain = resp.ok ? null : withoutMedia(body);
  if (!plain) return resp;
  console.warn("[ai] kein Anbieter für Bilder frei, antwortet ohne Bild");
  return await askProviders(plain, lovableKey);
}

async function askProviders(
  body: Record<string, any>,
  lovableKey?: string,
): Promise<Response> {
  // Offload startet immer zuerst, mit dem Anbieter, der zu Größe und Schwere der Anfrage passt (offload.ts).
  // - Alltag: Wer zuerst echten Text liefert, antwortet. Die übrigen Anbieter kommen erst dazu, wenn Offload
  //   gescheitert ist oder nach OFFLOAD_GRACE_MS noch kein Wort geliefert hat.
  // - Schwere Aufgabe: Die starken Modelle starten sofort mit und haben Vorrang; liefern sie im Zeitfenster kein
  //   Wort, schreibt das beste, das schon bereit ist (race.ts).
  const strong = wantsStrong(body);
  const offKey = body.modalities?.includes("image") ? null : await offloadKey();
  let resp: Response;
  if (!offKey) {
    resp = await existingAiChat(body, lovableKey);
  } else {
    let wake: () => void = () => {};
    const offloadGone = new Promise<void>((r) => (wake = r));
    const cands: Runner[] = [{ rank: strong ? 1 : 0, run: async (signal) => {
      const r = await offloadChat(body, offKey, strong, signal).catch(() => null);
      if (!r) wake();
      return r;
    } }];
    cands.push({ rank: 0, run: async (signal) => {
      await Promise.race([waitUnlessAborted(strong ? STRONG_JOIN_MS : OFFLOAD_GRACE_MS, signal), offloadGone]);
      if (signal.aborted) return null;
      return await existingAiChat(body, lovableKey);
    } });
    resp = (await rankedRace(cands, strong ? outerWindow.ms() : 0, strong ? (rank) => outerWindow.report(rank) : undefined)) ?? new Response(JSON.stringify({ error: "AI unavailable: kein Anbieter erreichbar" }), { status: 503, headers: { "Content-Type": "application/json" } });
  }
  // Fällt ein Anbieter mitten in der Antwort aus, schreibt der schnellste andere im selben Stream weiter.
  if (body.stream !== true || !resp.ok || !resp.body) return resp;
  const first = resp.headers.get("x-mythos-provider") || "";
  return resilientStream(resp, body, async (b) => {
    // Erst ein anderer Offload-Anbieter, zeitlich begrenzt; die eigenen Anbieter starten kurz danach mit.
    const own: Runner = { rank: 0, run: async (signal) => (offKey && !(await waitUnlessAborted(OFFLOAD_GRACE_MS, signal)) ? null : await existingAiChat(b, lovableKey)) };
    const again: Runner[] = offKey ? [{ rank: 0, run: (signal) => offloadChat(b, offKey, false, signal, first) }] : [];
    return (await rankedRace([...again, own], 0)) ?? new Response(null, { status: 503 });
  });
}

async function existingAiChat(
  body: Record<string, any>,
  lovableKey?: string,
): Promise<Response> {
  // Interner Hinweis (nie an Anbieter weitergeben): diese Anfrage braucht das stärkste Modell, z. B. Dateien/Code.
  const tierHint = body.mythos_tier;
  const hint = tierHint === "strong" ? "strong" as Tier : null;
  // "alt": bewusst die andere Modell-Familie fragen (zweite Meinung / Gegenprüfung).
  const alt = body.mythos_route === "alt";
  const maxHint = Number(body.mythos_max_tokens) || 0;
  // Eine Ersatz-Variante startet selbst keine weiteren Varianten.
  const isVariant = body.mythos_variant === true;
  if ("mythos_tier" in body || "mythos_route" in body || "mythos_max_tokens" in body || "mythos_variant" in body) { body = { ...body }; delete body.mythos_tier; delete body.mythos_route; delete body.mythos_max_tokens; delete body.mythos_variant; }
  const streaming = body.stream === true;
  const strong = !isVariant && wantsStrong({ ...body, mythos_tier: tierHint });
  const key = lovableKeyOrNull(lovableKey) ?? lovableKeyOrNull(Deno.env.get("LOVABLE_API_KEY"));

  const skippedGateway = !!key && Date.now() <= gatewayEmptyUntil;
  if (maxHint && body.max_tokens == null && body.max_completion_tokens == null) body = { ...body, max_tokens: maxHint };
  const tier = hint ?? tierOf(body.model);
  // Hochgestufte Anfrage: auch bei Google die stärkste Kette und gründliches Nachdenken.
  const gBody = hint && tierOf(body.model) !== "strong" ? { ...body, model: "google/gemini-pro", reasoning_effort: body.reasoning_effort ?? "high" } : body;
  const hasTools = Array.isArray(body.tools) && body.tools.length > 0;
  const nvReady = nvidiaCanHandle(body) && (await nvidiaKeys()).length > 0;
  const gReady = !hasTools && (await googleKeys()).length > 0;
  const extras = nvidiaCanHandle(body) ? await freeProvidersReady() : [];

  // ---- Rennen: alle verfügbaren Anbieter gleichzeitig (Lovable, Google, NVIDIA, OpenRouter, Groq, Cerebras) ----
  // Wer zuerst echten Text liefert, antwortet; die anderen werden sofort abgebrochen.
  // Alle bekommen denselben Verlauf (gleiches „Gedächtnis“), egal wer gewinnt.
  // Schwere Aufgaben: das gewählte Modell (0) hat Vorrang vor Gemini/NVIDIA (1), danach kommen die schnellen Dienste (2).
  const cands: Runner[] = [];
  const add = (rank: number, run: Runner["run"]) => cands.push({ rank: strong ? rank : 0, run });
  if (key && !skippedGateway && !alt) {
    add(0, async (signal) => {
      const r = await fetch(GATEWAY, { method: "POST", signal, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (r.ok) return r;
      const info = await r.text().catch(() => "");
      console.warn("[ai] gateway failed", r.status, info.slice(0, 200));
      if (r.status === 402) gatewayEmptyUntil = Date.now() + 5 * 60_000;
      // Fehler, die kein anderer Anbieter besser kann (z. B. kaputte Anfrage), trotzdem melden.
      return shouldFallback(r.status) ? null : new Response(info, { status: r.status, headers: { "Content-Type": "application/json" } });
    });
  }
  if (gReady) add(1, () => googleChat(gBody));
  if (nvReady) add(1, (s) => nvidiaChat(body, tier, { signal: s, skip: alt ? 1 : 0 }));
  // OpenRouter & Co. haben wenige Anfragen am Tag: im Alltag erst dazunehmen, wenn die anderen nicht sofort antworten.
  const others = !!(key && !skippedGateway) || gReady || nvReady;
  for (const p of extras) add(p.big ? 1 : 2, async (s) => (!strong && p.big && others && (await waitUnlessAborted(2_000, s))) ? null : await freeChat(p, body, tier, s));
  // Erst-Wort-Garantie: Denkt das gewählte Modell zu lange still nach, starten zeitversetzt schnellere
  // Varianten desselben Auftrags. Das erste echte Wort gewinnt – die Antwort kommt immer an.
  if (cands.length && !isVariant) {
    for (const v of firstWordVariants(body, hint === "strong")) {
      add(2, async (s) => {
        if (!(await waitUnlessAborted(v.delayMs, s))) return null;
        console.warn(`[ai] kein erstes Wort nach ${v.delayMs / 1000}s – starte Variante: ${v.label}`);
        return await existingAiChat({ ...v.body, mythos_variant: true }, lovableKey);
      });
    }
  }

  let resp: Response | null = null;
  if (cands.length) resp = await rankedRace(cands.map((c) => ({ rank: c.rank, run: async (s: AbortSignal) => {
    const r = await c.run(s).catch(() => null);
    return r && r.ok && streaming ? await firstContent(r, s, hasTools) : r;
  } })), strong ? innerWindow.ms() : 0, strong ? (rank) => innerWindow.report(rank) : undefined);
  if (resp && resp.ok) return resp;

  // Auch das hat nicht geklappt: Gateway doch wieder versuchen (vielleicht wurde Guthaben nachgeladen).
  if (skippedGateway) { gatewayEmptyUntil = 0; return existingAiChat(hint ? { ...body, mythos_tier: hint } : body, lovableKey); }
  return resp ?? new Response(JSON.stringify({ error: "AI unavailable: kein Anbieter erreichbar" }), { status: 503, headers: { "Content-Type": "application/json" } });
}

/** Direkt zu Google AI Studio (Gemini Flash): mehrere Modelle und Schlüssel, überlastete werden übersprungen. */
async function googleChat(body: Record<string, any>): Promise<Response> {
  const streaming = body.stream === true;
  const keys = await googleKeys();
  const chain = geminiChain(body.model);
  const payload = await toGeminiBody(body);
  let lastStatus = 503;
  let lastText = "no google key configured";

  // Überlastete (503) oder ausgeschöpfte (429) Modell/Key-Paare ein paar Minuten überspringen,
  // statt bei jeder Anfrage erneut sekundenlang daran zu scheitern.
  const now = Date.now();
  const pairs = chain.flatMap(m => keys.map(k => [m, k] as const));
  const fresh = pairs.filter(([m, k]) => (googleCooldown.get(m + k.slice(-6)) ?? 0) <= now);
  const order = fresh.length ? fresh : pairs;
  // Beim Streamen die ersten drei Kandidaten gleichzeitig starten: der erste, der antwortet, gewinnt.
  // Google-Free-Tier ist oft überlastet; nacheinander probieren kostet sonst 20–50 s bis zum ersten Wort.
  if (streaming && order.length > 1) {
    const racers = order.slice(0, 6).map(([m, k]) => {
      const ctrl = new AbortController();
      const p = googleFetch(m, true, payload, k, ctrl.signal).then(r => {
        if (!r.ok || !r.body) {
          if (r.status === 429 || r.status === 503) googleCooldown.set(m + k.slice(-6), Date.now() + (r.status === 429 ? 10 : 2) * 60_000);
          console.warn("[ai] google race failed", m, r.status);
          r.body?.cancel().catch(() => {});
          throw new Error(String(r.status));
        }
        return r;
      });
      return { ctrl, p };
    });
    try {
      const win = await Promise.any(racers.map(x => x.p));
      racers.forEach(x => x.p.then(r => { if (r !== win) { x.ctrl.abort(); } }).catch(() => {}));
      if (!win.body) throw new Error("Empty Google stream");
      return new Response(googleSseToOpenAi(win.body), { headers: { "Content-Type": "text/event-stream" } });
    } catch { /* alle drei gescheitert -> restliche nacheinander */ }
  }
  for (const [gModel, gk] of (streaming && order.length > 1 ? order.slice(6) : order)) {
    {
      try {
        const r = await googleFetch(gModel, streaming, payload, gk);
        if (!r.ok) {
          if (r.status === 429 || r.status === 503) googleCooldown.set(gModel + gk.slice(-6), Date.now() + (r.status === 429 ? 10 : 2) * 60_000);
          lastStatus = r.status;
          lastText = (await r.text().catch(() => "")).slice(0, 300);
          console.warn("[ai] google failed", gModel, r.status, lastText.slice(0, 120));
          continue;
        }
        if (streaming && r.body) {
          return new Response(googleSseToOpenAi(r.body), {
            headers: { "Content-Type": "text/event-stream" },
          });
        }
        const j = await r.json();
        const parts = j.candidates?.[0]?.content?.parts ?? [];
        const text = parts.map((p: any) => p.text || "").join("");
        // Erzeugte Bilder im gleichen Format wie der Lovable-Gateway zurückgeben (message.images).
        const images = parts.filter((p: any) => p.inlineData?.data)
          .map((p: any) => ({ type: "image_url", image_url: { url: `data:${p.inlineData.mimeType || "image/png"};base64,${p.inlineData.data}` } }));
        if (body.modalities?.includes?.("image") && !images.length) {
          lastStatus = 502; lastText = `${gModel}: kein Bild in der Antwort`;
          continue;
        }
        return new Response(
          JSON.stringify({ choices: [{ message: { role: "assistant", content: text, ...(images.length ? { images } : {}) }, finish_reason: "stop" }], usage: geminiUsageToOpenAi(j.usageMetadata) }),
          { headers: { "Content-Type": "application/json" } },
        );
      } catch (e) {
        lastText = e instanceof Error ? e.message : String(e);
        console.warn("[ai] google exception", gModel, lastText);
      }
    }
  }


  return new Response(JSON.stringify({ error: `AI unavailable: ${lastText}` }), {
    status: lastStatus,
    headers: { "Content-Type": "application/json" },
  });
}

/** Bequemer Helper für nicht-streamende Aufrufe: gibt direkt den Text zurück. */
export async function aiText(body: Record<string, any>, lovableKey?: string): Promise<string> {
  const r = await aiChat({ ...body, stream: false }, lovableKey);
  if (!r.ok) return "";
  const j = await r.json().catch(() => null);
  return j?.choices?.[0]?.message?.content ?? "";
}

/**
 * Drop-in-Ersatz für `fetch("https://ai.gateway.lovable.dev/v1/chat/completions", init)`.
 * Gleiche Signatur wie fetch, aber mit automatischem Google-Gemini-Fallback.
 */
export async function aiFetch(_url: string, init: RequestInit): Promise<Response> {
  let body: Record<string, any> = {};
  try { body = JSON.parse(String(init?.body ?? "{}")); } catch { /* ignore */ }
  const h = new Headers(init?.headers as HeadersInit);
  const auth = h.get("Authorization") || "";
  const key = auth.replace(/^Bearer\s+/i, "").trim() || undefined;
  return await aiChat(body, key);
}
