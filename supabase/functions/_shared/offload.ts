export const OFFLOAD_BASE = "https://hwxrfawfnyigtsheemol.supabase.co/functions/v1/offload-cloud/v1";

// Preserve identity, tools, messages and usage; only map the provider model.
export function offloadBody(body: Record<string, unknown>) {
  const out: Record<string, unknown> = { ...body, model: "auto" };
  for (const name of Object.keys(out)) {
    if (name.startsWith("mythos_")) delete out[name];
  }
  return out;
}

/** Offload zuerst mit Groq (schnellster Anbieter), kurz danach „auto“ (alle Anbieter mit Ausweich-Logik).
 *  Mit Bildern/Audio nur „auto“, weil Groq die nicht sicher kann. */
export function offloadModels(body: Record<string, unknown>): string[] {
  const msgs = Array.isArray(body.messages) ? body.messages as Array<Record<string, unknown>> : [];
  const media = msgs.some((m) => Array.isArray(m?.content) && (m.content as Array<Record<string, unknown>>).some((c) => c && c.type !== "text"));
  return media ? ["auto"] : ["groq", "auto"];
}
/** So lange bekommt Groq allein, bevor „auto“ dazustartet. */
export const OFFLOAD_HEDGE_MS = 1_500;
/** So lange hat Offload Vorrang; liefert es bis dahin kein erstes Wort, starten die anderen Anbieter dazu. */
export const OFFLOAD_GRACE_MS = 4_000;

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