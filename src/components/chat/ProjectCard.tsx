// Bau-Schritte und fertige Projekte im Chat: Dateien, Vorschau, Vollbild und ein Link, der überall im Browser läuft.
import { useMemo, useState } from "react";
import { Check, Copy, Link2, Loader2, Maximize2, Play, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import FileViewer, { type ViewFile } from "@/components/chat/FileViewer";
import { StepIcon } from "@/components/chat/ChatTimeline";
import { bank, type BankAct, type BankMeta, type BankProject } from "@/lib/werkbank";
import { shareResult } from "@/lib/share";
import { withAppRuntime } from "@/lib/appRuntime";

const asFile = (name: string, content: string): ViewFile => ({ name, content, base64: false, blob: new Blob([content], { type: "text/plain;charset=utf-8" }) });

const ICONS: Record<BankAct["kind"], string> = { write: "file", edit: "pencil", run: "terminal" };

/** Bestandene Regeln: ein Ring, der sich füllt und am Ende zum Haken wird. */
function Rules({ pass, all }: { pass: number; all: number }) {
  if (pass >= all) return <Check className="h-4 w-4 shrink-0 text-primary" strokeWidth={2.5} aria-hidden />;
  return <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 -rotate-90" fill="none" strokeWidth="2" aria-hidden><circle cx="8" cy="8" r="6" className="stroke-border" /><circle cx="8" cy="8" r="6" pathLength={100} strokeDasharray={`${(pass / all) * 100} 100`} strokeLinecap="round" className="stroke-primary" /></svg>;
}

function Output({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-2 mt-1 rounded-lg bg-muted/60">
      <div className="flex items-center justify-between pl-3 text-xs text-muted-foreground">{title}
        <Button size="icon" variant="ghost" className="h-9 w-9" aria-label={`${title} kopieren`} onClick={() => void navigator.clipboard.writeText(text).then(() => toast.success("Kopiert"))}><Copy className="h-3.5 w-3.5" /></Button>
      </div>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words px-3 pb-3 font-mono text-xs leading-relaxed text-foreground">{text}</pre>
    </div>
  );
}

/** Zeile unter jedem Schritt. Antippen klappt die Arbeit direkt im Chat an einer feinen Linie auf, jede Datei und jeder Lauf mit Code und Ausgabe. */
export function BankStepRow({ step }: { step: BankMeta }) {
  const [open, setOpen] = useState(false), [pick, setPick] = useState(-1);
  const acts = step.acts || [], line = acts.length ? bank.sum(acts) : [...step.changed.slice(0, 4).map((c) => c.path), step.note].filter(Boolean).join(" · ");
  if (!line) return null;
  if (!acts.length) return <p className="not-prose mt-2 text-sm text-muted-foreground">{line}</p>;
  const run = acts.find((a) => a.kind === "run");
  return (
    <div className="not-prose mt-2 text-sm">
      <button type="button" aria-expanded={open} onClick={() => { setOpen(!open); setPick(acts.length === 1 ? 0 : -1); }} className="flex min-h-[40px] max-w-full items-center gap-2.5 text-left text-muted-foreground transition-colors hover:text-foreground">
        <span className="truncate">{line}</span>{run?.all ? <Rules pass={run.pass ?? 0} all={run.all} /> : null}
        <Plus className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${open ? "rotate-45" : ""}`} aria-hidden />
      </button>
      {open && (
        <ol className="ml-1 border-l border-border pl-4">
          {acts.map((a, i) => (
            <li key={i}>
              <button type="button" aria-expanded={pick === i} onClick={() => setPick(pick === i ? -1 : i)} className={`flex min-h-[40px] w-full items-center gap-3 text-left hover:text-foreground ${pick === i ? "text-foreground" : "text-muted-foreground"}`}>
                <StepIcon icon={ICONS[a.kind]} /><span className="min-w-0 flex-1 truncate">{a.title}</span>
              </button>
              {pick === i && a.code && <Output title={a.kind === "run" ? "Ausgeführt" : "Code"} text={a.code} />}
              {pick === i && a.out && <Output title="Was dabei herauskam" text={a.out} />}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function ProjectCard({ project }: { project: BankProject }) {
  const [open, setOpen] = useState(false), [view, setView] = useState<ViewFile | null>(null), [busy, setBusy] = useState(false), [link, setLink] = useState("");
  const page = useMemo(() => bank.bundle(project.files), [project.files]);
  const doc = useMemo(() => (open ? withAppRuntime(page, project.title) : ""), [open, page, project.title]);
  const share = async () => {
    if (link) { window.open(link, "_blank", "noopener"); return; }
    setBusy(true);
    try { const url = await shareResult({ name: "index.html", content: page, title: project.title, prompt: project.wish.slice(0, 400) }); setLink(url); toast.success("Link kopiert", { description: url }); }
    catch (e) { toast.error("Der Link konnte nicht erstellt werden", { description: (e as Error).message }); }
    finally { setBusy(false); }
  };
  return (
    <div className="not-prose mt-3 overflow-hidden rounded-2xl border border-border bg-card">
      {open
        ? <iframe title={project.title} srcDoc={doc} sandbox="allow-scripts allow-pointer-lock" allow="fullscreen; autoplay; gamepad" id={"bank-" + project.title} className="block aspect-video w-full bg-black" />
        : <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 px-4 py-4 text-left hover:bg-muted/50">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><Play className="h-4 w-4" aria-hidden /></span>
            <span className="min-w-0"><span className="block truncate font-medium text-foreground">{project.title}</span><span className="block text-xs text-muted-foreground">{Object.keys(project.files).length} Dateien · antippen zum Öffnen</span></span>
          </button>}
      <div className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-2">
        <Button size="sm" onClick={share} disabled={busy}>{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Link2 className="mr-1.5 h-4 w-4" />}{link ? "Link öffnen" : "Link erstellen"}</Button>
        {open && <Button size="sm" variant="outline" onClick={(e) => void (e.currentTarget.closest(".not-prose")?.querySelector("iframe") as HTMLIFrameElement | null)?.requestFullscreen?.()}><Maximize2 className="mr-1.5 h-4 w-4" />Vollbild</Button>}
        <span className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {Object.entries(project.files).map(([name, content]) => <button key={name} type="button" onClick={() => setView(asFile(name, content))} className="shrink-0 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">{name}</button>)}
        </span>
      </div>
      <FileViewer file={view} onClose={() => setView(null)} />
    </div>
  );
}
