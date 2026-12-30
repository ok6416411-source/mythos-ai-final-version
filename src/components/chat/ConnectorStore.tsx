import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Check, ExternalLink, KeyRound, Plus, Search } from "lucide-react";
import ConnectorLogo from "@/components/chat/ConnectorLogo";
import { newId, type McpServer } from "@/lib/chatPrefs";
import { GOOGLE_HINT, availableApps } from "@/lib/mcpOauth";
import { CONNECTOR_CATALOG, CONNECTOR_CATEGORIES, sameUrl, type CatalogEntry, type ConnectorCategory, type ConnectorMode } from "@/lib/connectorCatalog";
import { cn } from "@/lib/utils";


const MODE_LABEL: Record<ConnectorMode, string> = {
  oauth: "Anmeldung im Browser",
  open: "Ohne Konto nutzbar",
  token: "Mit Token",
  local: "Läuft auf deinem PC",
  manual: "Eigener OAuth-Client nötig",
};

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  servers: McpServer[];
  /** Neuer Connector (läuft direkt im Klick, damit das Anmelde-Fenster nicht blockiert wird). */
  onAdd: (s: McpServer) => void;
  /** Für Connectoren, die einen eigenen OAuth-Client brauchen: Prüfen-Dialog mit vorausgefüllten Daten. */
  onCustom: (initial: { name: string; url: string }) => void;
  /** „Eigenen Connector hinzufügen“ */
  onBlank: () => void;
  /** Gleich danach suchen, z. B. „Supabase“ aus einem Vorschlag. */
  query?: string;
};

