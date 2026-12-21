import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, Copy, ExternalLink, Save, Trash2 } from "lucide-react";
import ConnectorLogo from "@/components/chat/ConnectorLogo";
import { toast } from "sonner";

type AppRow = { id: string; name: string; console: string; configured: boolean; clientId: string; updated: string | null };

/** Was man beim Anbieter einstellt – kurz, damit man nicht in der Doku suchen muss. */
const HOWTO: Record<string, { logo: string; steps: string }> = {
  google: { logo: "gmail", steps: "Projekt anlegen → Gmail-, Calendar- und Drive-API aktivieren → OAuth-Zustimmungsbildschirm (Extern) → Anmeldedaten → OAuth-Client-ID „Webanwendung“ → Weiterleitungs-URI eintragen. Solange die App nicht von Google geprüft ist, unter „Testnutzer“ die Google-Konten eintragen (bis 100)." },
  slack: { logo: "slack", steps: "Create New App → From scratch → OAuth & Permissions → Redirect URL eintragen → unter „User Token Scopes“ search:read, chat:write, channels:history, users:read usw. → „Public Distribution“ aktivieren, damit andere Workspaces gehen. Client-ID und Secret stehen unter „Basic Information“." },
  github: { logo: "github", steps: "New OAuth App → Homepage = Website-Adresse → Authorization callback URL = Weiterleitungs-URI → Register → „Generate a new client secret“." },
  dropbox: { logo: "dropbox", steps: "Create app → Scoped access → Full Dropbox → Permissions: files.*, sharing.*, account_info.read anhaken → Settings: Redirect URI eintragen. App key = Client-ID, App secret = Secret." },
  asana: { logo: "asana", steps: "Create new app → OAuth → Redirect URL eintragen → Berechtigung „Full permissions (default)“ → Distribution: „Any workspace“." },
  hubspot: { logo: "hubspot", steps: "Developer-Konto → Apps → MCP Auth App bzw. App erstellen → Auth: Redirect-URL eintragen → Client-ID und Client-Secret kopieren." },
  box: { logo: "box", steps: "Create Platform App → Custom App → User Authentication (OAuth 2.0) → Configuration: Redirect URI eintragen, „Read and write all files“ → Client ID und Client Secret kopieren." },
};

async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("connector-app", { body });
  if (error || data?.error) {
    let message = data?.error || "Anfrage fehlgeschlagen.";
    if (error?.context instanceof Response) message = (await error.context.json().catch(() => null))?.error || message;
    throw new Error(message);
  }
  return data;
}

/** Mythos-Apps für Anbieter ohne automatische Registrierung: einmal eintragen, dann verbindet sich jeder Nutzer mit einem Klick. */
export default function ConnectorAppsAdmin() {
  const [rows, setRows] = useState<AppRow[] | null>(null);
  const [redirect, setRedirect] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [id, setId] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = async () => {
    try { const d = await call({ action: "status" }); setRows(d.apps); setRedirect(d.redirect); }
    catch (e) { setRows([]); toast.error(e instanceof Error ? e.message : "Status nicht ladbar"); }
  };
  useEffect(() => { void load(); }, []);

  const save = async (app: string) => {
    setBusy(true);
    try { await call({ action: "save", app, client_id: id, client_secret: secret }); toast.success("Gespeichert – Nutzer können sich jetzt verbinden"); setOpen(null); setId(""); setSecret(""); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Speichern fehlgeschlagen"); }
    finally { setBusy(false); }
  };
  const remove = async (app: string) => {
    setBusy(true);
    try { await call({ action: "remove", app }); toast.success("Entfernt"); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Entfernen fehlgeschlagen"); }
    finally { setBusy(false); }
  };
  const copy = async () => { await navigator.clipboard.writeText(redirect).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  return (
    <section className="max-w-2xl space-y-4">
      <p className="text-sm text-muted-foreground">
        Diese Anbieter lassen keine automatische Registrierung zu. Lege bei jedem einmal eine App an und trage Client-ID und Secret hier ein.
        Danach verbindet sich jeder Nutzer mit einem Klick – auf der Website, in Mythos Code und auf dem iPhone. Die Secrets bleiben auf dem Server.
      </p>
      <div className="rounded-xl bg-secondary/60 p-3">
        <div className="text-xs text-muted-foreground">Weiterleitungs-URI (bei jedem Anbieter gleich)</div>
        <div className="mt-1 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate text-sm">{redirect || "…"}</code>
          <Button size="sm" variant="ghost" onClick={copy} disabled={!redirect}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</Button>
        </div>
      </div>
      {rows === null && <p className="text-sm text-muted-foreground">Wird geladen …</p>}
      <div className="divide-y divide-border rounded-xl bg-card/60">
        {rows?.map((r) => (
          <div key={r.id} className="p-3.5">
            <div className="flex items-center gap-3">
              <ConnectorLogo id={HOWTO[r.id]?.logo || r.id} name={r.name} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{r.name}</div>
                <div className="text-xs text-muted-foreground">{r.configured ? `Freigeschaltet · Client ${r.clientId}` : "Noch nicht eingerichtet"}</div>
              </div>
              {r.configured && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void remove(r.id)} aria-label="Entfernen"><Trash2 className="h-4 w-4" /></Button>}
              <Button size="sm" variant={r.configured ? "outline" : "default"} onClick={() => { setOpen(open === r.id ? null : r.id); setId(""); setSecret(""); }}>
                {r.configured ? "Ändern" : "Einrichten"}
              </Button>
            </div>
            {open === r.id && (
              <div className="mt-3 space-y-2 rounded-lg bg-secondary/50 p-3">
                <p className="text-xs text-muted-foreground">{HOWTO[r.id]?.steps}</p>
                <a href={r.console} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">Entwickler-Konsole öffnen <ExternalLink className="h-3 w-3" /></a>
                <Input value={id} onChange={(e) => setId(e.target.value)} placeholder="Client-ID" autoComplete="off" disabled={busy} />
                <Input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Client-Secret" autoComplete="new-password" disabled={busy} />
                <div className="flex justify-end">
                  <Button size="sm" disabled={busy || !id.trim() || !secret.trim()} onClick={() => void save(r.id)}><Save className="mr-1.5 h-4 w-4" />Speichern</Button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
