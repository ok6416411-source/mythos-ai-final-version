// Zusätzliche OpenAI-kompatible KI-Anbieter: Adresse, Schlüsselname, bevorzugte Modelle (ohne Deno-Abhängigkeit, damit testbar).
// Stand der Gratis-Zugänge am 29.12.2026 (offizielle Seiten): OpenRouter 50 Anfragen/Tag, ab einmalig 10 $ Guthaben 1000/Tag;
// Z.ai GLM-4.7-Flash gratis; Groq 100 Anfragen/Tag je Modell; Cerebras 30 Tage Test; Mistral-Gratis-Schlüssel ohne API (HTTP 402).
export type Provider = {
  id: "openrouter" | "zai" | "groq" | "cerebras" | "mistral";
  name: string;
  base: string;
  secret: string;
  /** Bevorzugte Modelle (Muster ohne feste Version, in Reihenfolge) – der Katalog wird live gelesen. */
  strong: RegExp[];
  fast: RegExp[];
  /** Ersatzliste, falls der Katalog nicht lesbar ist. */
  fallback: { strong: string[]; fast: string[] };
  /** Nur diese Modelle aus dem Katalog nehmen (OpenRouter und Z.ai: nur kostenlose). */
  allow?: RegExp;
  headers?: Record<string, string>;
  /** Darf bei schweren Aufgaben gleichauf mit Google/NVIDIA antworten (große, starke Modelle). */
  big?: boolean;
};

export const PROVIDERS: Provider[] = [
  {
    id: "openrouter", name: "OpenRouter", base: "https://openrouter.ai/api/v1", secret: "OPENROUTER_API_KEY", allow: /:free$/, big: true,
    strong: [/^z-ai\/glm-[5-9][\d.]*:free/i, /kimi-k[2-9]/i, /deepseek[^/]*(v[4-9]|r[1-9])/i, /nemotron-[3-9][^/]*ultra/i, /qwen[^/]*(coder|[4-9])/i, /gpt-oss-120b/i, /gemma-[4-9]-31b/i, /nemotron-[3-9][^/]*super/i],
    fast: [/nemotron-[3-9][^/]*lightning/i, /gemma-[4-9]-\d+b/i, /glm-[4-9][^/]*flash/i, /gpt-oss-20b/i, /mistral[^/]*small/i],
    fallback: { strong: ["z-ai/glm-5.3:free", "nvidia/nemotron-3-ultra-550b-a55b:free", "google/gemma-4-31b-it:free"], fast: ["nvidia/nemotron-3.5-lightning:free", "google/gemma-4-26b-a4b-it:free"] },
    headers: { "HTTP-Referer": "https://mythos-ai-final-versionolololo.lovable.app", "X-Title": "Mythos AI" },
  },
  {
    // Der Katalog von Z.ai nennt keine Preise, deshalb nur die offiziell kostenlosen Modelle.
    id: "zai", name: "Z.ai", base: "https://api.z.ai/api/paas/v4", secret: "ZAI_API_KEY", allow: /^glm-4\.(7|5)-flash$/i,
    strong: [/^glm-4\.7-flash$/i, /^glm-4\.5-flash$/i], fast: [/^glm-4\.7-flash$/i, /^glm-4\.5-flash$/i],
    fallback: { strong: ["glm-4.7-flash", "glm-4.5-flash"], fast: ["glm-4.7-flash", "glm-4.5-flash"] },
  },
  {
    id: "groq", name: "Groq", base: "https://api.groq.com/openai/v1", secret: "GROQ_API_KEY",
    strong: [/gpt-oss-120b/i, /kimi-k[2-9]/i, /qwen[^/]*[3-9]/i, /llama-[4-9]/i, /llama-3\.3-70b/i],
    fast: [/gpt-oss-20b/i, /qwen[^/]*[3-9]/i, /llama-3\.1-8b/i],
    fallback: { strong: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"], fast: ["openai/gpt-oss-20b", "qwen/qwen3.8-27b"] },
  },
  {
    id: "cerebras", name: "Cerebras", base: "https://api.cerebras.ai/v1", secret: "CEREBRAS_API_KEY",
    strong: [/gpt-oss-120b/i, /glm/i, /qwen-?[3-9]/i, /inkling-[2-9]/i, /llama-[4-9]/i],
    fast: [/qwen-?[3-9]/i, /inkling-[2-9]/i, /gpt-oss/i],
    fallback: { strong: ["gpt-oss-120b", "qwen-3.8-27b", "inkling-2-small"], fast: ["qwen-3.8-27b", "gpt-oss-120b"] },
  },
  {
    id: "mistral", name: "Mistral", base: "https://api.mistral.ai/v1", secret: "MISTRAL_API_KEY", big: true,
    strong: [/^mistral-large-latest$/i, /^mistral-medium-latest$/i, /^devstral[^/]*latest$/i], fast: [/^mistral-small-latest$/i, /^ministral[^/]*latest$/i],
    fallback: { strong: ["mistral-large-latest", "mistral-medium-latest"], fast: ["mistral-small-latest"] },
  },
];

/** Schlüssel, die der Admin-Bereich zusätzlich verwalten darf (Name in app_secrets → Prüfadresse). */
export const KEY_SLOTS: { id: string; name: string; secret: string; check: string; google?: boolean }[] = [
  ...PROVIDERS.map((p) => ({ id: p.id, name: p.name, secret: p.secret, check: p.id === "openrouter" ? `${p.base}/key` : `${p.base}/models` })),
  { id: "gemini", name: "Google Gemini", secret: "GOOGLE_AI_API_KEY", check: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", google: true },
  { id: "gemini2", name: "Google Gemini (zweiter Schlüssel)", secret: "GOOGLE_AI_API_KEY_BACKUP", check: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", google: true },
  { id: "nvidia", name: "NVIDIA", secret: "NVIDIA_API_KEY", check: "" },
];

const NOT_CHAT = /embed|whisper|tts|audio|vision-only|guard|rerank|moderation|image|transcrib|orpheus|content-safety/i;

/** Die besten Modelle des Anbieters für diese Stufe (höchstens drei). `ids` = Live-Katalog, leer = Ersatzliste. */
export function pickFrom(p: Provider, ids: string[], kind: "strong" | "fast"): string[] {
  const all = ids.filter((id) => !NOT_CHAT.test(id) && !id.startsWith("~") && (!p.allow || p.allow.test(id)));
  const pick = (res: RegExp[]) => { const out: string[] = []; for (const re of res) { const hit = all.find((id) => re.test(id) && !out.includes(id)); if (hit) out.push(hit); } return out; };
  const list = [...new Set([...pick(p[kind]), ...(kind === "fast" ? pick(p.strong) : pick(p.fast))])];
  return (list.length ? list : p.fallback[kind]).slice(0, 3);
}

/** Wie lange ein Modell nach einem Fehler Pause hat. Wiederholte 429 heißen meist „Tagesmenge leer“: Pause verdoppeln bis 20 Minuten. */
export function pauseFor(status: number, before = 0): number {
  if (status === 429) return Math.min(20 * 60_000, before ? before * 2 : 60_000);
  if (status === 402) return 60 * 60_000;
  if (status === 401 || status === 403) return 30 * 60_000;
  if (status === 404 || status === 400) return 6 * 3600_000;
  return 2 * 60_000;
}
