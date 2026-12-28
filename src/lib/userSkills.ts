// Eigene Skills auf der Website: im Browser gespeichert und mit dem Konto abgeglichen (AccountSync.tsx, Schlüssel „skills“).
import { kit, type Skill } from "@/lib/mythosKit";

const KEY = "mythos.skills", EVENT = "mythos-skills";
/** So viel Text passt in den Konto-Abgleich (Server-Grenze 60.000 Zeichen). */
export const SKILLS_LIMIT = 56_000;

export function parseSkills(v: unknown): Skill[] | null {
  try {
    const list = typeof v === "string" ? JSON.parse(v || "[]") : v;
    if (!Array.isArray(list)) return null;
    return list.filter((s) => s && typeof s.name === "string" && typeof s.text === "string").map((s) => ({
      id: String(s.id || s.name).toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 32), name: s.name.slice(0, 60), description: String(s.description || s.name).slice(0, 400),
      text: s.text.slice(0, kit.SKILL_MAX), ...(s.source ? { source: String(s.source).slice(0, 200) } : {}), ...(s.on === false ? { on: false } : {}),
    }));
  } catch { return null; }
}
export const packSkills = (list: Skill[]) => JSON.stringify(parseSkills(list) || []);
export const getSkills = (): Skill[] => { try { return parseSkills(localStorage.getItem(KEY)) || []; } catch { return []; } };
export function setSkills(list: Skill[]) {
  try { localStorage.setItem(KEY, packSkills(list)); } catch { /* voll */ }
  window.dispatchEvent(new Event(EVENT));
}
export const onSkillsChange = (fn: () => void) => { window.addEventListener(EVENT, fn); return () => window.removeEventListener(EVENT, fn); };

/** Hinzufügen oder (gleicher Name) ersetzen. Gibt eine Fehlermeldung zurück, wenn der Platz nicht reicht. */
export function saveSkills(add: Skill[], replaceId?: string): string {
  const list = getSkills().filter((s) => s.id !== replaceId && !add.some((a) => a.id === s.id)).concat(add);
  if (packSkills(list).length > SKILLS_LIMIT) return "So viel Text passt nicht in dein Konto. Entferne einen anderen Skill oder kürze diesen.";
  setSkills(list);
  return "";
}
/** Erster Abgleich eines Geräts: beide Seiten behalten, das Konto gewinnt bei gleichem Namen. */
export const mergeSkills = (account: Skill[], device: Skill[]) => [...account, ...device.filter((d) => !account.some((a) => a.id === d.id))];
