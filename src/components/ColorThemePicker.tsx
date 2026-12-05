import { useState } from "react";
import { Check } from "lucide-react";
import { COLOR_THEMES, applyColorTheme, getColorTheme } from "@/lib/colorTheme";
import { cn } from "@/lib/utils";

/** Farbdesign-Auswahl: Karten mit Vorschau, Name und Haken. Wirkt sofort auf der ganzen Website. */
export default function ColorThemePicker({ className }: { className?: string }) {
  const [cur, setCur] = useState(getColorTheme());
  const pick = (id: (typeof COLOR_THEMES)[number]["id"]) => { applyColorTheme(id); setCur(id); };
  return (
    <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3", className)} role="radiogroup" aria-label="Farbthema">
      {COLOR_THEMES.map(t => {
        const on = cur === t.id;
        return (
          <button key={t.id} type="button" role="radio" aria-checked={on} aria-label={t.label} title={t.label}
            onClick={() => pick(t.id)}
            className={cn(
              "group relative flex flex-col gap-2 rounded-2xl border bg-card/60 p-2 text-left backdrop-blur transition-all duration-200",
              "hover:-translate-y-0.5 hover:bg-secondary active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on ? "border-primary shadow-[0_8px_24px_-8px_hsl(var(--primary)/0.55)] ring-1 ring-primary" : "border-border",
            )}>
            <span className="relative flex h-16 flex-col justify-end gap-1.5 overflow-hidden rounded-xl p-2.5" style={{ background: t.swatch }}>
              <span className="h-1.5 w-2/3 rounded-full bg-white/60" />
              <span className="h-1.5 w-2/5 rounded-full bg-white/35" />
              <span className={cn(
                "absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-white text-primary shadow transition-transform duration-200",
                on ? "scale-100" : "scale-0",
              )}><Check className="h-3 w-3" strokeWidth={3.5} /></span>
            </span>
            <span className="px-1 pb-0.5 text-sm font-medium">{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}
