// Schnelle Spracherkennung auf dem Server – damit Diktat und Sprachmodus sofort gehen, ohne ein Modell im Browser zu laden.
// Eingabe: { audio: base64-WAV (16 kHz mono), lang?: "de" }. Antwort: { text }.
// Reihenfolge: Groq Whisper (sehr schnell) → Gemini (Audio direkt). Schlüssel nur auf dem Server.
import { versionReply } from "../_shared/versionReply.ts";
import { createClient } from "npm:@supabase/supabase-js@2.103.3";
import { googleKeys } from "../_shared/ai.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-api-key, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function allowed(req: Request): Promise<boolean> {
  const url = Deno.env.get("SUPABASE_URL")!;
  const apiKey = req.headers.get("x-api-key") || "";
  if (apiKey.startsWith("sk-ant-mythos-")) {
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data } = await admin.from("api_keys").select("revoked").eq("key_hash", await sha256(apiKey)).maybeSingle();
    return !!data && !data.revoked;
  }
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!token) return false;
  const { data, error } = await createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!).auth.getClaims(token);
  return !error && !!data?.claims?.sub;
}

let groqCache: { at: number; key: string | null } | null = null;
async function groqKey(): Promise<string | null> {
  const env = Deno.env.get("GROQ_API_KEY");
  if (env && env.length > 10) return env;
  if (groqCache && Date.now() - groqCache.at < 5 * 60_000) return groqCache.key;
  let key: string | null = null;
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data } = await admin.from("app_secrets").select("value").eq("name", "GROQ_API_KEY").maybeSingle();
    key = data?.value && data.value.length > 10 ? data.value : null;
  } catch { /* Tabelle fehlt */ }
  groqCache = { at: Date.now(), key };
  return key;
}

async function viaGroq(wav: Uint8Array, lang: string): Promise<string | null> {
  const key = await groqKey();
  if (!key) return null;
  const fd = new FormData();
  fd.append("file", new Blob([wav], { type: "audio/wav" }), "audio.wav");
  fd.append("model", "whisper-large-v3-turbo");
  if (lang) fd.append("language", lang);
  fd.append("response_format", "json");
  fd.append("temperature", "0");
  try {
    const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: fd, signal: AbortSignal.timeout(12_000) });
    if (!r.ok) return null;
    const j = await r.json();
    return typeof j.text === "string" ? j.text : null;
  } catch { return null; }
}

async function viaGemini(b64: string, lang: string): Promise<string | null> {
  const keys = await googleKeys();
  const prompt = `Schreibe genau auf, was in dieser Aufnahme gesagt wird${lang ? ` (Sprache meist: ${lang})` : ""}. Nur der gesprochene Text, ohne Anführungszeichen, ohne Kommentar. Wenn nichts gesagt wird, antworte mit einer leeren Zeile.`;
  for (const key of keys) {
    for (const model of ["gemini-2.5-flash-lite", "gemini-2.5-flash"]) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15_000),
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }, { inline_data: { mime_type: "audio/wav", data: b64 } }] }],
            generationConfig: { temperature: 0, maxOutputTokens: 800, thinkingConfig: { thinkingBudget: 0 } },
          }),
        });
        if (!r.ok) continue;
        const j = await r.json();
        const text = (j.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("").trim();
        return text;
      } catch { /* nächster */ }
    }
  }
  return null;
}

Deno.serve(async (req) => {
  const stand = versionReply(req); if (stand) return stand;
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST erwartet" }, 405);
  if (!(await allowed(req))) return json({ error: "Bitte anmelden." }, 401);
  const body = await req.json().catch(() => ({}));
  const b64 = typeof body.audio === "string" ? body.audio.replace(/^data:[^,]+,/, "") : "";
  if (!b64 || b64.length > 8_000_000) return json({ error: "Aufnahme fehlt oder ist zu lang (max. ~2 Min.)." }, 400);
  const lang = String(body.lang || "").toLowerCase().slice(0, 2).replace(/[^a-z]/g, "");
  let wav: Uint8Array;
  try { wav = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { return json({ error: "Aufnahme ist kaputt." }, 400); }
  const text = (await viaGroq(wav, lang)) ?? (await viaGemini(b64, lang));
  if (text == null) return json({ error: "Spracherkennung gerade nicht erreichbar." }, 503);
  return json({ text: text.replace(/\s+/g, " ").trim() });
});
