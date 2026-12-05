export const COLOR_THEMES = [
  { id: "olive", label: "Olivgrün", swatch: "linear-gradient(135deg, hsl(80 32% 44%), hsl(62 40% 54%))" },
  { id: "terracotta", label: "Terrakotta", swatch: "linear-gradient(135deg, hsl(15 75% 58%), hsl(35 90% 60%))" },
  { id: "christmas", label: "Weihnachten", swatch: "linear-gradient(135deg, hsl(355 70% 50%), hsl(140 45% 38%))" },
  { id: "ocean", label: "Blau", swatch: "linear-gradient(135deg, hsl(220 70% 54%), hsl(200 70% 58%))" },
  { id: "rose", label: "Rosé", swatch: "linear-gradient(135deg, hsl(345 65% 58%), hsl(20 80% 64%))" },
  { id: "violet", label: "Violett", swatch: "linear-gradient(135deg, hsl(258 65% 60%), hsl(280 75% 72%))" },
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
