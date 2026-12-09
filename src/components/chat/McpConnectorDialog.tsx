import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Check, ChevronDown, Loader2, Plus, X } from "lucide-react";
import { newId, type McpServer } from "@/lib/chatPrefs";
import { probe, redirectUri, type ProbeResult } from "@/lib/mcpOauth";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Neuer Connector; bei authMode "now" startet der Aufrufer danach sofort den Login. */
  onAdd: (s: McpServer) => void;
  /** Name und Adresse vorausfüllen (z. B. aus dem Connector-Verzeichnis). */
  initial?: { name: string; url: string } | null;
};

type AuthMode = "now" | "ondemand" | "none";
type ClientMode = "cimd" | "dcr" | "custom";
type Opt<T extends string> = { value: T; title: string; desc: string };
const AUTH: Opt<"now" | "ondemand" | "none">[] = [
  { value: "now", title: "Jetzt anmelden", desc: "Jeder Benutzer meldet sich über den OAuth-Flow des Servers an, bevor er Tools oder Ressourcen verwenden kann." },
  { value: "ondemand", title: "Bei Bedarf anmelden", desc: "Mythos verbindet sich zunächst ohne Anmeldedaten und fordert zur Anmeldung auf, wenn der Server dies verlangt. Wähle dies für Server, die einige Tools auch ohne Konto anbieten." },
  { value: "none", title: "Keine Anmeldung", desc: "Wähle diese Option für Server mit offenem Zugriff oder für Server, die einen API-Schlüssel statt OAuth verwenden." },
];
const CLIENT: Opt<"cimd" | "dcr" | "custom">[] = [
  { value: "cimd", title: "Mythos' veröffentlichte Identität verwenden", desc: "Der Server liest Mythos' Client-Details von einer öffentlichen URL (CIMD). Keine Einrichtung erforderlich, aber der Server muss dies unterstützen." },
  { value: "dcr", title: "Automatisch registrieren", desc: "Mythos registriert OAuth-Clients beim Server, wenn Benutzer sich verbinden (DCR). Funktioniert mit den meisten Servern, erstellt jedoch viele Client-Registrierungen auf stark frequentierten Servern." },
  { value: "custom", title: "Eigenen OAuth-Client verwenden", desc: "Gib eine Client-ID ein, die du selbst beim Server registriert hast. Lass das Secret leer, es sei denn, dein Autorisierungsserver erfordert eines." },
];

