import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AudioLines, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

export default function VoiceAdmin() {
  const [key, setKey] = useState("");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const call = async (action: "status" | "save" | "remove") => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("voice-config", {
        body: { action, ...(action === "save" ? { value: key } : {}) },
      });
      if (error || data?.error) {
        let message = data?.error || "Stimmen-Einstellung konnte nicht gespeichert werden.";
        if (error?.context instanceof Response) {
          const detail = await error.context.json().catch(() => null);
          message = detail?.error || message;
        }
        throw new Error(message);
      }
      setConfigured(data.configured === true);
      if (action !== "status") {
        setKey("");
        toast.success(action === "save" ? "Fish-Audio-Schlüssel geprüft und gespeichert" : "Fish-Audio-Schlüssel entfernt");
      }
    } catch (error) { toast.error(error instanceof Error ? error.message : "Verbindung fehlgeschlagen."); }
    finally { setBusy(false); }
  };
  useEffect(() => { void call("status"); }, []);
  return (
    <section className="max-w-xl space-y-4">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><AudioLines className="h-5 w-5" />Mythos-Stimme (Fish Audio)</h2>
      <p className="text-sm text-muted-foreground">Natürliche Stimme zum Vorlesen und für den Sprachmodus in der iPhone-App (Modell s2.1-pro-free, kostenlos im Rahmen der Fair-Use-Grenzen). Ohne Schlüssel nutzt die App die iPhone-Stimme.</p>
      <p className="text-sm text-muted-foreground">Status: {configured === null ? "Wird geladen …" : configured ? "Schlüssel hinterlegt" : "Kein Schlüssel hinterlegt"}</p>
      <div className="space-y-2">
        <Label htmlFor="fish-key">Fish-Audio-Schlüssel</Label>
        <Input id="fish-key" type="password" autoComplete="new-password" value={key} onChange={e => setKey(e.target.value)} placeholder="API-Schlüssel von fish.audio" disabled={busy} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || !key.trim()} onClick={() => void call("save")}><Save className="mr-2 h-4 w-4" />{busy ? "Bitte warten …" : "Prüfen & speichern"}</Button>
        <Button variant="outline" disabled={busy || !configured} onClick={() => void call("remove")}><Trash2 className="mr-2 h-4 w-4" />Entfernen</Button>
        <Button asChild variant="link"><a href="https://fish.audio/app/api-keys" target="_blank" rel="noopener noreferrer">Schlüssel bei Fish Audio erstellen</a></Button>
      </div>
    </section>
  );
}