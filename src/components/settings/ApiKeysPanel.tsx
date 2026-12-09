import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SectionHeader, SettingsCard } from "./SettingsShell";

type ApiKey = {
  id: string; name: string; key_prefix: string; daily_limit: number;
  total_requests: number; last_used_at: string | null; revoked: boolean; created_at: string;
};

const nf = new Intl.NumberFormat("de-DE");

/** API-Schlüssel anlegen, ansehen und widerrufen. */
export default function ApiKeysPanel() {
  const { user } = useAuth();
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [usage24h, setUsage24h] = useState(0);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showRevoked, setShowRevoked] = useState(false);

  const load = async () => {
    const { data } = await supabase.from("api_keys").select("*").order("created_at", { ascending: false });
    if (data) setKeys(data as unknown as ApiKey[]);
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await supabase.from("api_usage").select("*", { count: "exact", head: true }).gte("created_at", since);
    setUsage24h(count || 0);
    setLoaded(true);
  };
  useEffect(() => { if (user) load(); }, [user]);

  const create = async () => {
    if (!name.trim()) return;
    setCreating(true);
    const { data, error } = await supabase.functions.invoke("create-api-key", { body: { name: name.trim() } });
    setCreating(false);
    if (error || !data?.key) { toast.error("Schlüssel konnte nicht erstellt werden"); return; }
    setNewKey(data.key);
    setName("");
    load();
  };

  const revoke = async (k: ApiKey) => {
    if (!confirm(`„${k.name}“ wirklich widerrufen? Programme mit diesem Schlüssel funktionieren danach nicht mehr.`)) return;
    const { error } = await supabase.from("api_keys").update({ revoked: true }).eq("id", k.id);
    if (error) { toast.error("Widerrufen fehlgeschlagen"); return; }
    toast.success("Schlüssel widerrufen");
    load();
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true); setTimeout(() => setCopied(false), 2000);
      toast.success("Kopiert");
    } catch { toast.error("Kopieren nicht möglich"); }
  };

  const active = keys.filter(k => !k.revoked);
  const revoked = keys.filter(k => k.revoked);
  const total = keys.reduce((s, k) => s + Number(k.total_requests || 0), 0);
  const shown = showRevoked ? keys : active;

  return (
    <>
      <SectionHeader
        title="API-Schlüssel"
        description={<>Claude-kompatible Schlüssel (<code className="text-xs">sk-ant-mythos-…</code>) für eigene Programme, MythosBrowse & Co. <Link to="/docs" className="text-primary underline-offset-2 hover:underline">API-Doku</Link></>}
        action={<Button onClick={() => setOpen(true)}><Plus className="mr-1.5 h-4 w-4" />Neuer Schlüssel</Button>}
      />

      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
        {[["Aktive Schlüssel", active.length], ["Anfragen, 24 h", usage24h], ["Anfragen gesamt", total]].map(([l, v]) => (
          <div key={l as string} className="rounded-2xl border border-border bg-card p-4">
            <div className="truncate text-xs text-muted-foreground">{l}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{nf.format(Number(v))}</div>
          </div>
        ))}
      </div>

      <SettingsCard>
        {!loaded ? (
          <div className="p-10 text-center text-sm text-muted-foreground">Lädt …</div>
        ) : shown.length === 0 ? (
          <div className="p-10 text-center">
            <KeyRound className="mx-auto h-7 w-7 text-muted-foreground" aria-hidden />
            <p className="mt-2 text-sm text-muted-foreground">Noch keine aktiven Schlüssel.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => setOpen(true)}><Plus className="mr-1.5 h-4 w-4" />Ersten Schlüssel erstellen</Button>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {shown.map(k => (
              <li key={k.id} className={`flex items-center gap-3 p-4 ${k.revoked ? "opacity-60" : ""}`}>
                <KeyRound className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{k.name}</span>
                    {k.revoked && <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-[11px] text-red-700 dark:text-red-400">Widerrufen</span>}
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-muted-foreground">{k.key_prefix}…</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {nf.format(Number(k.total_requests))} Anfragen · Limit {nf.format(k.daily_limit)}/Tag
                    {k.last_used_at ? ` · zuletzt ${new Date(k.last_used_at).toLocaleDateString("de-DE")}` : " · noch nie benutzt"}
                  </div>
                </div>
                {!k.revoked && (
                  <Button size="icon" variant="ghost" onClick={() => revoke(k)} aria-label={`${k.name} widerrufen`} className="shrink-0 text-muted-foreground hover:text-destructive">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {revoked.length > 0 && (
          <button onClick={() => setShowRevoked(v => !v)} className="w-full border-t border-border px-4 py-3 text-left text-xs text-muted-foreground hover:text-foreground">
            {showRevoked ? "Widerrufene ausblenden" : `${revoked.length} widerrufene anzeigen`}
          </button>
        )}
      </SettingsCard>

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setNewKey(null); setName(""); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{newKey ? "Schlüssel erstellt" : "Neuer API-Schlüssel"}</DialogTitle>
            <DialogDescription>{newKey ? "Kopier ihn jetzt. Er wird nur dieses eine Mal angezeigt." : "Gib ihm einen Namen, damit du ihn später wiedererkennst."}</DialogDescription>
          </DialogHeader>
          {newKey ? (
            <div className="space-y-3">
              <div className="break-all rounded-lg border border-border bg-muted p-3 font-mono text-xs">{newKey}</div>
              <Button onClick={() => copy(newKey)} className="w-full" variant="outline">
                {copied ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}Kopieren
              </Button>
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); create(); }}>
              <Label htmlFor="key-name">Name</Label>
              <Input id="key-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. MythosBrowse" maxLength={60} className="mt-1.5" />
            </form>
          )}
          <DialogFooter>
            {newKey
              ? <Button onClick={() => { setOpen(false); setNewKey(null); }}>Fertig</Button>
              : <Button onClick={create} disabled={!name.trim() || creating}>{creating ? "Erstellt …" : "Erstellen"}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
