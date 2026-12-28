// Bausteine für den Chat im Stil von Lovable: aufklappbarer Denk-Block, Schritt-Zeitleiste,
// Werkzeug-Zeilen, Tages-Trenner, relative Zeit und die Vorschlags-Leiste über dem Eingabefeld.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronRight, RefreshCw, X } from "lucide-react";
import ConnectorLogo from "@/components/chat/ConnectorLogo";
import { CONNECTOR_CATALOG } from "@/lib/connectorCatalog";
import { connectorStep, describeStep, LOGO_SVG, stepIconSvg } from "@/lib/steps";

/** "gerade eben", "vor 5 Minuten", "vor 13 Stunden", "vor 2 Tagen". */
export function relTime(iso?: string, now = Date.now()): string {
  if (!iso) return "gerade eben";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "gerade eben";
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? "vor 1 Minute" : `vor ${m} Minuten`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? "vor 1 Stunde" : `vor ${h} Stunden`;
  const d = Math.round(h / 24);
  return d === 1 ? "vor 1 Tag" : `vor ${d} Tagen`;
}

/** Tages-Schlüssel für die Trenner zwischen Nachrichten. */
export function dayKey(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function dayLabel(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (dayKey(d.toISOString()) === dayKey(today.toISOString())) return "Heute";
  if (dayKey(d.toISOString()) === dayKey(y.toISOString())) return "Gestern";
  return d.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

export function DayDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-4 py-2 text-xs text-muted-foreground">
      <div className="h-px flex-1 bg-white/10" />
      <span>{label}</span>
      <div className="h-px flex-1 bg-white/10" />
    </div>
  );
}

/** Aktualisiert relative Zeitangaben einmal pro Minute. */
export function useMinuteTick() {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((x) => x + 1), 60_000); return () => clearInterval(t); }, []);
}

function thinkLabel(ms?: number): string {
  if (!ms || ms < 1000) return "Nachgedacht für weniger als eine Sekunde";
  const s = Math.round(ms / 1000);
  if (s < 60) return `Nachgedacht für ${s} ${s === 1 ? "Sekunde" : "Sekunden"}`;
  const m = Math.round(s / 60);
  return `Nachgedacht für ${m} ${m === 1 ? "Minute" : "Minuten"}`;
}

/** Die große Mythos-Blüte hinter der Begrüßung; `open` (0–1) lässt sie aufblühen (Stile: .bloom). */
export function Bloom({ open = 0, className = "" }: { open?: number; className?: string }) {
  return <span className={`bloom ${className}`} style={{ "--t": Math.min(1, Math.max(0, open)) } as CSSProperties} aria-hidden dangerouslySetInnerHTML={{ __html: LOGO_SVG }} />;
}

/** Mythos-Logo einfarbig in der Akzentfarbe; die Blätter leuchten nacheinander, solange gearbeitet wird (gleich in Mythos Code; Stile: .mlogo). */
export function LiveMark({ live }: { live?: boolean }) {
  return <span className={`mlogo ${live ? "live" : ""}`} aria-hidden dangerouslySetInnerHTML={{ __html: LOGO_SVG }} />;
}

/** Symbol-Kachel eines Schritts; der Farbton zeigt die Art (Lesen, Schreiben, Netz …). */
export function StepIcon({ icon, tone }: { icon: string; tone?: string }) {
  return <span className={`step-tile ${tone ? `k-${tone}` : ""}`} aria-hidden dangerouslySetInnerHTML={{ __html: stepIconSvg(icon) }} />;
}

/** Statuszeile ganz unten, solange gearbeitet wird: Logo, was gerade passiert, Laufzeit. label={null}: nur Logo und Zeit. */
export function ThinkingLine({ label, since }: { label?: string | null; since?: number }) {
  const [mounted] = useState(() => Date.now());
  const start = since ?? mounted;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const ms = Math.max(0, now - start);
  const text = label === undefined ? (ms >= 40_000 ? "Arbeitet an einer langen Antwort …" : ms >= 15_000 ? "Denkt gründlich nach …" : "Denkt nach …") : label;
  return (
    <div className="not-prose mt-3 flex max-w-full items-center gap-3 text-[14px] text-muted-foreground" role="status">
      <LiveMark live />
      {text && <span className="mythos-shimmer truncate">{text}</span>}
      {(ms >= 2000 || !text) && <span className="shrink-0 tabular-nums" aria-hidden>{fmtDur(ms)}</span>}
    </div>
  );
}

/** Denk-Zeile ("Nachgedacht für 9 Sekunden"). Die rohen Gedanken des Modells
 *  werden bewusst NICHT angezeigt (AGENTS.md): sichtbar sind nur Dauer und die Arbeitsschritte. */
export function ThinkingBlock({ ms }: { ms?: number }) {
  return <div className="not-prose mb-3 text-[14px] text-muted-foreground">{thinkLabel(ms)}</div>;
}

