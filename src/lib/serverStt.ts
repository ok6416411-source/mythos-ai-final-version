// Spracherkennung auf dem Server (Funktion „stt“): sofort bereit, nichts muss im Browser geladen werden.
import { supabase } from "@/integrations/supabase/client";

/** 16-kHz-Mono-Float-PCM → WAV (16 bit) als Base64. */
export function pcmToWavBase64(pcm: Float32Array, rate = 16000): string {
  const out = new Uint8Array(44 + pcm.length * 2);
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i); };
  str(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); str(8, "WAVE");
  str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) { const s = Math.max(-1, Math.min(1, pcm[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  let bin = "";
  for (let i = 0; i < out.length; i += 0x8000) bin += String.fromCharCode(...out.subarray(i, i + 0x8000));
  return btoa(bin);
}

let serverDownUntil = 0;
/** Text oder null (Server nicht erreichbar → lokale Erkennung als Ersatz). */
export async function serverTranscribe(pcm: Float32Array, lang = "de"): Promise<string | null> {
  if (Date.now() < serverDownUntil) return null;
  try {
    const { data, error } = await supabase.functions.invoke("stt", { body: { audio: pcmToWavBase64(pcm), lang } });
    if (!error && data && typeof data.text === "string") return data.text;
  } catch { /* unten */ }
  serverDownUntil = Date.now() + 60_000;
  return null;
}
