// Aussehen der Website: Hell/Dunkel, Akzentfarbe, Textgröße und Ecken-Stil.
// Jede Änderung wirkt sofort als Vorschau auf der ganzen Seite; gespeichert wird erst mit „Übernehmen“.
import { COLOR_THEMES, applyColorTheme, getColorTheme, type ColorThemeId } from "@/lib/colorTheme";

export type Mode = "light" | "dark" | "system";
export type TextSize = "sm" | "md" | "lg" | "xl";
export type UiStyle = "rounded" | "soft" | "crisp";
export type Appearance = { mode: Mode; color: ColorThemeId; text: TextSize; style: UiStyle };

export const MODE_KEY = "mythos.theme.system"; // gleicher Schlüssel wie next-themes in App.tsx
const TEXT_KEY = "mythos_text_size";
const STYLE_KEY = "mythos_ui_style";

export const TEXT_SIZES: { id: TextSize; label: string; px: number }[] = [
  { id: "sm", label: "Klein", px: 15 },
  { id: "md", label: "Standard", px: 16 },
  { id: "lg", label: "Groß", px: 17.5 },
  { id: "xl", label: "Sehr groß", px: 19 },
];
export const UI_STYLES: { id: UiStyle; label: string; radius: string }[] = [
  { id: "rounded", label: "Rund", radius: "1.25rem" },
  { id: "soft", label: "Weich", radius: "0.75rem" },
  { id: "crisp", label: "Kantig", radius: "0.375rem" },
];
/** Volltonfarbe je Farbthema (für die Farbpunkte – keine Verläufe). */
export const THEME_DOT: Record<ColorThemeId, string> = {
  olive: "hsl(78 32% 48%)", terracotta: "hsl(15 70% 56%)", christmas: "hsl(355 70% 50%)",
  ocean: "hsl(215 70% 54%)", rose: "hsl(345 62% 56%)", violet: "hsl(258 62% 60%)",
};

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* privat */ } };

export function savedAppearance(): Appearance {
  const mode = read(MODE_KEY);
  const text = read(TEXT_KEY);
  const style = read(STYLE_KEY);
  return {
    mode: mode === "light" || mode === "dark" ? mode : "system",
    color: getColorTheme(),
    text: TEXT_SIZES.some((t) => t.id === text) ? (text as TextSize) : "md",
    style: UI_STYLES.some((s) => s.id === style) ? (style as UiStyle) : "rounded",
  };
}

/** Textgröße und Ecken-Stil auf <html> setzen (Farbe macht applyColorTheme, Hell/Dunkel next-themes). */
export function applyTextAndStyle(a: Pick<Appearance, "text" | "style">) {
  const root = document.documentElement;
  root.dataset.text = a.text;
  root.dataset.ui = a.style;
}

/** Vorschau ohne zu speichern. setMode kommt von next-themes (setTheme). */
export function previewAppearance(a: Appearance, setMode: (m: Mode) => void) {
  document.documentElement.dataset.theme = a.color;
  applyTextAndStyle(a);
  setMode(a.mode);
}

export function saveAppearance(a: Appearance, setMode: (m: Mode) => void) {
  applyColorTheme(a.color);
  write(TEXT_KEY, a.text);
  write(STYLE_KEY, a.style);
  applyTextAndStyle(a);
  setMode(a.mode);
  window.dispatchEvent(new Event("mythos-prefs")); // gleich mit dem Konto abgleichen
}

/** Textgröße für den Konto-Abgleich (iPhone hat dieselben vier Stufen). */
export const getTextSize = (): TextSize => savedAppearance().text;
export function setTextSize(text: TextSize) {
  write(TEXT_KEY, text);
  document.documentElement.dataset.text = text;
}

/** Wie viele Einstellungen weichen vom gespeicherten Stand ab? */
export function changedCount(a: Appearance, b: Appearance): number {
  return (["mode", "color", "text", "style"] as const).filter((k) => a[k] !== b[k]).length;
}

export const colorLabel = (id: ColorThemeId) => COLOR_THEMES.find((t) => t.id === id)?.label ?? id;
