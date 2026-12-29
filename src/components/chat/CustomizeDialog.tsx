import { useEffect, useState } from "react";
import { CONNECTOR_CATALOG, catalogIdFor } from "@/lib/connectorCatalog";
import ConnectorLogo from "@/components/chat/ConnectorLogo";
import McpPastePrompt from "@/components/chat/McpPastePrompt";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Brain, Drama, KeyRound, LogOut, MoreHorizontal, Plus, RefreshCw, Store, Trash2, Puzzle } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { syncConnectorsNow } from "@/lib/connectorSync";
import { toast } from "sonner";
import {
  getInstructions, getMcpServers, setInstructions, setMcpServers, type McpServer,
} from "@/lib/chatPrefs";
import { listTools } from "@/lib/mcpClient";
import { login, openLoginPopup } from "@/lib/mcpOauth";
import McpConnectorDialog from "@/components/chat/McpConnectorDialog";
import SkillsPanel from "@/components/chat/SkillsPanel";
import ConnectorStore from "@/components/chat/ConnectorStore";

type Props = { open: boolean; onOpenChange: (o: boolean) => void; /** Beim Öffnen gleich das Connector-Verzeichnis zeigen. */ openStore?: boolean; /** Suchwort für das Verzeichnis. */ storeQuery?: string; /** Reiter, mit dem der Dialog aufgeht. */ tab?: "connectors" | "skills" };

