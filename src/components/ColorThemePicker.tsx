import { useState } from "react";
import { COLOR_THEMES, applyColorTheme, getColorTheme } from "@/lib/colorTheme";
import { cn } from "@/lib/utils";

export default function ColorThemePicker({ className }: { className?: string }) {
  const [cur, setCur] = useState(getColorTheme());
  return (
    <div className={cn("flex items-center gap-1.5", className)} role="radiogroup" aria-label="Farbthema">
      {COLOR_THEMES.map(t => (
        <button key={t.id} type="button" role="radio" aria-checked={cur === t.id} aria-label={t.label} title={t.label}
          onClick={() => { applyColorTheme(t.id); setCur(t.id); }}
          className={cn("h-6 w-6 rounded-full border-2 transition-transform hover:scale-110", cur === t.id ? "border-foreground" : "border-transparent")}
          style={{ background: t.swatch }} />
      ))}
    </div>
  );
}
