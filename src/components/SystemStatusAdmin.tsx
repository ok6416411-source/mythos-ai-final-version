import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Loader2, RefreshCw, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/copyText";
import { BACKEND_VERSION } from "../../supabase/functions/_shared/version";
import { FUNCTION_NAMES } from "../../supabase/functions/_shared/functionList";

type State = "aktuell" | "veraltet" | "fehlt" | "unklar";
const LABEL: Record<State, string> = { aktuell: "Aktuell", veraltet: "Alte Fassung", fehlt: "Fehlt", unklar: "Nicht prüfbar" };
const BASE = import.meta.env.VITE_SUPABASE_URL as string, KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

async function check(name: string, token: string): Promise<State> {
  const get = (headers?: HeadersInit) => fetch(`${BASE}/functions/v1/${name}?version=1`, { headers, signal: AbortSignal.timeout(20000) });
  try {
    // Ohne eigene Header, damit fehlende Funktionen nicht schon an der CORS-Vorabfrage scheitern.
    let r = await get().catch(() => null);
    if (!r || r.status === 401) r = await get({ apikey: KEY, Authorization: `Bearer ${token}` });
    if (r.status === 404) return "fehlt";
    const j = await r.json().catch(() => null);
    return j?.version === BACKEND_VERSION ? "aktuell" : "veraltet";
  } catch { return "unklar"; }
}

/** Was läuft auf dem Server wirklich? Vergleicht jede Server-Funktion mit der Fassung dieser Website. */
export default function SystemStatusAdmin() {
  const [rows, setRows] = useState<{ name: string; state: State }[]>([]);
  const [table, setTable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async () => {
    setBusy(true);
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token || KEY;
    const [list, t] = await Promise.all([
      Promise.all(FUNCTION_NAMES.map(async (name) => ({ name, state: await check(name, token) }))),
      supabase.from("user_connectors" as never).select("*").limit(1),
    ]);
    setRows(list); setTable(!t.error); setBusy(false);
  }, []);
  useEffect(() => { void run(); }, [run]);

  const open = rows.filter((r) => r.state === "fehlt" || r.state === "veraltet");
  const ok = rows.length > 0 && !open.length && table !== false;
  const text = "Ändere keinen Code. Stelle diese Edge Functions aus supabase/functions neu bereit: " + (open.map((r) => r.name).join(", ") || "alle") + "." +
    (table === false ? " Führe danach alle noch fehlenden Migrationen aus supabase/migrations aus, besonders die Tabelle user_connectors." : "");

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-medium">{busy && !rows.length ? "Prüfe den Server …" : ok ? "Der Server ist auf dem neuesten Stand" : `${open.length + (table === false ? 1 : 0)} Punkte sind noch nicht live`}</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {ok ? "Alle Funktionen laufen in der Fassung dieser Website." : "Diese Teile sind im Code fertig, laufen auf dem Server aber noch nicht oder in einer alten Fassung."}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={run} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />} Neu prüfen
          </Button>
        </div>
        {!!rows.length && !ok && (
          <div className="mt-4 rounded-xl bg-muted/60 p-4">
            <p className="text-sm font-medium">So bringst du es live</p>
            <p className="mt-1 text-sm text-muted-foreground">Kopiere den Text und gib ihn weiter, wo du an Mythos arbeiten lässt (zum Beispiel Claude Code). Danach hier neu prüfen.</p>
            <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-background p-3 font-sans text-sm">{text}</pre>
            <Button size="sm" className="mt-3" onClick={async () => { await copyText(text); toast.success("Kopiert"); }}><Copy className="mr-2 h-4 w-4" /> Text kopieren</Button>
          </div>
        )}
      </div>
      {!!rows.length && (
        <ul className="divide-y divide-border rounded-2xl bg-card px-5">
          {[...(table === null ? [] : [{ name: "Tabelle user_connectors", state: (table ? "aktuell" : "fehlt") as State }]), ...rows]
            .sort((a, b) => Number(a.state === "aktuell") - Number(b.state === "aktuell"))
            .map((r) => (
              <li key={r.name} className="flex items-center justify-between py-2.5 text-sm">
                <span>{r.name}</span>
                <span className={`flex items-center gap-1.5 ${r.state === "aktuell" ? "text-muted-foreground" : r.state === "unklar" ? "text-muted-foreground" : "text-destructive"}`}>
                  {r.state === "aktuell" ? <Check className="h-4 w-4" /> : r.state === "unklar" ? null : <X className="h-4 w-4" />}{LABEL[r.state]}
                </span>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