/** "Anpassungen" wie bei Claude: Connectoren (MCP), eigene Anweisungen, Personas & Erinnerungen. */
export default function CustomizeDialog({ open, onOpenChange, openStore, storeQuery, tab = "connectors" }: Props) {
  const nav = useNavigate();
  const [servers, setServers] = useState<McpServer[]>([]);
  const [tools, setTools] = useState<Record<string, string[] | "err" | "auth" | "load">>({});
  const [adding, setAdding] = useState(false);
  const [store, setStore] = useState(false);
  const [prefill, setPrefill] = useState<{ name: string; url: string } | null>(null);
  const [instr, setInstr] = useState("");

  useEffect(() => {
    if (!open) return;
    setServers(getMcpServers());
    setInstr(getInstructions());
    if (openStore) setStore(true);
    // Erst mit dem Konto abgleichen (z. B. in Mythos Code verbunden), dann den Zustand jedes Connectors prüfen.
    syncConnectorsNow().then(() => {
      const list = getMcpServers();
      setServers(list);
      list.filter(s => s.enabled).forEach(s => { test(s, true); });
    });
  }, [open, openStore]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (next: McpServer[]) => { setServers(next); setMcpServers(next); };
  // Token-Erneuerung schreibt direkt in den Speicher – Liste danach neu lesen.
  const reload = () => setServers(getMcpServers());

  const test = async (s: McpServer, quiet = false) => {
    setTools(t => ({ ...t, [s.id]: "load" }));
    try {
      const list = await listTools(s);
      setTools(t => ({ ...t, [s.id]: list.map(x => x.name) }));
    } catch (e) {
      const auth = !!(e as { auth?: boolean })?.auth;
      setTools(t => ({ ...t, [s.id]: auth ? "auth" : "err" }));
      if (!auth && !quiet) toast.error(`${s.name}: ${e instanceof Error ? e.message : "nicht erreichbar"}`);
    }
    reload();
  };

  /** OAuth-Login im Popup; das Popup muss direkt im Klick geöffnet werden. */
  const signIn = (s: McpServer) => {
    const popup = openLoginPopup();
    setTools(t => ({ ...t, [s.id]: "load" }));
    login(s, popup).then(oauth => {
      const next = getMcpServers().map(x => x.id === s.id ? { ...x, oauth } : x);
      save(next);
      toast.success(`${s.name} verbunden`);
      test({ ...s, oauth });
    }).catch(e => {
      setTools(t => ({ ...t, [s.id]: "auth" }));
      toast.error(`${s.name}: ${e instanceof Error ? e.message : "Anmeldung fehlgeschlagen"}`);
    });
  };
  const signOut = (s: McpServer) => {
    save(servers.map(x => x.id === s.id ? { ...x, oauth: undefined } : x));
    setTools(t => ({ ...t, [s.id]: "auth" }));
  };

  const add = (s: McpServer) => {
    const next = [...servers, s];
    save(next);
    setAdding(false);
    if (s.authMode === "now") signIn(s); else test(s);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-strong w-[calc(100vw-1.5rem)] max-w-xl max-h-[85vh] overflow-y-auto overflow-x-hidden">
        <DialogHeader><DialogTitle>Anpassungen</DialogTitle></DialogHeader>
        <Tabs key={tab} defaultValue={tab} className="min-w-0">
          <TabsList className="grid grid-cols-4 w-full">
            <TabsTrigger value="connectors">Connectoren</TabsTrigger>
            <TabsTrigger value="skills">Skills</TabsTrigger>
            <TabsTrigger value="instructions">Anweisungen</TabsTrigger>
            <TabsTrigger value="more">Mehr</TabsTrigger>
          </TabsList>

          <TabsContent value="connectors" className="min-w-0 space-y-3 pt-2">
            <p className="text-xs text-muted-foreground">
              Verbinde Mythos mit deinen Apps, etwa Notion, GitHub oder Canva. Mythos nutzt sie dann selbst im Chat. Verbindungen gelten für dein ganzes Konto, auch in Mythos Code.
            </p>
            {servers.length === 0 && (
              <div className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                Noch keine Connectoren verbunden.
                <span className="mt-1 block text-xs">Im Verzeichnis findest du {CONNECTOR_CATALOG.length} geprüfte, einige gehen ganz ohne Konto.</span>
              </div>
            )}
            {servers.length > 0 && (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {servers.map(s => {
                  const t = tools[s.id];
                  const canLogin = s.authMode !== "none" && !s.auth;
                  const needsLogin = canLogin && (t === "auth" || (!s.oauth && s.authMode === "now"));
                  const status = !s.enabled ? { text: "Aus", cls: "text-muted-foreground" }
                    : t === "load" ? { text: "Wird geprüft …", cls: "text-muted-foreground" }
                    : needsLogin ? { text: "Anmeldung nötig", cls: "text-amber-600 dark:text-amber-300" }
                    : t === "err" ? { text: "Nicht erreichbar", cls: "text-red-600 dark:text-red-400" }
                    : Array.isArray(t) ? { text: `Verbunden · ${t.length} Werkzeuge`, cls: "text-emerald-600 dark:text-emerald-400" }
                    : { text: s.oauth || s.auth ? "Verbunden" : "Bereit", cls: "text-muted-foreground" };
                  return (
                    <li key={s.id} className="flex min-w-0 items-center gap-3 p-3">
                      <ConnectorLogo id={catalogIdFor(s.url)} name={s.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{s.name}</div>
                        <div className={`truncate text-xs ${status.cls}`} title={Array.isArray(t) ? t.join(", ") : undefined}>{status.text}</div>
                      </div>
                      {needsLogin && s.enabled && (
                        <Button size="sm" className="h-8 shrink-0" onClick={() => signIn(s)}><KeyRound className="mr-1 h-3.5 w-3.5" />Anmelden</Button>
                      )}
                      <Switch className="shrink-0" checked={s.enabled} aria-label={`${s.name} ein/aus`} onCheckedChange={(v) => { save(servers.map(x => x.id === s.id ? { ...x, enabled: v } : x)); if (v) test({ ...s, enabled: v }, true); }} />
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`${s.name}: weitere Aktionen`}><MoreHorizontal className="h-4 w-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem onClick={() => test(s)}><RefreshCw className="mr-2 h-4 w-4" />Neu prüfen</DropdownMenuItem>
                          {canLogin && (s.oauth
                            ? <DropdownMenuItem onClick={() => signOut(s)}><LogOut className="mr-2 h-4 w-4" />Abmelden</DropdownMenuItem>
                            : <DropdownMenuItem onClick={() => signIn(s)}><KeyRound className="mr-2 h-4 w-4" />Anmelden</DropdownMenuItem>)}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-red-600 focus:text-red-600 dark:text-red-400" onClick={() => { if (confirm(`${s.name} entfernen? Das gilt für alle deine Geräte.`)) save(servers.filter(x => x.id !== s.id)); }}>
                            <Trash2 className="mr-2 h-4 w-4" />Entfernen
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <Button size="sm" className="w-full" onClick={() => setStore(true)}><Store className="h-4 w-4 mr-1" /> Connector-Verzeichnis</Button>
              <Button size="sm" variant="secondary" className="w-full" onClick={() => { setPrefill(null); setAdding(true); }}><Plus className="h-4 w-4 mr-1" /> Eigenen hinzufügen</Button>
            </div>
          </TabsContent>

          <TabsContent value="skills" className="min-w-0 pt-2"><SkillsPanel /></TabsContent>

          <TabsContent value="instructions" className="space-y-3 pt-2">
            <p className="text-xs text-muted-foreground">Was soll Mythos in jedem Chat über dich wissen oder beachten?</p>
            <Textarea rows={8} value={instr} onChange={e => setInstr(e.target.value)} placeholder="z. B. Antworte kurz. Ich programmiere mit TypeScript und React." />
            <Button size="sm" onClick={() => { setInstructions(instr.trim()); toast.success("Gespeichert"); }}>Speichern</Button>
          </TabsContent>

          <TabsContent value="more" className="grid gap-2 pt-2">
            {[
              { icon: Drama, label: "Personas", desc: "Eigene KI-Charaktere", to: "/personas" },
              { icon: Brain, label: "Erinnerungen", desc: "Was Mythos sich über dich merkt", to: "/memories" },
              { icon: Puzzle, label: "Browser-Erweiterung", desc: "Deinen echten Browser steuern (/browser)", to: "/browser" },
            ].map(x => (
              <button key={x.to} onClick={() => { onOpenChange(false); nav(x.to); }}
                className="flex items-center gap-3 rounded-xl border border-white/10 hover:bg-white/5 p-3 text-left">
                <x.icon className="h-4 w-4 text-primary" />
                <div><div className="text-sm font-medium">{x.label}</div><div className="text-xs text-muted-foreground">{x.desc}</div></div>
              </button>
            ))}
          </TabsContent>
        </Tabs>
      </DialogContent>
      <ConnectorStore open={store} query={storeQuery} onOpenChange={setStore} servers={servers}
        onAdd={(s) => { setStore(false); add(s); }}
        onCustom={(init) => { setStore(false); setPrefill(init); setAdding(true); }}
        onBlank={() => { setStore(false); setPrefill(null); setAdding(true); }} />
      <McpConnectorDialog open={adding} onOpenChange={setAdding} onAdd={add} initial={prefill} />
      <McpPastePrompt />
    </Dialog>
  );
}
