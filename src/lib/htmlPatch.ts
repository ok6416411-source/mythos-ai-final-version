// Gezielte Änderungen an einer Datei (SUCHEN/ERSETZEN-Blöcke) statt die ganze Datei neu zu schreiben.
// Format, das die KI liefert:
//   <<<<<<< SUCHEN
//   alter Text (exakt aus der Datei)
//   =======
//   neuer Text
//   >>>>>>> ERSETZEN

import { kit } from "@/lib/mythosKit";

export type Edit = { search: string; replace: string };
export type PatchResult = { html: string; applied: number; failed: Edit[] };

// Lesen und Anwenden liegt im gemeinsamen Baukasten (agentkit.js), damit Chat, App-Builder und iPhone dasselbe tun.
export const parseEdits = (text: string): Edit[] => kit.parseEdits(text);
/** Wie viele Blöcke wurden schon begonnen (für die Live-Anzeige)? */
export const countEditStarts = (text: string) => kit.editStarts(text);
/** Enthält die Antwort (auch unfertige) Änderungs-Blöcke? */
export const hasEditMarkers = (text: string) => kit.editStarts(text) > 0;
/** Eine Änderung anwenden; null = Stelle nicht (eindeutig) gefunden. */
export const applyEdit = (src: string, e: Edit): string | null => kit.applyEdit(src, e);

/** Alle Änderungen der Reihe nach anwenden; was nicht passt, wird gesammelt (der Rest gilt trotzdem). */
export function applyEdits(src: string, edits: Edit[]): PatchResult {
  let html = src, applied = 0;
  const failed: Edit[] = [];
  for (const e of edits) {
    if (e.search === e.replace) continue;
    const next = applyEdit(html, e);
    if (next == null) failed.push(e); else { html = next; applied++; }
  }
  return { html, applied, failed };
}

/** Grobe Zahl geänderter Zeilen (für „12 Zeilen geändert“). */
export function changedLines(a: string, b: string): number {
  const A = a.split("\n"), B = b.split("\n");
  let s = 0; while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let ea = A.length, eb = B.length; while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) { ea--; eb--; }
  const setA = new Map<string, number>(); for (let i = s; i < ea; i++) setA.set(A[i], (setA.get(A[i]) || 0) + 1);
  let same = 0; for (let i = s; i < eb; i++) { const n = setA.get(B[i]) || 0; if (n) { same++; setA.set(B[i], n - 1); } }
  return Math.max(ea - s, eb - s) - same;
}

/** Nachricht an die KI, wenn Blöcke nicht gepasst haben. */
export function repairPrompt(failed: Edit[]): string {
  return "Diese SUCHEN-Blöcke wurden in der aktuellen index.html NICHT (eindeutig) gefunden – sie müssen Zeichen für Zeichen einem Stück der Datei entsprechen und dürfen nur einmal vorkommen:\n\n" +
    failed.slice(0, 6).map((f, i) => `Block ${i + 1}:\n${f.search.slice(0, 600)}`).join("\n\n") +
    "\n\nSchau in die aktuelle Datei oben und sende NUR diese Änderungen noch einmal als SUCHEN/ERSETZEN-Blöcke, mit exakt kopiertem SUCHEN-Text (2–6 Zeilen, eindeutig). Alle anderen Änderungen sind schon übernommen – nicht wiederholen.";
}
