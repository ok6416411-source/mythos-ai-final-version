import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Clapperboard, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

/** Admin: GitHub-Zugang für den Video-Renderer (Workflow render-video.yml). Token liegt nur in app_secrets. */
export default function VideoAdmin() {
  const [token, setToken] = useState("");
  const [repo, setRepo] = useState("");
  const [state, setState] = useState<{ configured: boolean; repo: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const call = async (action: "config-status" | "config-save" | "config-remove") => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("render-video", {
        body: { action, ...(action === "config-save" ? { token, repo: repo.trim() || undefined } : {}) },
      });
      if (error || data?.error) {
        let message = data?.error || "Einstellung konnte nicht gespeichert werden.";
        if (error && "context" in error && error.context instanceof Response) {
          const detail = await error.context.json().catch(() => null);
          message = detail?.error || message;
        }
        throw new Error(message);
      }
      setState({ configured: data.configured === true, repo: data.repo });
      if (action !== "config-status") {
        setToken("");
        toast.success(action === "config-save" ? "GitHub-Zugang geprüft und gespeichert" : "GitHub-Zugang entfernt");
      }
    } catch (error) { toast.error(error instanceof Error ? error.message : "Verbindung fehlgeschlagen."); }
    finally { setBusy(false); }
  };
  useEffect(() => { void call("config-status"); }, []);
  return (
    <section className="max-w-xl space-y-4">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><Clapperboard className="h-5 w-5" />Video-Export (MP4)</h2>
      <p className="text-sm text-muted-foreground">Animationen von Mythos werden auf GitHub Actions als MP4 aufgenommen (1080p, 30 fps, mit Mythos-Stimme). Dafür braucht der Server einen GitHub-Token mit Zugriff auf das Repo, in dem der Workflow „Mythos Video rendern“ liegt.</p>
      <p className="text-sm text-muted-foreground">Status: {state === null ? "Wird geladen …" : state.configured ? `Eingerichtet (${state.repo})` : "Nicht eingerichtet"}</p>
      <div className="space-y-2">
        <Label htmlFor="gh-token">GitHub-Token (Fine-grained, Recht „Actions: Read and write“ für das Repo)</Label>
        <Input id="gh-token" type="password" autoComplete="new-password" value={token} onChange={e => setToken(e.target.value)} placeholder="github_pat_…" disabled={busy} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="gh-repo">Repo (optional)</Label>
        <Input id="gh-repo" value={repo} onChange={e => setRepo(e.target.value)} placeholder={state?.repo || "besitzer/repo"} disabled={busy} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || !token.trim()} onClick={() => void call("config-save")}><Save className="mr-2 h-4 w-4" />{busy ? "Bitte warten …" : "Prüfen & speichern"}</Button>
        <Button variant="outline" disabled={busy || !state?.configured} onClick={() => void call("config-remove")}><Trash2 className="mr-2 h-4 w-4" />Entfernen</Button>
        <Button asChild variant="link"><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">Token bei GitHub erstellen</a></Button>
      </div>
    </section>
  );
}
