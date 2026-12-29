// Bau-Schritte und fertige Projekte im Chat: Dateien, Vorschau, Vollbild und ein Link, der überall im Browser läuft.
import { useMemo, useState } from "react";
import { Check, FileCode2, Link2, Loader2, Maximize2, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import FileViewer, { type ViewFile } from "@/components/chat/FileViewer";
import { bank, type BankMeta, type BankProject } from "@/lib/werkbank";
import { shareResult } from "@/lib/share";
import { withAppRuntime } from "@/lib/appRuntime";

const asFile = (name: string, content: string): ViewFile => ({ name, content, base64: false, blob: new Blob([content], { type: "text/plain;charset=utf-8" }) });

/** Eine Zeile unter jedem Schritt: welche Dateien, und ob es danach lief. */
export function BankStepRow({ step }: { step: BankMeta }) {
  if (!step.changed.length && !step.note) return null;
  return (
    <div className="not-prose mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {step.changed.slice(0, 6).map((c) => (
        <span key={c.path} className="inline-flex items-center gap-1"><FileCode2 className="h-3.5 w-3.5" aria-hidden /> {c.path}<span className="opacity-70">{c.kind === "edit" ? `${c.n ?? 1} geändert` : `${c.lines} Zeilen`}</span></span>
      ))}
      {step.changed.length > 6 && <span>+{step.changed.length - 6} weitere</span>}
      {step.note && <span className="inline-flex items-center gap-1">{step.ok && <Check className="h-3.5 w-3.5" aria-hidden />}{step.note}</span>}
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
