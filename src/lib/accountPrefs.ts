// Abgleich von eigenen Anweisungen und Projekten mit dem Konto (AccountSync.tsx).
// Übertragen wird Text; Projekte als JSON-Text, damit iPhone, Website und Mythos Code dasselbe Format haben.
import type { Project } from "./chatPrefs";

export type Entry = { value: unknown; at: number };

export function parseProjects(v: unknown): Project[] | null {
  try {
    const list = typeof v === "string" ? JSON.parse(v) : v;
    if (!Array.isArray(list)) return null;
    return list.filter((p) => p && typeof p.id === "string" && typeof p.name === "string").map((p) => ({
      id: p.id, name: p.name.slice(0, 80), instructions: String(p.instructions || "").slice(0, 4000),
      chatIds: Array.isArray(p.chatIds) ? p.chatIds.filter((c: unknown) => typeof c === "string") : [], createdAt: Number(p.createdAt) || 0,
    }));
  } catch { return null; }
}
export const packProjects = (list: Project[]) => JSON.stringify(parseProjects(list) || []);

/** Erster Abgleich eines Geräts: nichts verlieren – Projekte beider Seiten zusammenführen (Konto zuerst). */
export function mergeProjects(account: Project[], device: Project[]): Project[] {
  const out = account.map((p) => {
    const d = device.find((x) => x.id === p.id);
    return d ? { ...p, instructions: p.instructions || d.instructions, chatIds: [...new Set([...p.chatIds, ...d.chatIds])] } : p;
  });
  return [...out, ...device.filter((d) => !account.some((p) => p.id === d.id))];
}
/** Erster Abgleich: beide Texte behalten, wenn sie verschieden sind. */
export function mergeInstructions(account: string, device: string): string {
  const a = account.trim(), d = device.trim();
  return !a || d.includes(a) ? d : !d || a.includes(d) ? a : a + "\n" + d;
}

/** Was dieses Gerät hochlädt. Leere Werte beim allerersten Mal weglassen, sonst überschreiben sie das Konto. */
export function outgoing(local: Record<string, unknown>, seen: Record<string, Entry>, now: number): Record<string, Entry> {
  const out: Record<string, Entry> = {};
  for (const [k, v] of Object.entries(local)) {
    if (v === undefined) continue;
    if (!seen[k]) { if (v !== "" && v !== "[]") out[k] = { value: v, at: 1 }; }
    else out[k] = seen[k].value === v ? seen[k] : { value: v, at: Math.max(now, seen[k].at + 1) };
  }
  return out;
}
/** Gilt der Stand aus dem Konto? Neuer – oder dieses Gerät gleicht zum ersten Mal ab. */
export const takeRemote = (r: Entry | undefined, out: Entry | undefined, seen: Entry | undefined) =>
  !!r && (!out || r.at > out.at || (!seen && r.value !== out.value));
