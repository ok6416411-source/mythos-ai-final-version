// Farbthemen: Klasse data-theme auf <html>, Werte stehen in src/index.css. Alle Farben sind matt und verblasst.
export const COLOR_THEMES = [
  { id: "graphit", label: "Graphit", swatch: "hsl(40 8% 40%)" },
  { id: "olive", label: "Salbei", swatch: "hsl(94 16% 50%)" },
  { id: "terracotta", label: "Ton", swatch: "hsl(18 36% 55%)" },
  { id: "christmas", label: "Ziegel", swatch: "hsl(5 38% 52%)" },
  { id: "ocean", label: "Schiefer", swatch: "hsl(212 26% 54%)" },
  { id: "rose", label: "Altrosa", swatch: "hsl(342 28% 59%)" },
  { id: "violet", label: "Pflaume", swatch: "hsl(266 22% 59%)" },
] as const;
export type ColorThemeId = (typeof COLOR_THEMES)[number]["id"];
const KEY = "mythos_color_theme";
const LOOK = "mythos_look"; // Stand des Designs: 2 = matt
export const getColorTheme = (): ColorThemeId => {
  if (typeof localStorage === "undefined") return "graphit";
  try {
    const v = localStorage.getItem(KEY);
    // Olivgrün war früher die Voreinstellung und wurde automatisch gespeichert: einmal auf das neue Graphit umstellen.
    if (localStorage.getItem(LOOK) !== "2") { localStorage.setItem(LOOK, "2"); if (v === "olive") { localStorage.setItem(KEY, "graphit"); return "graphit"; } }
    return (COLOR_THEMES.some(t => t.id === v) ? v : "graphit") as ColorThemeId;
  } catch { return "graphit"; }
};
export const applyColorTheme = (id: ColorThemeId) => {
  document.documentElement.dataset.theme = id;
  try { localStorage.setItem(KEY, id); } catch { /* ignore */ }
};
