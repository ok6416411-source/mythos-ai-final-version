// Letzter Schritt bei Anbietern, die nur eine lokale Rückleitung (127.0.0.1) erlauben, z. B. Canva:
// Nach der Anmeldung zeigt das Fenster „Seite nicht erreichbar“. Dessen Adresse enthält den Code.
import { useState, useSyncExternalStore } from "react";
import { ClipboardPaste } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pastePromptStore } from "@/lib/mcpOauth";

export default function McpPastePrompt() {
  const prompt = useSyncExternalStore(pastePromptStore.subscribe, pastePromptStore.get, () => null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (text = value) => {
    if (!prompt || !text.trim()) return;
    const err = prompt.submit(text);
    setError(err);
    if (!err) setValue("");
  };

  const fromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setValue(text);
      submit(text);
    } catch {
      setError("Kein Zugriff auf die Zwischenablage. Bitte mit Strg+V einfügen.");
    }
  };

  return (
    <Dialog open={!!prompt} onOpenChange={(o) => { if (!o) { prompt?.cancel(); setValue(""); setError(null); } }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Anmeldung abschließen</DialogTitle>
          <DialogDescription>
            {prompt?.provider} erlaubt die Anmeldung nur über eine installierte App, nicht direkt über Websites.
          </DialogDescription>
        </DialogHeader>
        {prompt?.auto ? (
          <p className="rounded-xl border border-border bg-muted/40 p-3 text-sm">Melde dich im Fenster an und erlaube den Zugriff. Den Rest erledigt die Mythos-Erweiterung, das Fenster schließt sich von selbst.</p>
        ) : (<>
        <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm">
          <div className="font-medium">Am einfachsten: in der iPhone-App oder in Mythos Code verbinden</div>
          <p className="mt-0.5 text-muted-foreground">Dort klappt die Anmeldung mit einem Klick. Danach ist {prompt?.provider} automatisch auch hier verbunden, weil Connectoren an deinem Konto hängen.</p>
          <a href="/downloads" target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-block text-primary underline-offset-2 hover:underline">Apps und Browser-Erweiterung ansehen</a>
        </div>
        <div className="text-sm font-medium">Oder ohne App, in drei Schritten:</div>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>Im Anmeldefenster anmelden und den Zugriff erlauben.</li>
          <li>Danach zeigt das Fenster „Seite nicht erreichbar“. Das ist richtig so.</li>
          <li>Die Adresse oben im Fenster kopieren (beginnt mit <code className="text-foreground">http://127.0.0.1</code>) und hier einfügen.</li>
        </ol>
        <div className="space-y-2">
          <Input value={value} onChange={(e) => { setValue(e.target.value); setError(null); }} onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder="http://127.0.0.1:53682/mcp-callback?code=…" aria-label="Adresse aus dem Anmeldefenster" autoFocus />
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={fromClipboard}><ClipboardPaste className="mr-1 h-4 w-4" /> Aus Zwischenablage</Button>
            <Button size="sm" onClick={() => submit()} disabled={!value.trim()}>Verbinden</Button>
          </div>
        </div>
        </>)}
      </DialogContent>
    </Dialog>
  );
}