function Options<T extends string>({ opts, value, onChange, found }: { opts: Opt<T>[]; value: T; onChange: (v: T) => void; found?: T }) {
  return (
    <RadioGroup value={value} onValueChange={(v) => onChange(v as T)} className="gap-3">
      {opts.map(o => (
        <label key={o.value} className="flex gap-3 cursor-pointer">
          <RadioGroupItem value={o.value} className="mt-0.5" />
          <div>
            <div className="text-sm font-medium flex items-center gap-2">
              {o.title}
              {found === o.value && <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">Erkannt</span>}
            </div>
            <div className="text-xs text-muted-foreground">{o.desc}</div>
          </div>
        </label>
      ))}
    </RadioGroup>
  );
}
// Feste Typen statt <Options<…>> im JSX: diese Schreibweise versteht der SWC-Compiler im Dev-Server nicht.
const AuthOptions = Options<AuthMode>;
const ClientOptions = Options<ClientMode>;

const WARN = "Verbinde nur Server von Anbietern, denen du vertraust. Mythos kann nicht prüfen, was ihre Werkzeuge tun.";

/** Eigenen Connector hinzufügen: Name und Adresse reichen, Anmeldung und Client erkennt Mythos selbst. */
export default function McpConnectorDialog({ open, onOpenChange, onAdd, initial }: Props) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [probing, setProbing] = useState(false);
  const [err, setErr] = useState("");
  const [found, setFound] = useState<(ProbeResult & { url: string }) | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>("now");
  const [clientMode, setClientMode] = useState<ClientMode>("dcr");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [headers, setHeaders] = useState<{ k: string; v: string }[]>([]);
  const [advanced, setAdvanced] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? ""); setUrl(initial?.url ?? ""); setErr(""); setFound(null); setProbing(false);
    setClientId(""); setClientSecret(""); setApiKey(""); setHeaders([]); setAdvanced(false);
  }, [open, initial]);

  const u = url.trim();
  const valid = /^https:\/\/[^\s/]+\.[^\s]+/i.test(u);
  // Server schon beim Tippen prüfen: Dann weiß der Knopf sofort, ob er das Anmeldefenster öffnen muss
  // (Popups gehen nur direkt im Klick auf).
  useEffect(() => {
    if (!open || !valid || found?.url === u) return;
    let dead = false;
    const t = setTimeout(async () => {
      setProbing(true); setErr("");
      try { const r = await probe(u); if (!dead) { setFound({ ...r, url: u }); setAuthMode(r.auth); setClientMode(r.client); } }
      catch (e) { if (!dead) { setFound(null); setErr(e instanceof Error ? e.message : "Server nicht erreichbar"); } }
      finally { if (!dead) setProbing(false); }
    }, 600);
    return () => { dead = true; clearTimeout(t); };
  }, [u, valid, open]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = () => {
    if (!valid) { setErr("Bitte eine HTTPS-Adresse angeben, z. B. https://mcp.example.com/mcp"); return; }
    const key = apiKey.trim();
    // Noch nicht geprüft: erst ohne Anmeldung versuchen, bei Bedarf erscheint „Anmelden“.
    const mode: AuthMode = key ? "none" : found?.url === u || advanced ? authMode : "ondemand";
    if (mode !== "none" && clientMode === "custom" && !clientId.trim()) { setAdvanced(true); setErr("Dieser Server braucht eine eigene Client-ID (unter „Erweitert“)."); return; }
    const hs = headers.filter(h => h.k.trim() && h.v.trim());
    onAdd({
      id: newId(), name: name.trim() || new URL(u).hostname.replace(/^mcp\./, ""), url: u, enabled: true,
      authMode: mode, clientMode,
      auth: key ? (/^(bearer|token|basic)\s/i.test(key) ? key : "Bearer " + key) : undefined,
      clientId: clientMode === "custom" ? clientId.trim() : undefined,
      clientSecret: clientMode === "custom" ? clientSecret.trim() || undefined : undefined,
      headers: hs.length ? Object.fromEntries(hs.map(h => [h.k.trim(), h.v.trim()])) : undefined,
    });
  };

  const hint = probing ? <span className="inline-flex items-center gap-1.5"><Loader2 className="h-3 w-3 animate-spin" />Server wird geprüft …</span>
    : found?.url === u ? <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400"><Check className="h-3 w-3" />{found.auth === "now" ? "Gefunden. Beim Verbinden meldest du dich beim Anbieter an." : found.oauth ? "Gefunden. Anmeldung ist möglich, aber nicht nötig." : "Gefunden. Keine Anmeldung nötig."}</span>
    : "Die HTTPS-Adresse des MCP-Servers, z. B. https://mcp.example.com/mcp";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-strong w-[calc(100vw-1.5rem)] max-w-lg max-h-[90vh] overflow-y-auto overflow-x-hidden">
        <DialogHeader><DialogTitle className="text-xl">Eigenen Connector hinzufügen</DialogTitle></DialogHeader>
        <form className="min-w-0 space-y-4" onSubmit={e => { e.preventDefault(); add(); }}>
          <div className="space-y-1">
            <Input placeholder="Adresse (https://…)" value={url} onChange={e => { setUrl(e.target.value); setErr(""); }} autoFocus={!initial?.url} aria-label="Server-Adresse" />
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
          <Input placeholder="Name (optional)" value={name} onChange={e => setName(e.target.value)} aria-label="Name" />

          <div className="border-t border-border pt-3">
            <button type="button" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" onClick={() => setAdvanced(a => !a)} aria-expanded={advanced}>
              <ChevronDown className={`h-4 w-4 transition-transform ${advanced ? "" : "-rotate-90"}`} /> Erweitert: API-Schlüssel, Anmeldung, Header
            </button>
            {advanced && (
              <div className="mt-4 space-y-5">
                <div className="space-y-1.5">
                  <div className="text-sm font-medium">API-Schlüssel</div>
                  <Input type="password" placeholder="Nur wenn der Anbieter einen Schlüssel statt Anmeldung nutzt" value={apiKey} onChange={e => setApiKey(e.target.value)} />
                </div>
                {!apiKey.trim() && (
                  <div className="space-y-3">
                    <div className="text-sm font-medium">Anmeldung</div>
                    <AuthOptions opts={AUTH} value={authMode} onChange={setAuthMode} found={found?.auth as AuthMode | undefined} />
                  </div>
                )}
                {!apiKey.trim() && authMode !== "none" && (
                  <div className="space-y-3">
                    <div className="text-sm font-medium">OAuth-Client</div>
                    <ClientOptions opts={CLIENT} value={clientMode} onChange={setClientMode} found={found?.oauth ? found.client as ClientMode : undefined} />
                    {clientMode === "custom" && (
                      <div className="space-y-2 pl-7">
                        <Input placeholder="Client-ID" value={clientId} onChange={e => setClientId(e.target.value)} />
                        <Input placeholder="Client-Secret (optional)" type="password" value={clientSecret} onChange={e => setClientSecret(e.target.value)} />
                        <p className="break-all text-[11px] text-muted-foreground">Weiterleitungs-URL beim Anbieter eintragen: <span className="font-mono">{redirectUri()}</span></p>
                      </div>
                    )}
                  </div>
                )}
                <div className="space-y-2">
                  <div className="text-sm font-medium">Zusätzliche Header</div>
                  {headers.map((h, i) => (
                    <div key={i} className="flex min-w-0 gap-2">
                      <Input placeholder="Name" value={h.k} onChange={e => setHeaders(hs => hs.map((x, j) => j === i ? { ...x, k: e.target.value } : x))} />
                      <Input placeholder="Wert" type="password" value={h.v} onChange={e => setHeaders(hs => hs.map((x, j) => j === i ? { ...x, v: e.target.value } : x))} />
                      <Button type="button" variant="ghost" size="icon" className="shrink-0" onClick={() => setHeaders(hs => hs.filter((_, j) => j !== i))} aria-label="Header entfernen"><X className="h-4 w-4" /></Button>
                    </div>
                  ))}
                  {headers.length < 4 && (
                    <Button type="button" variant="secondary" size="sm" onClick={() => setHeaders(hs => [...hs, { k: "", v: "" }])}><Plus className="h-4 w-4 mr-1" /> Header hinzufügen</Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {err && <p className="text-xs text-destructive">{err}</p>}
          <p className="text-xs text-muted-foreground">{WARN} Verbindungen gelten für dein ganzes Mythos-Konto.</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>Abbrechen</Button>
            <Button type="submit" disabled={!valid}>Verbinden</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
