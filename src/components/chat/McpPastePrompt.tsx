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
            {prompt?.provider} lässt nur eine lokale Rückleitung zu. So geht es weiter:
          </DialogDescription>
        </DialogHeader>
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
      </DialogContent>
    </Dialog>
  );
}
