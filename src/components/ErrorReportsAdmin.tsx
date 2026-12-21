import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, Copy, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/copyText";
import type { ErrorEntry } from "../../supabase/functions/_shared/errorReports";

const CLIENT: Record<string, string> = { web: "Website", code: "Mythos Code", ios: "iPhone-App", cli: "Kommandozeile" };
const when = (iso: string) => {
  const d = new Date(iso), time = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? `heute, ${time}` : `${d.toLocaleDateString("de-DE", { day: "numeric", month: "short" })}, ${time}`;
};

/** Fehler aus allen Clients, gleiche zusammengezählt. */
export default function ErrorReportsAdmin() {
  const [list, setList] = useState<ErrorEntry[] | null>(null);
  const [open, setOpen] = useState("");
  const [problem, setProblem] = useState("");
  const call = useCallback(async (kind: "error_list" | "error_clear") => {
    setProblem("");
    const { data, error } = await supabase.functions.invoke("remote", { body: { kind } });
    if (error || !Array.isArray(data?.errors)) { setProblem("Die Berichte sind noch nicht verfügbar. Unter „Systemstatus“ siehst du, ob die Funktion „remote“ aktuell ist."); setList([]); return; }
    setList(data.errors);
  }, []);
  useEffect(() => { void call("error_list"); }, [call]);

  if (!list) return <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{list.length ? `${list.length} verschiedene Fehler` : ""}</p>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => call("error_list")}><RefreshCw className="mr-2 h-4 w-4" /> Aktualisieren</Button>
          {!!list.length && <Button size="sm" variant="ghost" onClick={() => { if (confirm("Alle Fehlerberichte löschen?")) void call("error_clear"); }}><Trash2 className="mr-2 h-4 w-4" /> Leeren</Button>}
        </div>
      </div>
      {problem ? <p className="rounded-2xl bg-card p-5 text-sm text-muted-foreground">{problem}</p>
        : !list.length ? <p className="rounded-2xl bg-card p-5 text-sm text-muted-foreground">Keine Fehler gemeldet. Stürzt etwas ab, steht es hier.</p>
        : (
          <ul className="divide-y divide-border rounded-2xl bg-card px-5">
            {list.map((e) => (
              <li key={e.id} className="py-3">
                <button className="flex w-full items-start justify-between gap-3 text-left" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? "" : e.id)}>
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-medium">{e.message}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{CLIENT[e.client] || e.client}{e.route ? ` · ${e.route}` : ""} · {when(e.last)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">{e.count}×<ChevronDown className={`h-4 w-4 transition-transform ${open === e.id ? "rotate-180" : ""}`} /></span>
                </button>
                {open === e.id && (
                  <div className="mt-3 space-y-2">
                    <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-muted/60 p-3 font-mono text-xs">{e.stack || "Keine weiteren Angaben."}</pre>
                    <Button size="sm" variant="secondary" onClick={async () => { await copyText(`${e.message}\n${CLIENT[e.client]} ${e.version} ${e.route}\n${e.stack}`); toast.success("Kopiert"); }}><Copy className="mr-2 h-4 w-4" /> Kopieren</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
