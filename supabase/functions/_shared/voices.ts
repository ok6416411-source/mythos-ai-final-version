// Stimmen für Vorlesen und Sprachmodus (Fish Audio). Die IDs sind öffentliche deutsche Stimmen-Modelle;
// der Schlüssel liegt nur im Backend (app_secrets FISH_AUDIO_KEY oder Umgebungsvariable).
export const FISH_TTS_URL = "https://api.fish.audio/v1/tts";
// Beide kostenlos. s2.1 liefert den ersten Ton nach etwa 0,3 s; bei s3 wartet man in der Gratis-Warteschlange rund 30 s.
export const FISH_MODELS = ["s2.1-pro-free", "s3-pro-free"];

export const VOICES: Record<string, { name: string; note: string }> = {
  "90042f762dbf49baa2e7776d011eee6b": { name: "Jonas", note: "ruhig, klar – Erzähler" },
  "c5b66a80d90749fc914c714e793d1a2f": { name: "Katrin", note: "sanft, im Gespräch" },
  "d83fade735f4447698a08986de772c82": { name: "Max", note: "tief, gelassen" },
  "693f341f13af4242947e174a58b3baaa": { name: "Lena", note: "sachlich, freundlich" },
  "88b18e0d81474a0ca08e2ea6f9df5ff4": { name: "Mia", note: "hell, lebendig" },
};
export const DEFAULT_VOICE = "90042f762dbf49baa2e7776d011eee6b";

// Englische Gegenstücke (gleicher Charakter): Englische Texte klingen damit ohne deutschen Akzent.
// Alle anderen Sprachen spricht die gewählte Stimme selbst (S3 kann sprachübergreifend sprechen).
export const ENGLISH_VOICE: Record<string, { id: string; name: string }> = {
  "90042f762dbf49baa2e7776d011eee6b": { id: "bf322df2096a46f18c579d0baa36f41d", name: "Adrian" },
  "c5b66a80d90749fc914c714e793d1a2f": { id: "933563129e564b19a115bedd57b7406a", name: "Sarah" },
  "d83fade735f4447698a08986de772c82": { id: "536d3a5e000945adb7038665781a4aca", name: "Ethan" },
  "693f341f13af4242947e174a58b3baaa": { id: "b347db033a6549378b48d00acb0d06cd", name: "Selene" },
  "88b18e0d81474a0ca08e2ea6f9df5ff4": { id: "85d6a6c915f545b399b0bfb358244fb9", name: "Ezzy" },
};

/** Sprache grob erkennen, wenn der Client keine schickt (Website, Mythos Code). */
export function guessLanguage(text: string): string | undefined {
  const words = text.toLowerCase().match(/[a-zäöüß']+/g) ?? [];
  if (!words.length) return undefined;
  const en = new Set(["the", "and", "is", "are", "you", "to", "of", "it", "this", "that", "with", "for", "what", "your", "can", "i'm", "it's", "have", "be", "not"]);
  const de = new Set(["der", "die", "das", "und", "ist", "nicht", "ich", "du", "ein", "eine", "mit", "für", "auf", "sie", "es", "zu", "den", "dem", "wie", "auch"]);
  let e = 0, d = 0;
  for (const w of words) { if (en.has(w)) e++; if (de.has(w)) d++; }
  if (e >= 2 && e > d * 2) return "en";
  if (d >= 2 && d >= e) return "de";
  return undefined;
}

let cachedKey: { value: string | null; at: number } | null = null;

// Schlüssel 60 s im Speicher halten: beim Live-Vorlesen kommt pro Satz eine Anfrage, das spart je eine Datenbankabfrage.
// deno-lint-ignore no-explicit-any
export async function fishKey(db: any): Promise<string | null> {
  const env = Deno.env.get("FISH_AUDIO_KEY");
  if (env) return env;
  if (cachedKey && Date.now() - cachedKey.at < 60_000) return cachedKey.value;
  const { data } = await db.from("app_secrets").select("value").eq("name", "FISH_AUDIO_KEY").maybeSingle();
  cachedKey = { value: (data?.value as string | undefined) || null, at: Date.now() };
  return cachedKey.value;
}
