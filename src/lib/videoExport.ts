/**
 * Video-Export: HTML-Animation → MP4 (1080p, mit Mythos-Stimme). Gerendert wird auf GitHub Actions
 * (Funktion render-video); hier nur Auftrag starten, Fortschritt zeigen und das fertige Video anbieten.
 */
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("render-video", { body });
  if (error || data?.error) {
    let message = data?.error || "Video-Export gerade nicht möglich.";
    if (error && "context" in error && error.context instanceof Response) {
      const detail = await error.context.json().catch(() => null);
      message = detail?.error || message;
    }
    throw new Error(message);
  }
  return data;
}

const fishVoice = () => {
  try { const v = (localStorage.getItem("mythos.voice.v2") || "").replace(/^cloud:/, ""); return /^[0-9a-f]{32}$/.test(v) ? v : undefined; } catch { return undefined; }
};

/** Video rendern lassen; zeigt den Fortschritt als Hinweis und bietet am Ende den Download an. */
export async function exportVideo(html: string, title: string, format?: "16:9" | "9:16" | "1:1") {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) { toast.error("Bitte anmelden, um Videos zu erstellen."); return; }
  const id = toast.loading("Video wird vorbereitet …", { description: "Mythos nimmt die Animation in 1080p auf – mit Stimme. Das dauert 1–3 Minuten." });
  try {
    const { id: job } = await call({ action: "start", html, title, format, voice: fishVoice() });
    const started = Date.now();
    for (;;) {
      await new Promise((r) => setTimeout(r, 4000));
      const s = await call({ action: "status", id: job });
      if (s.status === "done" && s.url) {
        toast.success("Video ist fertig", {
          id, duration: Infinity,
          description: `${title} · ${s.seconds ? Math.round(s.seconds) + " s · " : ""}MP4 (1080p)`,
          action: { label: "Herunterladen", onClick: () => { window.open(s.url, "_blank", "noopener"); } },
        });
        return s.url as string;
      }
      if (s.status === "error") throw new Error(s.error || "Rendern fehlgeschlagen");
      const p = Math.round((Number(s.progress) || 0) * 100);
      toast.loading(s.status === "queued" ? "Warte auf den Video-Renderer …" : `Video wird aufgenommen … ${p} %`, { id, description: "Du kannst weiterarbeiten – der Hinweis bleibt hier." });
      if (Date.now() - started > 25 * 60_000) throw new Error("Das dauert ungewöhnlich lange. Bitte später erneut versuchen.");
    }
  } catch (e) {
    toast.error("Video konnte nicht erstellt werden", { id, description: e instanceof Error ? e.message : String(e), duration: 10000 });
  }
}

/** Sieht der Inhalt wie eine Animation/Seite aus, die sich als Video lohnt? */
export const canExportVideo = (name: string, content: string) => /\.html?$/i.test(name) || /^\s*<!doctype html|<html\b/i.test(content);