/** Ein Arbeitsschritt als ruhige graue Zeile („In Notion gesucht ›“), aufklappbar zu den Einzelheiten. */
export function TimelineRow({ label, detail, logo, live, children }: { label: ReactNode; detail?: string; /** Connector: Logo in den Einzelheiten. */ logo?: { id?: string; name: string }; live?: boolean; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const expandable = !!children;
  return (
    <div>
      <button
        type="button"
        disabled={!expandable}
        aria-expanded={expandable ? open : undefined}
        onClick={() => setOpen((o) => !o)}
        className="flex max-w-full items-center gap-1.5 py-0.5 text-left text-[14px] text-muted-foreground transition-colors enabled:hover:text-foreground"
      >
        <span className={`min-w-0 truncate ${live ? "mythos-shimmer" : ""}`}>{label}</span>
        {expandable && <ChevronRight className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />}
      </button>
      {open && children && (
        <div className="step-row mb-2 mt-2 rounded-xl border border-border bg-card p-3 text-xs">
          {(logo || detail) && (
            <div className="mb-2.5 flex items-center gap-2.5 text-[13px] text-foreground/85">
              {logo && <ConnectorLogo id={logo.id} name={logo.name} size="sm" className="!h-[29px] !w-[29px] !rounded-[9px]" />}
              {logo && <span className="font-medium">{logo.name}</span>}
              {detail && <span className={logo ? "font-mono text-[12px] text-muted-foreground" : "text-muted-foreground"}>{detail}</span>}
            </div>
          )}
          {children}
        </div>
      )}
    </div>
  );
}

/** Schritte, die der Server während einer Antwort meldet (Bild erzeugen, Suche …). */
const fmtDur = (ms: number) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s} Sek.` : `${Math.floor(s / 60)} Min. ${s % 60} Sek.`;
};

/** Arbeits-Protokoll: eine graue Zeile (laufender Schritt oder Zusammenfassung), aufklappbar zu allen Schritten mit Symbol. */
export function StepsTimeline({ steps, live, ms }: { steps: string[]; live?: boolean; ms?: number }) {
  const [open, setOpen] = useState(false);
  if (!steps.length) return null;
  const last = steps[steps.length - 1];
  const head = live || steps.length === 1 ? describeStep(last).title : `${steps.length} Schritte erledigt`;
  return (
    <div className="not-prose mb-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex max-w-full items-center gap-1.5 py-0.5 text-left text-[14px] text-muted-foreground transition-colors hover:text-foreground">
        <span className={`min-w-0 truncate ${live ? "mythos-shimmer" : ""}`}>{head}</span>
        {!live && !!ms && ms > 1500 && <span className="shrink-0 tabular-nums">· {fmtDur(ms)}</span>}
        <ChevronRight className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      {open && (
        <div className="mt-2 space-y-2.5">
          {steps.map((s, i) => {
            const info = describeStep(s);
            return (
              <div key={i} className="step-row flex min-w-0 items-center gap-3 text-[14px] text-foreground/85">
                <StepIcon icon={info.icon} tone={info.tone} />
                <span className="min-w-0 truncate">{info.title}</span>
                {info.detail && <span className="min-w-0 truncate font-mono text-[12px] text-muted-foreground">{info.detail}</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Benutztes Connector-Werkzeug: Logo, Satz („In Fish Audio gesucht“) und aufklappbar Eingabe und Ergebnis. */
export function ToolRow({ toolKey, count = 1, children }: { toolKey?: string; count?: number; children?: ReactNode }) {
  const [slug, ...rest] = String(toolKey ?? "").split("__");
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  const entry = CONNECTOR_CATALOG.find((c) => norm(c.name) === norm(slug) || c.id === norm(slug));
  const name = entry?.name ?? (slug.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase()) || "Connector");
  const info = connectorStep(name, rest.join("__"));
  return <TimelineRow label={info.title} detail={info.detail + (count > 1 ? ` · ${count}×` : "")} logo={{ id: entry?.id, name }}>{children}</TimelineRow>;
}

/** Vorschläge als waagrecht scrollbare Chips über dem Eingabefeld, mit Neu laden und Schließen. */
export function SuggestionBar({ items, onPick, onRefresh, onClose, refreshing }: {
  items: string[];
  onPick: (s: string) => void;
  onRefresh?: () => void;
  onClose: () => void;
  refreshing?: boolean;
}) {
  if (!items.length) return null;
  return (
    <div className="mb-2 flex items-center gap-2 animate-fade-in">
      <div className="relative min-w-0 flex-1">
        <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {items.map((s) => (
            <button
              key={s}
              onClick={() => onPick(s)}
              className="shrink-0 rounded-full border border-white/15 bg-white/[0.03] px-4 py-2 text-[14px] text-foreground/90 hover:bg-white/[0.08] transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent" />
      </div>
      {onRefresh && (
        <button onClick={onRefresh} aria-label="Neue Vorschläge" className="shrink-0 rounded-full p-2 text-muted-foreground hover:bg-white/5 hover:text-foreground">
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      )}
      <button onClick={onClose} aria-label="Vorschläge ausblenden" className="shrink-0 rounded-full p-2 text-muted-foreground hover:bg-white/5 hover:text-foreground">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
