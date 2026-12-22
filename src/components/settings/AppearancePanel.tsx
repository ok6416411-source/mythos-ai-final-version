import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { ArrowUp, Check, Monitor, Moon, Sun } from "lucide-react";
import { COLOR_THEMES } from "@/lib/colorTheme";
import {
  THEME_DOT, TEXT_SIZES, UI_STYLES, changedCount, colorLabel, previewAppearance, saveAppearance, savedAppearance,
  type Appearance, type Mode,
} from "@/lib/appearance";
import { cn } from "@/lib/utils";

const MODES: { id: Mode; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "Hell", icon: Sun },
  { id: "dark", label: "Dunkel", icon: Moon },
  { id: "system", label: "System", icon: Monitor },
];

/** Aussehen: jede Änderung ist sofort als Vorschau zu sehen, gespeichert wird erst mit „Übernehmen“. */
export default function AppearancePanel() {
  const { setTheme } = useTheme();
  const setMode = (m: Mode) => setTheme(m);
  const [saved, setSaved] = useState<Appearance>(() => savedAppearance());
  const [draft, setDraft] = useState<Appearance>(saved);
  const changes = changedCount(draft, saved);
  const [justSaved, setJustSaved] = useState(false);

  // Vorschau live auf der ganzen Seite.
  useEffect(() => { previewAppearance(draft, setMode); }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps
  // Seite verlassen ohne „Übernehmen“: zurück zum gespeicherten Stand.
  const savedRef = useRef(saved);
  savedRef.current = saved;
  useEffect(() => () => previewAppearance(savedRef.current, setMode), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Neue Farbe oder Größe vom iPhone oder aus Mythos Code übernehmen – außer es sind gerade Änderungen offen.
  const pendingRef = useRef(false);
  pendingRef.current = changes > 0;
  useEffect(() => {
    const onSynced = () => {
      if (pendingRef.current) return;
      const now = savedAppearance();
      if (changedCount(now, savedRef.current)) { setSaved(now); setDraft(now); }
    };
    window.addEventListener("mythos-synced", onSynced);
    return () => window.removeEventListener("mythos-synced", onSynced);
  }, []);

  const set = <K extends keyof Appearance>(k: K, v: Appearance[K]) => { setJustSaved(false); setDraft((d) => ({ ...d, [k]: v })); };
  const discard = () => setDraft(saved);
  const apply = () => { saveAppearance(draft, setMode); setSaved(draft); setJustSaved(true); setTimeout(() => setJustSaved(false), 1800); };

  return (
    <section className="rounded-2xl bg-card">
      <div className="px-5 pt-5">
        <h3 className="font-medium">Aussehen</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">Jede Änderung siehst du sofort.</p>
      </div>

      <Preview />

      <Group label="Modus">
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Modus">
          {MODES.map((m) => (
            <Choice key={m.id} on={draft.mode === m.id} onClick={() => set("mode", m.id)} label={m.label}>
              <m.icon className="h-4 w-4" aria-hidden /> <span>{m.label}</span>
            </Choice>
          ))}
        </div>
      </Group>

      <Group label="Akzentfarbe" value={colorLabel(draft.color)}>
        <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Akzentfarbe">
          {COLOR_THEMES.map((t) => {
            const on = draft.color === t.id;
            return (
              <button key={t.id} type="button" role="radio" aria-checked={on} aria-label={t.label} title={t.label}
                onClick={() => set("color", t.id)}
                className={cn("press grid h-10 w-10 place-items-center rounded-full ring-offset-2 ring-offset-card transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on && "ring-2 ring-foreground/70")}
                style={{ background: THEME_DOT[t.id] }}>
                <Check className={cn("h-4 w-4 text-white transition-transform duration-200 ease-spring", on ? "scale-100" : "scale-0")} strokeWidth={3} aria-hidden />
              </button>
            );
          })}
        </div>
      </Group>

      <Group label="Textgröße" value={TEXT_SIZES.find((t) => t.id === draft.text)?.label}>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Textgröße">
          {TEXT_SIZES.map((t, i) => (
            <Choice key={t.id} on={draft.text === t.id} onClick={() => set("text", t.id)} label={t.label}>
              <span style={{ fontSize: 12 + i * 2.5 }} className="font-semibold leading-none">Aa</span>
            </Choice>
          ))}
        </div>
      </Group>

      <Group label="Ecken" value={UI_STYLES.find((s) => s.id === draft.style)?.label}>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Ecken">
          {UI_STYLES.map((s) => (
            <Choice key={s.id} on={draft.style === s.id} onClick={() => set("style", s.id)} label={s.label} tall>
              <span className="h-5 w-9 border-2 border-current opacity-70" style={{ borderRadius: s.id === "rounded" ? 10 : s.id === "soft" ? 6 : 2 }} aria-hidden />
              <span className="text-xs">{s.label}</span>
            </Choice>
          ))}
        </div>
      </Group>
      <div className="h-5" />

      {/* Leiste mit offenen Änderungen – wie in guten Apps: nichts wird heimlich gespeichert. */}
      <div aria-live="polite" className={cn(
        "fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(env(safe-area-inset-bottom),1rem)] transition-all duration-300 ease-spring",
        changes || justSaved ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0",
      )}>
        <div className="glass-bar flex w-full max-w-md items-center gap-3 rounded-2xl px-4 py-2.5 shadow-lg">
          {justSaved && !changes ? (
            <span className="flex items-center gap-2 text-sm font-medium"><Check className="h-4 w-4 text-primary" aria-hidden /> Gespeichert</span>
          ) : (
            <>
              <span className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />
                {changes} {changes === 1 ? "Änderung" : "Änderungen"}
              </span>
              <button type="button" onClick={discard} className="press rounded-xl px-3 py-2 text-sm text-muted-foreground hover:text-foreground">Verwerfen</button>
              <button type="button" onClick={apply} className="press rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Übernehmen</button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Group({ label, value, children }: { label: string; value?: ReactNode; children: ReactNode }) {
  return (
    <div className="px-5 pt-5">
      <div className="mb-2.5 flex items-baseline justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
        {value && <span className="text-xs font-medium text-primary">{value}</span>}
      </div>
      {children}
    </div>
  );
}

function Choice({ on, onClick, label, tall, children }: { on: boolean; onClick: () => void; label: string; tall?: boolean; children: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={on} aria-label={label} onClick={onClick}
      className={cn(
        "press flex items-center justify-center gap-2 rounded-xl px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        tall ? "flex-col py-3" : "h-11",
        on ? "bg-primary/10 text-foreground ring-1 ring-primary" : "bg-secondary/60 text-muted-foreground hover:text-foreground",
      )}>
      {children}
    </button>
  );
}

/** Kleine Chat-Vorschau mit echten Farben, Schrift und Ecken. */
function Preview() {
  return (
    <div className="mx-5 mt-4 rounded-2xl bg-background p-4" aria-hidden>
      <div className="flex items-center gap-2 text-sm font-medium">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">M</span>
        Mythos <span className="ml-auto flex items-center gap-1 text-xs font-normal text-muted-foreground"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> online</span>
      </div>
      <div className="mt-3 max-w-[85%] rounded-lg bg-secondary px-3 py-2 text-sm">Morgen 14 °C und Sonne. Soll ich dein Training auf 17 Uhr legen?</div>
      <div className="mt-2 ml-auto w-fit max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">Ja, gern</div>
      <div className="mt-3 flex items-center gap-2 rounded-lg bg-secondary/70 px-3 py-2 text-sm text-muted-foreground">
        Frag mich alles… <span className="ml-auto grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground"><ArrowUp className="h-3.5 w-3.5" /></span>
      </div>
    </div>
  );
}
