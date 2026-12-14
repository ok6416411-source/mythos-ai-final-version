// Stimmen für Vorlesen und Sprachmodus (Fish Audio). Die IDs sind öffentliche deutsche Stimmen-Modelle;
// der Schlüssel liegt nur im Backend (app_secrets FISH_AUDIO_KEY oder Umgebungsvariable).
export const FISH_TTS_URL = "https://api.fish.audio/v1/tts";
export const FISH_MODEL = "s3-pro-free";

export const VOICES: Record<string, { name: string; note: string }> = {
  "90042f762dbf49baa2e7776d011eee6b": { name: "Jonas", note: "ruhig, klar – Erzähler" },
  "c5b66a80d90749fc914c714e793d1a2f": { name: "Katrin", note: "sanft, im Gespräch" },
  "d83fade735f4447698a08986de772c82": { name: "Max", note: "tief, gelassen" },
  "693f341f13af4242947e174a58b3baaa": { name: "Lena", note: "sachlich, freundlich" },
  "88b18e0d81474a0ca08e2ea6f9df5ff4": { name: "Mia", note: "hell, lebendig" },
};
export const DEFAULT_VOICE = "90042f762dbf49baa2e7776d011eee6b";

// deno-lint-ignore no-explicit-any
export async function fishKey(db: any): Promise<string | null> {
  const env = Deno.env.get("FISH_AUDIO_KEY");
  if (env) return env;
  const { data } = await db.from("app_secrets").select("value").eq("name", "FISH_AUDIO_KEY").maybeSingle();
  return (data?.value as string | undefined) || null;
}
