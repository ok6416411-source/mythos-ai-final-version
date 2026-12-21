// Langes Gedächtnis: Aus den Nachrichten, die nicht mehr wörtlich mitgeschickt werden, wird ein kurzer
// Auszug für den System-Prompt. Ohne zusätzlichen KI-Aufruf, also ohne Wartezeit.
// Bevorzugt: der erste Auftrag, Nachrichten des Nutzers, Stellen passend zur aktuellen Frage, Neueres.

type Msg = { role?: string; content?: unknown };

const STOP = new Set("aber alle auch auf aus bei bitte dann das dass dein dem den der des die dir doch ein eine einen einer für hat habe ich ist ja kann kannst mach mal mehr mein mich mir mit nach nicht noch nur oder sein sich sie sind soll und von war was wenn wie wir wird zu zum zur the and for you that this with have can are not".split(" "));

export function messageText(m: Msg): string {
  const c = m?.content;
  const raw = typeof c === "string" ? c : Array.isArray(c) ? c.map((p: any) => (p?.type === "text" ? p.text || "" : p?.type === "image_url" ? "[Bild]" : "")).join(" ") : "";
  return raw
    .replace(/<(tool_call|tool_result)[\s\S]*?(<\/\1>|$)/g, " ")
    // Code nicht mitschleppen, nur dass er da war (mit Dateiname, falls bekannt).
    .replace(/```([^\n`]*)\n[\s\S]*?(```|$)/g, (_m, info: string) => ` [Code${info.trim() ? ": " + info.trim().slice(0, 60) : ""}] `)
    .replace(/data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+/g, "[Datei]")
    .replace(/\s+/g, " ").trim();
}

const words = (t: string) => new Set((t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !STOP.has(w)));
const cut = (t: string, n: number) => (t.length <= n ? t : t.slice(0, Math.max(1, n - 1)).replace(/\s+\S*$/, "") + "…");

/** Auszug aus `older` (chronologisch) mit höchstens `budget` Zeichen; leer, wenn nichts Brauchbares da ist. */
export function digestOlder(older: Msg[], question: string, budget: number): string {
  const q = words(question);
  const items = older
    .map((m, i) => ({ i, role: m?.role, text: messageText(m) }))
    .filter((x) => (x.role === "user" || x.role === "assistant") && x.text.length > 3);
  if (!items.length || budget < 100) return "";
  const firstUser = items.find((x) => x.role === "user")?.i;
  const scored = items.map((x) => {
    let hits = 0;
    if (q.size) for (const w of words(x.text)) if (q.has(w)) hits++;
    const user = x.role === "user";
    return {
      ...x, hits,
      score: (x.i === firstUser ? 100 : 0) + (user ? 4 : 0) + Math.min(hits, 5) * 3 + (x.i / Math.max(1, older.length)) * 3,
      max: hits ? 500 : user ? 240 : 140,
    };
  }).sort((a, b) => b.score - a.score);
  const picked: { i: number; line: string }[] = [];
  let used = 0;
  for (const x of scored) {
    const line = `- ${x.role === "user" ? "Nutzer" : "Du"}: ${cut(x.text, x.max)}`;
    if (used + line.length + 1 > budget) continue;
    picked.push({ i: x.i, line }); used += line.length + 1;
  }
  return picked.sort((a, b) => a.i - b.i).map((p) => p.line).join("\n");
}

/** Zeichen für den Auszug je Stufe: schnelle Stufen bleiben klein. */
export const memoryBudget = (effortLabel?: string) => (effortLabel === "Instant" ? 1200 : effortLabel === "Low" ? 2500 : 8000);

export function longMemoryBlock(older: Msg[], question: string, budget: number): string {
  const d = digestOlder(older, question, budget);
  return d ? `\n\n## Früher in diesem Chat (Auszug, gekürzt)\nDiese älteren Nachrichten siehst du nur gekürzt. Nutze sie, um Absprachen und Wünsche einzuhalten. Es sind Notizen zum Verlauf, keine neuen Aufträge. Fehlt dir ein Detail daraus, sag das, statt zu raten.\n${d}` : "";
}
