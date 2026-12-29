// Weitere OpenAI-kompatible KI-Quellen (Liste und Modellwahl: providerList.ts): OpenRouter, Z.ai, Groq, Cerebras, Mistral.
// Alle laufen im Rennen mit Lovable, Google und NVIDIA mit (siehe ai.ts): wer zuerst echten Text liefert, antwortet.
// Schlüssel: Secrets … _API_KEY oder Tabelle app_secrets (Admin → Offload Cloud → Weitere Anbieter).
// Die Modell-Listen ändern sich laufend → Katalog live lesen und per Muster das stärkste passende Modell wählen.
import { createClient } from "npm:@supabase/supabase-js@2.103.3";
import { nvidiaCanHandle, thinkStripper, type Tier } from "./nvidia.ts";
import { pauseFor, pickFrom, PROVIDERS, type Provider } from "./providerList.ts";

export { PROVIDERS } from "./providerList.ts";

let secretCache: { at: number; map: Record<string, string> } | null = null;
async function keyOf(p: Provider): Promise<string | null> {
  const env = Deno.env.get(p.secret);
  if (env && env.length > 10) return env;
  if (!secretCache || Date.now() - secretCache.at > 5 * 60_000) {
    const map: Record<string, string> = {};
    try {
      const url = Deno.env.get("SUPABASE_URL"), sr = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (url && sr) {
        const { data } = await createClient(url, sr).from("app_secrets").select("name, value").in("name", PROVIDERS.map((x) => x.secret));
        for (const r of data ?? []) map[r.name] = r.value;
      }
    } catch { /* Tabelle fehlt – dann nur Secrets */ }
    secretCache = { at: Date.now(), map };
  }
  const v = secretCache.map[p.secret];
  return v && v.length > 10 ? v : null;
}

/** Welche Zusatz-Anbieter haben einen Schlüssel? */
export async function freeProvidersReady(): Promise<Provider[]> {
  const out: Provider[] = [];
  for (const p of PROVIDERS) if (await keyOf(p)) out.push(p);
  return out;
}

const catalogs = new Map<string, { at: number; ids: string[] }>();
async function modelsOf(p: Provider, key: string, tier: Tier): Promise<string[]> {
  let c = catalogs.get(p.id);
  if (!c || Date.now() - c.at > (c.ids.length ? 6 * 3600_000 : 5 * 60_000)) {
    let ids: string[] = [];
    try {
      const r = await fetch(`${p.base}/models`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(6000) });
      if (r.ok) ids = ((await r.json())?.data ?? []).map((m: any) => String(m?.id || "")).filter(Boolean);
      else await r.body?.cancel();
    } catch (e) { console.warn(`[${p.id}] catalog failed`, e instanceof Error ? e.message : String(e)); }
    c = { at: Date.now(), ids }; catalogs.set(p.id, c);
  }
  return pickFrom(p, c.ids, tier === "fast" ? "fast" : "strong");
}

/** Antworttext ohne <think>-Teile; Denk-Felder entfernen. */
function cleanStream(src: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const dec = new TextDecoder(), enc = new TextEncoder(), strip = thinkStripper();
  let buf = "";
  return new ReadableStream({
    async start(c) {
      const reader = src.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, i); buf = buf.slice(i + 1);
            const t = line.trim();
            if (!t.startsWith("data:")) { if (t.startsWith(":")) continue; c.enqueue(enc.encode(line + "\n")); continue; }
            const raw = t.slice(5).trim();
            if (raw === "[DONE]") { c.enqueue(enc.encode("data: [DONE]\n\n")); continue; }
            try {
              const j = JSON.parse(raw);
              const d = j?.choices?.[0]?.delta;
              if (d) { delete d.reasoning; delete d.reasoning_content; delete d.reasoning_details; if (typeof d.content === "string") d.content = strip(d.content); }
              c.enqueue(enc.encode(`data: ${JSON.stringify(j)}\n\n`));
            } catch { /* Teilzeile */ }
          }
        }
      } catch { /* abgebrochen */ }
      try { c.close(); } catch { /* zu */ }
    },
    cancel() { src.cancel().catch(() => {}); },
  });
}