/** Connector-Verzeichnis wie bei Claude/ChatGPT: Karten mit Suche, Kategorien und „Verbinden“. */
export default function ConnectorStore({ open, onOpenChange, servers, onAdd, onCustom, onBlank, query }: Props) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<ConnectorCategory | "Alle">("Alle");
  const [tokenFor, setTokenFor] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [err, setErr] = useState("");
  const [hintFor, setHintFor] = useState<string | null>(null);

  const [apps, setApps] = useState<string[]>([]);

  useEffect(() => { if (open) { setQ(query || ""); setCat("Alle"); setTokenFor(null); setToken(""); setErr(""); void availableApps().then(setApps); } }, [open, query]);
  /** Anbieter ohne Registrierung, für die ein Admin die Mythos-App freigeschaltet hat: ein Klick wie bei Claude. */
  const viaApp = (c: CatalogEntry) => !!c.app && apps.some(u => sameUrl(u, c.url));

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const hits = CONNECTOR_CATALOG.filter(c => (cat === "Alle" || c.category === cat) && (!s || c.name.toLowerCase().includes(s) || c.desc.toLowerCase().includes(s) || c.category.toLowerCase().includes(s)));
    // Beliebte zuerst, dann was mit einem Klick geht, dann der Rest (stabil sortiert).
    const rank = (c: CatalogEntry) => (c.featured ? 0 : 2) + (c.mode === "oauth" || c.mode === "open" || viaApp(c) ? 0 : 1);
    return hits.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map(x => x.c);
  }, [q, cat, apps]); // eslint-disable-line react-hooks/exhaustive-deps

  const connected = (c: CatalogEntry) => servers.some(s => sameUrl(s.url, c.url));

  const connect = (c: CatalogEntry) => {
    setErr("");
    if (viaApp(c)) { onAdd({ id: newId(), name: c.name, url: c.url, enabled: true, authMode: "now", clientMode: "app" }); return; }
    if (c.app === "google") { setHintFor(hintFor === c.id ? null : c.id); return; }
    if (c.mode === "manual") { onCustom({ name: c.name, url: c.url }); return; }
    if (c.mode === "token") { setTokenFor(tokenFor === c.id ? null : c.id); setToken(""); return; }
    if (c.mode === "open") { onAdd({ id: newId(), name: c.name, url: c.url, enabled: true, authMode: "none" }); return; }
    onAdd({ id: newId(), name: c.name, url: c.url, enabled: true, authMode: "now", clientMode: "dcr" });
  };
  const addToken = (c: CatalogEntry) => {
    const t = token.trim().replace(/^bearer\s+/i, "");
    if (t.length < 8) { setErr("Bitte das komplette Token einfügen."); return; }
    onAdd({ id: newId(), name: c.name, url: c.url, enabled: true, authMode: "none", headers: { Authorization: `Bearer ${t}` } });
    setTokenFor(null); setToken(""); setErr("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-strong max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="text-xl">Connector-Verzeichnis</DialogTitle></DialogHeader>
        <p className="-mt-2 text-sm text-muted-foreground">Verbinde Mythos mit deinen Apps. Danach kann die KI sie im Chat selbst benutzen. {CONNECTOR_CATALOG.length} Connectoren, Wetter und Websuche sind schon eingebaut.</p>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Connectoren suchen …" className="pl-9" aria-label="Connectoren suchen" />
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Kategorien">
          {(["Alle", ...CONNECTOR_CATEGORIES] as const).map(k => (
            <button key={k} type="button" role="tab" aria-selected={cat === k} onClick={() => setCat(k)}
              className={cn("rounded-full border px-3 py-1 text-xs transition-colors",
                cat === k ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground")}>
              {k}
            </button>
          ))}
        </div>

        {err && <p className="text-xs text-destructive">{err}</p>}

        <div className="grid gap-3 sm:grid-cols-2">
          {list.map(c => {
            const on = connected(c);
            return (
              <div key={c.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-card/60 p-3.5 backdrop-blur transition-colors hover:border-primary/50">
                <div className="flex items-start gap-3">
                  <ConnectorLogo id={c.id} name={c.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold">{c.name}</span>
                      <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">{c.category}</span>
                    </div>
                    <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{c.desc}</p>
                  </div>
                </div>

                {tokenFor === c.id && !on && (
                  <div className="space-y-2 rounded-xl bg-secondary/60 p-2.5">
                    <p className="text-[11px] text-muted-foreground">{c.tokenHint}. {c.tokenUrl && <a href={c.tokenUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 text-primary hover:underline">Token erstellen <ExternalLink className="h-3 w-3" /></a>}</p>
                    <Input type="password" value={token} onChange={e => setToken(e.target.value)} onKeyDown={e => e.key === "Enter" && addToken(c)} placeholder="Token einfügen" aria-label={`${c.name}-Token`} autoFocus />
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setTokenFor(null)}>Abbrechen</Button>
                      <Button size="sm" className="h-7 text-xs" onClick={() => addToken(c)}><KeyRound className="mr-1 h-3 w-3" /> Verbinden</Button>
                    </div>
                  </div>
                )}

                {hintFor === c.id && !on && <p className="rounded-xl bg-secondary/60 p-2.5 text-xs text-muted-foreground">{GOOGLE_HINT}</p>}

                <div className="mt-auto flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted-foreground">
                    {viaApp(c) ? "Anmeldung im Browser" : MODE_LABEL[c.mode]}
                  </span>
                  {c.mode === "local" ? (
                    <Button asChild size="sm" variant="secondary" className="h-8 rounded-full px-4 text-xs"><a href="/downloads">In Mythos Code verbinden</a></Button>
                  ) : on ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-3 py-1 text-xs font-medium text-primary"><Check className="h-3.5 w-3.5" /> Verbunden</span>
                  ) : (
                    <Button size="sm" className="h-8 rounded-full px-4 text-xs" onClick={() => connect(c)}>
                      {c.mode === "manual" && !viaApp(c) ? "Einrichten" : "Verbinden"}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {list.length === 0 && (
          <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Nichts gefunden. Du kannst jeden MCP-Server auch selbst eintragen.
          </div>
        )}

        <div className="flex items-center justify-between border-t border-border pt-3">
          <p className="text-[11px] text-muted-foreground">Verwende nur Connectoren von Anbietern, denen du vertraust.</p>
          <Button variant="secondary" size="sm" onClick={onBlank}><Plus className="mr-1 h-4 w-4" /> Eigenen Connector hinzufügen</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
