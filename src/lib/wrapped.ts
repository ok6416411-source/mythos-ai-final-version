// „Dein Mythos <Jahr>“ – Jahresrückblick wie Spotify Wrapped. Rechnet nur auf den eigenen Daten des Nutzers
// (Chats, Nachrichten, MythosAI-Tokens), die er ohnehin lesen darf. Reine Funktionen, damit sie testbar sind.
import { parseMythosId } from "@/lib/mythosModels";

export type WConv = { id: string; title: string | null; created_at: string; updated_at: string };
export type WMsg = { created_at: string; role: string; conversation_id: string };
export type WUsage = { total_tokens: number | null; model: string | null; source: string | null; created_at: string };

export type Ranked = { label: string; count: number; share: number };

export type Wrapped = {
  year: number;
  chats: number;
  questions: number;
  answers: number;
  tokens: number;
  activeDays: number;
  longestStreak: number;
  topDay: { date: string; count: number } | null;
  topMonth: { month: number; count: number } | null;
  months: number[];
  topWeekday: number | null;
  peakHour: number | null;
  chronotype: { title: string; line: string };
  topics: Ranked[];
  places: Ranked[];
  models: Ranked[];
  firstChat: { title: string; date: string } | null;
  longestChat: { title: string; count: number } | null;
  persona: { title: string; line: string };
  novels: number;
};

export const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export const WEEKDAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

/** Themen aus den Chat-Titeln. Reihenfolge = Vorrang, falls ein Titel zu mehreren passt. */
const TOPICS: [string, RegExp][] = [
  ["Minecraft", /minecraft|\bmc\b|mod\b|mods\b|fabric|forge\b|shader|server.?plugin|redstone/i],
  ["Spiele bauen", /spiel|game|snake|tetris|jump|platform|shooter|level|arcade|fortnite|domino/i],
  ["Code & Apps", /code|app\b|apps\b|html|css|java|python|react|swift|api|bug|fehler|build|git|deploy|website|programm|script|funktion|datenbank/i],
  ["Bilder & Design", /bild|grafik|logo|design|zeichn|poster|icon|svg|image|foto|wallpaper|farbe/i],
  ["Video & Musik", /video|film|musik|song|edit|tiktok|clip|animation|stimme|audio/i],
  ["Schule & Lernen", /schule|lern|hausaufgabe|mathe|physik|chemie|bio|deutsch|englisch|info\b|informatik|referat|klausur|test\b|vokabel|erklär/i],
  ["Fitness & Gesundheit", /fitness|training|sport|klimmz|liegest|muskel|ernähr|protein|abnehm|sixpack|calisthenics/i],
  ["Wetter & Alltag", /wetter|datum|uhr|termin|plan|einkauf|rezept|kochen|reise|urlaub/i],
  ["Texte & Sprache", /text|brief|mail|übersetz|translate|zusammenfass|aufsatz|gedicht|geschichte|story/i],
  ["Fragen & Wissen", /was ist|wer ist|wie |warum|wieso|frage|wissen|fakt/i],
];

const PLACE: Record<string, string> = { web: "Website & iPhone", code: "Mythos Code", cli: "Kommandozeile", discord: "Discord", api: "API", app: "iPhone-App" };

const PERSONAS: Record<string, { title: string; line: string }> = {
  "Minecraft": { title: "Die Blockschmiede", line: "Du baust Welten – Block für Block, Mod für Mod." },
  "Spiele bauen": { title: "Das Spielzimmer", line: "Wo andere spielen, baust du gleich das ganze Spiel." },
  "Code & Apps": { title: "Die Werkstatt", line: "Du fragst nicht lange. Du baust." },
  "Bilder & Design": { title: "Das Atelier", line: "Bei dir wird aus jeder Idee etwas zum Anschauen." },
  "Video & Musik": { title: "Das Studio", line: "Schnitt, Ton, Bewegung – du denkst in Szenen." },
  "Schule & Lernen": { title: "Die Bibliothek", line: "Du willst es nicht nur wissen. Du willst es verstehen." },
  "Fitness & Gesundheit": { title: "Das Trainingslager", line: "Jeder Tag ein Satz mehr – auch im Chat." },
  "Wetter & Alltag": { title: "Der Kompass", line: "Mythos ist dein Plan für den Tag." },
  "Texte & Sprache": { title: "Die Schreibstube", line: "Du feilst, bis jedes Wort sitzt." },
  "Fragen & Wissen": { title: "Das Labor", line: "Neugier ist dein Antrieb. Jede Antwort bringt die nächste Frage." },
};

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const inYear = (iso: string, year: number) => new Date(iso).getFullYear() === year;

function rank(counts: Map<string, number>, max = 5): Ranked[] {
  const total = [...counts.values()].reduce((a, b) => a + b, 0) || 1;
  return [...counts.entries()]
    .filter(([, c]) => c > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([label, count]) => ({ label, count, share: count / total }));
}

export function topicOf(title: string): string | null {
  for (const [label, re] of TOPICS) if (re.test(title)) return label;
  return null;
}

export function longestRun(days: string[]): number {
  const sorted = [...new Set(days)].sort();
  let best = 0, cur = 0, prev: number | null = null;
  for (const k of sorted) {
    const t = Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)) / 86_400_000;
    cur = prev !== null && t - prev === 1 ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = t;
  }
  return best;
}

