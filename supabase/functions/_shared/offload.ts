export const OFFLOAD_BASE = "https://hwxrfawfnyigtsheemol.supabase.co/functions/v1/offload-cloud/v1";

// Preserve identity, tools, messages and usage; only map the provider model.
export function offloadBody(body: Record<string, unknown>) {
  const out: Record<string, unknown> = { ...body, model: "auto" };
  for (const name of Object.keys(out)) {
    if (name.startsWith("mythos_")) delete out[name];
  }
  return out;
}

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