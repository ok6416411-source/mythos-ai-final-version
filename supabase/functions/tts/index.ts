// Natürliche Vorlese-Stimme: Fish Audio (fünf Mythos-Stimmen, Schlüssel nur im Backend) oder Gemini-TTS
// (Google AI Studio, gleicher Schlüssel wie der Chat-Fallback). GET -> Stimmenliste.
// POST { text, voice?, language? } -> audio/mpeg (Fish) bzw. audio/wav (Gemini). Fällt Fish aus, spricht Gemini. Nur für angemeldete Nutzer (Supabase-Login) oder mit Mythos-API-Schlüssel
// (Code-App, Header x-api-key). Bei Fehlern/Kontingent-Ende antwortet sie mit Status != 200; die Apps
// fallen dann auf die beste Stimme im Gerät zurück.
import { versionReply } from "../_shared/versionReply.ts";
import { createClient } from "npm:@supabase/supabase-js@2.103.3";
import { googleKeys } from "../_shared/ai.ts";
import { DEFAULT_VOICE as FISH_DEFAULT, ENGLISH_VOICE, FISH_MODELS, FISH_TTS_URL, VOICES as FISH_VOICES, fishKey, guessLanguage } from "../_shared/voices.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-api-key, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "x-tts-provider",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Gemini-Stimmen (sprechen alle Deutsch). Unbekannte Namen -> Charon.
const VOICES = new Set(["Charon", "Kore", "Puck", "Aoede", "Fenrir", "Leda", "Orus", "Zephyr", "Sulafat", "Achird", "Gacrux", "Algieba"]);
const MODELS = ["gemini-2.5-flash-preview-tts", "gemini-2.5-flash-tts", "gemini-2.5-pro-preview-tts"];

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

/** 16-bit-PCM (mono) in eine WAV-Datei packen. */
function wav(pcm: Uint8Array, rate: number): Uint8Array {
  const out = new Uint8Array(44 + pcm.length);
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  str(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

async function gemini(text: string, voice: string, errors: string[]): Promise<Uint8Array | null> {
  const keys = await googleKeys();
  if (!keys.length) { errors.push("google: kein Schlüssel"); return null; }
  for (const key of keys) {
    for (const model of MODELS) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(45_000),
          body: JSON.stringify({
            contents: [{ parts: [{ text }] }],
            generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
          }),
        });
        if (!r.ok) {
          errors.push(`${model}: HTTP ${r.status}`);
          if (r.status === 404 || r.status === 400) continue; // Modell gibt es (so) nicht -> nächstes
          break; // Kontingent/Schlüssel -> nächster Schlüssel
        }
        const part = (await r.json()).candidates?.[0]?.content?.parts?.find((p: any) => p?.inlineData?.data);
        if (!part) { errors.push(`${model}: kein Audio`); continue; }
        const rate = Number(String(part.inlineData.mimeType || "").match(/rate=(\d+)/)?.[1]) || 24000;
        const bin = atob(part.inlineData.data);
        const pcm = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) pcm[i] = bin.charCodeAt(i);
        return wav(pcm, rate);
      } catch (e) { errors.push(`${model}: ${e instanceof Error ? e.message : String(e)}`); }
    }
  }
  return null;
}

/** Fish Audio: liefert den MP3-Datenstrom oder null (Fehlergrund in errors). */
async function fish(text: string, voice: string, language: string | undefined, errors: string[]): Promise<Response | null> {
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = await fishKey(createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!));
  if (!key) { errors.push("fish: kein Schlüssel"); return null; }
  const payload = JSON.stringify({
    text, reference_id: voice, format: "mp3", mp3_bitrate: 64, latency: "low",
    ...(language ? { language } : {}),
    // Kein eigenes Tempo: Das kostenlose Modell lehnt jedes andere als 1,0 ab. Schneller sprechen macht das Gerät beim Abspielen.
    normalize: true, prosody: { speed: 1, volume: 0, normalize_loudness: true },
  });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(FISH_TTS_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", model: FISH_MODELS[attempt === 2 ? 1 : 0] },
        body: payload,
        signal: AbortSignal.timeout(45_000),
      });
      if (r.ok && r.body) return r;
      const detail = await r.text().catch(() => "");
      errors.push(`fish: HTTP ${r.status} ${detail.slice(0, 160)}`);
      // Nur bei „zu viele gleichzeitig“ oder Serverfehler kurz warten und erneut versuchen.
      if (r.status !== 429 && r.status < 500) return null;
    } catch (e) { errors.push(`fish: ${e instanceof Error ? e.message : String(e)}`); }
    await new Promise((res) => setTimeout(res, 250 * (attempt + 1)));
  }
  return null;
}

// Passende Gemini-Stimme, wenn die Fish-Stimme gerade nicht geht.
const FISH_TO_GEMINI: Record<string, string> = {
  "90042f762dbf49baa2e7776d011eee6b": "Charon", "c5b66a80d90749fc914c714e793d1a2f": "Kore",
  "d83fade735f4447698a08986de772c82": "Fenrir", "693f341f13af4242947e174a58b3baaa": "Aoede",
  "88b18e0d81474a0ca08e2ea6f9df5ff4": "Leda",
};

Deno.serve(async (req) => {
  const stand = versionReply(req); if (stand) return stand;
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method === "GET") {
    return json({ voices: Object.entries(FISH_VOICES).map(([id, v]) => ({ id, ...v, english: ENGLISH_VOICE[id]?.name })), default: FISH_DEFAULT });
  }
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  try {
    if (!(await allowed(req))) return json({ error: "Bitte anmelden." }, 401);
    const body = await req.json().catch(() => ({}));
    const text = typeof body?.text === "string" ? body.text.trim().slice(0, 1500) : "";
    if (!text) return json({ error: "text required" }, 400);
    const requested = typeof body?.voice === "string" ? body.voice.replace(/^fish:/, "") : "";
    const errors: string[] = [];
    if (FISH_VOICES[requested]) {
      const sent = typeof body?.language === "string" ? body.language.toLowerCase().slice(0, 2) : "";
      const language = /^[a-z]{2}$/.test(sent) ? sent : guessLanguage(text);
      const reference = language === "en" ? ENGLISH_VOICE[requested]?.id ?? requested : requested;
      const r = await fish(text, reference, language, errors);
      if (r) return new Response(r.body, { headers: { ...corsHeaders, "Content-Type": "audio/mpeg", "Cache-Control": "no-store", "x-tts-provider": "fish" } });
      console.warn("[tts] fish", errors.join(" | "));
    }
    const voice = VOICES.has(requested) ? requested : FISH_TO_GEMINI[requested] ?? "Charon";
    const audio = await gemini(text, voice, errors);
    if (audio) return new Response(audio as unknown as BodyInit, { headers: { ...corsHeaders, "Content-Type": "audio/wav", "x-tts-provider": "gemini" } });
    console.warn("[tts]", errors.join(" | "));
    const limited = errors.some((e) => /HTTP 429/.test(e));
    return json({ error: limited ? "Stimmen-Kontingent für heute aufgebraucht" : "Stimme nicht erreichbar", reasons: errors }, limited ? 429 : 502);
  } catch (e) {
    console.error("[tts]", e);
    return json({ error: e instanceof Error ? e.message : "unknown" }, 500);
  }
});
