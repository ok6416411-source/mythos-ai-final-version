// Bausteine für den Chat im Stil von Lovable: aufklappbarer Denk-Block, Schritt-Zeitleiste,
// Werkzeug-Zeilen, Tages-Trenner, relative Zeit und die Vorschlags-Leiste über dem Eingabefeld.
import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, RefreshCw, X } from "lucide-react";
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

/** Mythos-Logo einfarbig in der Akzentfarbe; die Blätter leuchten nacheinander, solange gearbeitet wird (gleich in Mythos Code; Stile: .mlogo). */
export function LiveMark({ live }: { live?: boolean }) {
  return <span className={`mlogo ${live ? "live" : ""}`} aria-hidden dangerouslySetInnerHTML={{ __html: LOGO_SVG }} />;
}

/** Symbol-Kachel eines Schritts; der Farbton zeigt die Art (Lesen, Schreiben, Netz …). */
export function StepIcon({ icon, tone }: { icon: string; tone?: string }) {
  return <span className={`step-tile ${tone ? `k-${tone}` : ""}`} aria-hidden dangerouslySetInnerHTML={{ __html: stepIconSvg(icon) }} />;
}

/** Eine einzige Zeile, solange noch nichts anderes zu sehen ist: Zeichen, ehrlicher Status, Laufzeit. */
export function ThinkingLine({ label }: { label?: string }) {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const ms = now - start;
  const text = label ?? (ms >= 40_000 ? "Arbeitet an einer langen Antwort …" : ms >= 15_000 ? "Denkt gründlich nach …" : "Denkt nach …");
  return (
    <div className="not-prose flex max-w-full items-center gap-3 text-[14px] text-muted-foreground" role="status">
      <LiveMark live />
      <span className="mythos-shimmer truncate">{text}</span>
      {ms >= 2000 && <span className="shrink-0 tabular-nums opacity-70" aria-hidden>{fmtDur(ms)}</span>}
    </div>
  );
}

/** Denk-Zeile wie bei Lovable ("Nachgedacht für 9 Sekunden"). Die rohen Gedanken des Modells
 *  werden bewusst NICHT angezeigt (AGENTS.md): sichtbar sind nur Dauer und die Arbeitsschritte. */
export function ThinkingBlock({ ms }: { ms?: number }) {
  return (
    <div className="not-prose mb-3 flex items-center gap-3 text-[14px] text-muted-foreground">
      <LiveMark />
      <span>{thinkLabel(ms)}</span>
    </div>
  );
}

/** Eine Zeile in der Zeitleiste (Symbol links, Text, optional aufklappbarer Inhalt). */
export function TimelineRow({ label, detail, logo, children }: { label: ReactNode; detail?: string; /** Connector: echtes Logo statt Symbol. */ logo?: { id?: string; name: string }; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const info = describeStep(typeof label === "string" ? label : detail ?? "");
  const expandable = !!children;
  return (
    <div>
      <button
        type="button"
        disabled={!expandable}
        aria-expanded={expandable ? open : undefined}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full min-w-0 items-center gap-3 py-0.5 text-left text-[14px] text-foreground/90 disabled:cursor-default"
      >
        {logo ? <ConnectorLogo id={logo.id} name={logo.name} size="sm" className="!h-[29px] !w-[29px] !rounded-[9px]" /> : <StepIcon icon={info.icon} tone={info.tone} />}
        <span className="min-w-0 truncate font-medium">{label}</span>
        {detail && <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-muted-foreground">{detail}</span>}
        {expandable && <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />}
      </button>
      {open && children && <div className="mb-2 ml-[41px] mt-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs">{children}</div>}
    </div>
  );
}

/** Schritte, die der Server während einer Antwort meldet (Bild erzeugen, Suche …). */
const fmtDur = (ms: number) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s} Sek.` : `${Math.floor(s / 60)} Min. ${s % 60} Sek.`;
};

/** Arbeits-Protokoll wie bei Claude: eine Kopfzeile (aktueller Schritt + Zeit), aufklappbar zu allen Schritten. */
export function StepsTimeline({ steps, live, ms }: { steps: string[]; live?: boolean; ms?: number }) {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => { if (!live) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [live]);
  if (!steps.length) return null;
  const isOpen = open ?? (!!live || steps.length <= 2);
  const dur = live ? now - start : ms;
  // Der laufende Schritt steht in der Kopfzeile, darunter nur die erledigten.
  const rows = live ? steps.slice(0, -1) : steps;
  const head = live ? steps[steps.length - 1] : `${steps.length} ${steps.length === 1 ? "Schritt" : "Schritte"} erledigt`;
  return (
    <div className="not-prose mb-3">
      <button type="button" onClick={() => setOpen(!isOpen)} className="flex max-w-full items-center gap-3 text-[14px] text-muted-foreground hover:text-foreground">
        <LiveMark live={live} />
        <span className={`truncate ${live ? "mythos-shimmer" : ""}`}>{head}</span>
        {!!dur && dur > 1500 && <span className="shrink-0 tabular-nums opacity-70">{fmtDur(dur)}</span>}
        {rows.length > 0 && <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${isOpen ? "" : "-rotate-90"}`} />}
      </button>
      {isOpen && rows.length > 0 && (
        <div className="mt-2.5 space-y-2.5">
          {rows.map((s, i) => {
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
