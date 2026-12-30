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
      <MoreProviders />
    </section>
  );
}

type Slot = { id: string; name: string; configured: boolean };
/** Wo es den Schlüssel gibt und was der Zugang bringt (Stand Dezember 2026). */
const ABOUT: Record<string, { url: string; text: string }> = {
  openrouter: { url: "https://openrouter.ai/settings/keys", text: "Starke Gratis-Modelle wie GLM 5.3. 50 Anfragen am Tag, mit einmalig 10 $ Guthaben 1000 am Tag." },
  zai: { url: "https://z.ai/manage-apikey/apikey-list", text: "GLM 4.7 Flash ist dauerhaft gratis." },
  gemini: { url: "https://aistudio.google.com/apikey", text: "Versteht auch Bilder und sehr lange Texte." },
  gemini2: { url: "https://aistudio.google.com/apikey", text: "Zweiter Schlüssel für den Fall, dass der erste voll ist." },
  nvidia: { url: "https://build.nvidia.com/settings/api-keys", text: "Nemotron, Kimi und Qwen zum Testen gratis." },
  groq: { url: "https://console.groq.com/keys", text: "Sehr schnell, aber nur 100 Anfragen am Tag je Modell." },
  cerebras: { url: "https://cloud.cerebras.ai", text: "Sehr schnell, gratis nur 30 Tage zum Testen." },
  mistral: { url: "https://console.mistral.ai/api-keys", text: "Nur mit bezahltem Zugang." },
};

/** Weitere KI-Anbieter als Reserve: je mehr unabhängige Zugänge, desto seltener fällt Mythos aus. */
function MoreProviders() {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [old, setOld] = useState(false);
  const [open, setOpen] = useState("");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const call = async (body: Record<string, string>) => {
    const { data, error } = await supabase.functions.invoke("offload-config", { body });
    if (error || data?.error) {
      const detail = error?.context instanceof Response ? await error.context.json().catch(() => null) : null;
      throw new Error(data?.error || detail?.error || "Verbindung fehlgeschlagen.");
    }
    return data;
  };
  const load = () => call({ action: "providers" }).then((d) => setSlots(d.providers ?? [])).catch(() => setOld(true));
  useEffect(() => { void load(); }, []);
  const act = async (action: "provider-save" | "provider-remove", id: string) => {
    setBusy(true);
    try {
      await call({ action, id, ...(action === "provider-save" ? { value } : {}) });
      setValue(""); setOpen("");
      toast.success(action === "provider-save" ? "Schlüssel geprüft und gespeichert" : "Schlüssel entfernt");
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Verbindung fehlgeschlagen."); }
    finally { setBusy(false); }
  };
  const list = slots ? [...slots].sort((a, b) => Object.keys(ABOUT).indexOf(a.id) - Object.keys(ABOUT).indexOf(b.id)) : [];
  return (
    <div className="space-y-3 border-t pt-5">
      <h3 className="font-semibold">Weitere Anbieter</h3>
      <p className="text-sm text-muted-foreground">Fällt Offload aus, fragt Mythos von selbst diese Anbieter. Je mehr eingetragen sind, desto seltener bleibt eine Antwort aus.</p>
      {old && <p className="text-sm text-muted-foreground">Dieser Bereich braucht die neuen Server-Funktionen. Bitte „offload-config“ auf dem Mythos-Server neu bereitstellen.</p>}
      <ul className="divide-y rounded-xl border empty:hidden">
        {list.map((s) => (
          <li key={s.id} className="space-y-2 p-3">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{s.name}{s.configured && <span className="ml-2 text-xs font-normal text-muted-foreground">✓ eingetragen</span>}</div>
                <div className="text-xs text-muted-foreground">{ABOUT[s.id]?.text}</div>
              </div>
              {s.configured && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act("provider-remove", s.id)} aria-label={`${s.name} entfernen`}><Trash2 className="h-4 w-4" /></Button>}
              <Button size="sm" variant="outline" disabled={busy} onClick={() => { setOpen(open === s.id ? "" : s.id); setValue(""); }}>{s.configured ? "Ersetzen" : "Eintragen"}</Button>
            </div>
            {open === s.id && (
              <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void act("provider-save", s.id); }}>
                <Input type="password" autoComplete="new-password" aria-label={`Schlüssel für ${s.name}`} className="min-w-[12rem] flex-1" value={value} onChange={(e) => setValue(e.target.value)} placeholder="API-Schlüssel" disabled={busy} />
                <Button type="submit" size="sm" disabled={busy || !value.trim()}>{busy ? "Prüft …" : "Speichern"}</Button>
                {ABOUT[s.id] && <a className="text-xs underline text-muted-foreground" href={ABOUT[s.id].url} target="_blank" rel="noopener noreferrer">Schlüssel holen</a>}
              </form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}