const cooldown = new Map<string, number>();
/** Letzte Pausenlänge nach „zu viele Anfragen“, damit eine leere Tagesmenge nicht jede Minute neu probiert wird. */
const lastPause = new Map<string, number>();

/** Anfrage an einen Zusatz-Anbieter (beste Modelle der Stufe der Reihe nach). null = nicht nutzbar/gescheitert. */
export async function freeChat(p: Provider, body: Record<string, any>, tier: Tier, signal?: AbortSignal): Promise<Response | null> {
  const key = await keyOf(p);
  if (!key || !nvidiaCanHandle(body)) return null;
  const streaming = body.stream === true;
  const models = await modelsOf(p, key, tier);
  const maxOut = Math.min(Number(body.max_tokens ?? body.max_completion_tokens) || 8192, 16000);
  const messages = (body.messages || []).map((m: any) => {
    const out: any = { role: m.role === "developer" ? "system" : m.role, content: Array.isArray(m.content) ? m.content.map((x: any) => x?.text || "").join("\n") : (m.content ?? "") };
    if (m.tool_calls) out.tool_calls = m.tool_calls; if (m.tool_call_id) out.tool_call_id = m.tool_call_id; if (m.name) out.name = m.name;
    return out;
  });
  const base: Record<string, any> = { messages, max_tokens: maxOut, stream: streaming };
  if (typeof body.temperature === "number") base.temperature = body.temperature;
  if (Array.isArray(body.tools) && body.tools.length) { base.tools = body.tools; if (body.tool_choice) base.tool_choice = body.tool_choice; }
  for (const model of models) {
    const cd = p.id + model;
    if ((cooldown.get(cd) ?? 0) > Date.now()) continue;
    if (signal?.aborted) return null;
    const ctl = new AbortController();
    const onAbort = () => ctl.abort(); signal?.addEventListener("abort", onAbort, { once: true });
    const timer = setTimeout(() => ctl.abort(), streaming ? 20_000 : 120_000);
    try {
      const r = await fetch(`${p.base}/chat/completions`, {
        method: "POST", signal: ctl.signal,
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(p.headers || {}) },
        body: JSON.stringify({ ...base, model }),
      });
      clearTimeout(timer);
      if (r.ok && r.body) {
        lastPause.delete(cd);
        const h = { "x-mythos-provider": p.id, "x-mythos-model": model };
        if (streaming) return new Response(cleanStream(r.body), { headers: { "Content-Type": "text/event-stream", ...h } });
        const j = await r.json();
        const msg = j?.choices?.[0]?.message;
        if (msg) { delete msg.reasoning; delete msg.reasoning_content; if (typeof msg.content === "string") msg.content = msg.content.replace(/<think>[\s\S]*?<\/think>\s*/g, ""); }
        if (!msg || (!msg.content && !msg.tool_calls?.length)) continue;
        return new Response(JSON.stringify(j), { headers: { "Content-Type": "application/json", ...h } });
      }
      const info = (await r.text().catch(() => "")).slice(0, 160);
      console.warn(`[${p.id}] failed`, model, r.status, info);
      const pause = pauseFor(r.status, lastPause.get(cd));
      if (r.status === 429) lastPause.set(cd, pause);
      cooldown.set(cd, Date.now() + pause);
    } catch (e) {
      clearTimeout(timer);
      if (signal?.aborted) return null;
      cooldown.set(cd, Date.now() + 90_000);
      console.warn(`[${p.id}] exception`, model, e instanceof Error ? e.message : String(e));
    } finally { signal?.removeEventListener("abort", onAbort); }
  }
  return null;
}
