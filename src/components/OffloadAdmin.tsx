import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Cloud, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

export default function OffloadAdmin() {
  const [key, setKey] = useState("");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const call = async (action: "status" | "save" | "remove") => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("offload-config", {
        body: { action, ...(action === "save" ? { value: key } : {}) },
      });
      if (error || data?.error) {
        let message = data?.error || "Offload-Einstellung konnte nicht gespeichert werden.";
        if (error?.context instanceof Response) {
          const detail = await error.context.json().catch(() => null);
          message = detail?.error || message;
        }
        throw new Error(message);
      }
      setConfigured(data.configured === true);
      if (action !== "status") {
        setKey("");
        toast.success(action === "save" ? "Offload-Schlüssel geprüft und gespeichert" : "Offload-Schlüssel entfernt");
      }
    } catch (error) { toast.error(error instanceof Error ? error.message : "Verbindung fehlgeschlagen."); }
    finally { setBusy(false); }
  };
  useEffect(() => { void call("status"); }, []);
  return (
    <section className="max-w-xl space-y-4">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><Cloud className="h-5 w-5" />Offload Cloud</h2>
      <p className="text-sm text-muted-foreground">Status: {configured === null ? "Wird geladen …" : configured ? "Schlüssel hinterlegt" : "Kein Schlüssel hinterlegt"}</p>
      <div className="space-y-2">
        <Label htmlFor="offload-key">Offload-Schlüssel</Label>
        <Input id="offload-key" type="password" autoComplete="new-password" value={key} onChange={e => setKey(e.target.value)} placeholder="ofk_…" disabled={busy} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || !key.trim()} onClick={() => void call("save")}><Save className="mr-2 h-4 w-4" />{busy ? "Bitte warten …" : "Prüfen & speichern"}</Button>
        <Button variant="outline" disabled={busy || !configured} onClick={() => void call("remove")}><Trash2 className="mr-2 h-4 w-4" />Entfernen</Button>
        <Button asChild variant="link"><a href="https://ok6416411-source.github.io/offload-mcp/" target="_blank" rel="noopener noreferrer">Offload-Dashboard</a></Button>
      </div>
    </section>
  );
}