export function chronotypeOf(hour: number | null): { title: string; line: string } {
  if (hour === null) return { title: "Noch offen", line: "Schreib Mythos öfter – dann wissen wir mehr." };
  if (hour >= 22 || hour < 4) return { title: "Nachteule", line: "Die besten Ideen kommen dir, wenn alle anderen schlafen." };
  if (hour < 10) return { title: "Frühaufsteher", line: "Noch vor dem ersten Kaffee hast du Mythos schon gefragt." };
  if (hour < 17) return { title: "Tagmensch", line: "Du arbeitest, wenn die Sonne scheint." };
  return { title: "Feierabend-Profi", line: "Nach der Schule oder Arbeit geht es bei dir erst richtig los." };
}

export function computeWrapped(year: number, convs: WConv[], msgs: WMsg[], usage: WUsage[]): Wrapped {
  const yConvs = convs.filter((c) => inYear(c.created_at, year) || inYear(c.updated_at, year));
  const yMsgs = msgs.filter((m) => inYear(m.created_at, year));
  const yUsage = usage.filter((u) => inYear(u.created_at, year));
  const asks = yMsgs.filter((m) => m.role === "user");

  const days = new Map<string, number>();
  const months = Array<number>(12).fill(0);
  const weekdays = Array<number>(7).fill(0);
  const hours = Array<number>(24).fill(0);
  for (const m of asks) {
    const d = new Date(m.created_at);
    const k = dayKey(d);
    days.set(k, (days.get(k) ?? 0) + 1);
    months[d.getMonth()]++;
    weekdays[d.getDay()]++;
    hours[d.getHours()]++;
  }
  const activeKeys = new Set(days.keys());
  for (const u of yUsage) activeKeys.add(dayKey(new Date(u.created_at)));

  const max = (arr: number[]) => (arr.some((n) => n > 0) ? arr.indexOf(Math.max(...arr)) : null);
  const topDayEntry = [...days.entries()].sort((a, b) => b[1] - a[1])[0];
  const topMonthIdx = max(months);
  const peakHour = max(hours);

  // Themen: jeder Chat zählt mit der Zahl seiner Fragen (mindestens 1).
  const perConv = new Map<string, number>();
  for (const m of asks) perConv.set(m.conversation_id, (perConv.get(m.conversation_id) ?? 0) + 1);
  const topicCounts = new Map<string, number>();
  for (const c of yConvs) {
    const t = topicOf(c.title || "");
    if (t) topicCounts.set(t, (topicCounts.get(t) ?? 0) + Math.max(1, perConv.get(c.id) ?? 0));
  }
  const topics = rank(topicCounts);

  const placeCounts = new Map<string, number>();
  const modelCounts = new Map<string, number>();
  let tokens = 0;
  for (const u of yUsage) {
    const n = Math.max(0, Number(u.total_tokens) || 0);
    tokens += n;
    const p = PLACE[(u.source || "").toLowerCase()];
    if (p) placeCounts.set(p, (placeCounts.get(p) ?? 0) + Math.max(n, 1));
    const fam = parseMythosId(u.model || "")?.family.label;
    if (fam) modelCounts.set(fam, (modelCounts.get(fam) ?? 0) + Math.max(n, 1));
  }

  const byCreated = [...yConvs].filter((c) => inYear(c.created_at, year)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const first = byCreated[0];
  const longest = [...perConv.entries()].sort((a, b) => b[1] - a[1])[0];
  const longestConv = longest ? yConvs.find((c) => c.id === longest[0]) : undefined;

  const persona = topics[0] ? PERSONAS[topics[0].label] : { title: "Das unbeschriebene Blatt", line: "Dein Mythos-Jahr hat gerade erst angefangen." };

  return {
    year,
    chats: yConvs.length,
    questions: asks.length,
    answers: yMsgs.filter((m) => m.role === "assistant").length,
    tokens,
    activeDays: activeKeys.size,
    longestStreak: longestRun([...activeKeys]),
    topDay: topDayEntry ? { date: topDayEntry[0], count: topDayEntry[1] } : null,
    topMonth: topMonthIdx === null ? null : { month: topMonthIdx, count: months[topMonthIdx] },
    months,
    topWeekday: max(weekdays),
    peakHour,
    chronotype: chronotypeOf(peakHour),
    topics,
    places: rank(placeCounts, 4),
    models: rank(modelCounts, 3),
    firstChat: first ? { title: first.title || "Ohne Titel", date: first.created_at } : null,
    longestChat: longestConv && longest ? { title: longestConv.title || "Ohne Titel", count: longest[1] } : null,
    persona,
    // Ein Roman hat etwa 100.000 Wörter ≈ 130.000 Tokens.
    novels: Math.round((tokens / 130_000) * 10) / 10,
  };
}

/** Kurze, menschliche Zahl: 1.234 · 12,3 Tsd. · 1,7 Mio. */
export function niceNumber(n: number): string {
  if (n >= 1e6) return (n / 1e6).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " Mio.";
  if (n >= 1e5) return Math.round(n / 1e3).toLocaleString("de-DE") + " Tsd.";
  return Math.round(n).toLocaleString("de-DE");
}

/** Welches Jahr gezeigt wird: im Januar noch das alte, sonst das laufende. */
export function wrappedYear(now = new Date()): number {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

/** Ab 1. Dezember bis Ende Januar wird der Rückblick im Chat angeboten. */
export function wrappedSeason(now = new Date()): boolean {
  return now.getMonth() === 11 || now.getMonth() === 0;
}
