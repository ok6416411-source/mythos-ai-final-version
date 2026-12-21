// Fehler an den Admin-Bereich melden (Admin → Fehlerberichte): nur Fehlertext, Stelle im Code und Seite,
// nie Chat-Inhalte. Der Server entfernt zusätzlich E-Mails, Schlüssel und IDs.
import { supabase } from "@/integrations/supabase/client";

const sent = new Set<string>();
const IGNORE = /ResizeObserver loop|AbortError|aborted|Failed to fetch|Load failed|NetworkError|dynamically imported module|ChunkLoadError|extension:\/\//i;

export async function reportError(e: unknown, extra = "") {
  const err = e instanceof Error ? e : new Error(String(e ?? ""));
  const message = err.message.slice(0, 300);
  if (!message || IGNORE.test(message + (err.stack || "")) || sent.has(message) || sent.size >= 10 || import.meta.env.DEV) return;
  sent.add(message);
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    await supabase.functions.invoke("remote", { body: { kind: "error_report", client: "web", version: import.meta.env.MODE, route: location.pathname, message, stack: ((err.stack || "") + extra).slice(0, 1500) } });
  } catch { /* melden darf nie stören */ }
}
export function installErrorReports() {
  window.addEventListener("error", (e) => { if (e.error) void reportError(e.error); });
  window.addEventListener("unhandledrejection", (e) => void reportError(e.reason));
}
