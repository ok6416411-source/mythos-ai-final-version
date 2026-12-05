export const COLOR_THEMES = [
  { id: "olive", label: "Olivgrün", swatch: "hsl(78 32% 48%)" },
  { id: "terracotta", label: "Terrakotta", swatch: "hsl(15 70% 58%)" },
  { id: "christmas", label: "Weihnachten", swatch: "linear-gradient(135deg, hsl(355 70% 50%), hsl(140 45% 38%))" },
  { id: "ocean", label: "Blau", swatch: "hsl(215 70% 56%)" },
  { id: "rose", label: "Rosé", swatch: "hsl(345 65% 60%)" },
] as const;
export type ColorThemeId = (typeof COLOR_THEMES)[number]["id"];
const KEY = "mythos_color_theme";
export const getColorTheme = (): ColorThemeId => {
  const v = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
  return (COLOR_THEMES.some(t => t.id === v) ? v : "olive") as ColorThemeId;
};
export const applyColorTheme = (id: ColorThemeId) => {
  document.documentElement.dataset.theme = id;
  try { localStorage.setItem(KEY, id); } catch { /* ignore */ }
};
