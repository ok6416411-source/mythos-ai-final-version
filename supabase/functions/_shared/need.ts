// Wie viel braucht diese Nachricht? Entscheidet still im Hintergrund, bevor ein Modell startet:
// - "simple": kurze Frage oder Plaudern → schnellstes Modell, kleiner Prompt, Antwort sofort.
// - "hard":   bauen, programmieren, Fehler beheben, gründlich analysieren → stärkstes Modell, volle Regeln, viel Platz.
// - "normal": alles dazwischen.
// Reines TypeScript ohne Deno-Importe (Tests: src/test/need.test.ts).

export type Need = "simple" | "normal" | "hard";

// Wortanfänge ohne \b am Ende: „baue“, „erstelle“, „programmierst“. \b versagt bei Umlauten, darum (?<!\p{L}).
const MAKE = /(?<!\p{L})(?:bau(?:e|en|st|t|mir)?(?!\p{L})|erstell|programmier|entwickl|entwirf|entwerf|implementier|generier|schreib|mach(?:e|st|en)?(?!\p{L})|code(?!\p{L})|zeichne|animier|designe|gestalte|erweiter|ergänz|füg(?:e)?(?!\p{L})|änder|ersetz|verbesser|optimier|überarbeit|refactor|build(?!\p{L})|create|implement|write|make(?!\p{L}))/iu;
const FIX = /(?<!\p{L})(?:fix(?:e|en|t)?(?!\p{L})|beheb|reparier|debug|korrigier)/iu;
const THING = /datei|(?<!\p{L})code|skript|script|html|css|webseite|website|landingpage|(?<!\p{L})apps?(?!\p{L})|spiel|game|plugin|(?<!\p{L})bot(?!\p{L})|(?<!\p{L})mod(?!\p{L})|datapack|bbmodel|blockbench|modell|animation|projekt|programm|dashboard|shop|backend|datenbank|widget|editor|simulat|clone|klon|rechner|\.(?:js|ts|tsx|py|java|html|css|json|bbmodel|md|csv|svg)(?!\p{L})/iu;
const DEEP = /(?<!\p{L})(?:analysier|beweis|leite .{0,40} her(?!\p{L})|businessplan|geschäftsplan|aufsatz|essay|hausarbeit|facharbeit|referat|erörterung|konzept|architektur|strategie|gründlich|ausführlich|schritt für schritt|vollständig|komplett|step by step|in detail)/iu;
const TRACE = /```|Traceback \(most recent|\bat [\w$.<>]+ ?\([^)]*:\d+|(?:Error|Exception): |<\/?(?:html|body|div|script)\b/;
const CHANGE = /(?<!\p{L})(?:mach|änder|füg|ergänz|ersetz|entfern|lösch|verschieb|vergrößer|verkleiner|beheb|fix|korrigier|verbesser|jetzt noch|noch (?:ein|mehr)|weiter(?!\p{L})|geht nicht|klappt nicht|funktioniert nicht|kaputt|fehler|bug|falsch|größer|kleiner|schneller|langsamer|farbe|statt)/iu;
const ABOUT_MYTHOS = /mythos|was kannst du|kannst du (?:auch )?(?:bilder|videos|dateien|musik|apps|webseiten)|deine (?:funktionen|fähigkeiten|befehle)|welche (?:modelle|befehle|funktionen|connector)|wer bist du|slash|connector|konnektor|(?<!\p{L})abo(?!\p{L})|(?<!\p{L})tarif|(?<!\p{L})token|(?<!\p{L})(?:claude|chatgpt|gpt|gemini|copilot|grok|llama|deepseek|opus|sonnet|haiku)(?!\p{L})|(?:besser|schlechter|stärker|schlauer|schneller) als du|vergleich dich/iu;

/** Steckt in der letzten Antwort eine Datei oder ein längerer Code-Block? Dann ist „mach es blau“ eine Code-Aufgabe. */
export const hasBigCode = (answer: string): boolean => {
  const m = /```[\s\S]*/.exec(String(answer || ""));
  return !!m && m[0].length > 900;
};

/** Rückmeldungen, die die App selbst schickt (Werkzeug-Ergebnis, nächster Schritt) – keine neue Bitte des Nutzers. */
const AUTO = /^\s*(?:<tool_result|Ergebnis von Werkzeug|Werkzeug-Ergebnis|Weiter: |Weiter mit Schritt |Das ist das Ergebnis deines|Dein Werkzeug-)/;
export const isAutoMessage = (text: string): boolean => AUTO.test(String(text || ""));

export function needOf(text: string, ctx: { lastAnswer?: string; hasMedia?: boolean } = {}): Need {
  const raw = String(text || "").trim();
  // Ein Ziel ist immer Arbeit in mehreren Schritten.
  if (/^\/(?:goal|ziel)\s+\S/i.test(raw)) return "hard";
  const t = raw;
  if (!t || AUTO.test(t)) return "normal";
  if (TRACE.test(t) || t.length > 1200) return "hard";
  if ((MAKE.test(t) || FIX.test(t)) && THING.test(t)) return "hard";
  if (hasBigCode(ctx.lastAnswer || "") && CHANGE.test(t)) return "hard";
  if (DEEP.test(t) && t.length > 25) return "hard";
  if (ctx.hasMedia || t.startsWith("/") || t.length > 220 || MAKE.test(t) || FIX.test(t)) return "normal";
  return "simple";
}

/** Fragen über Mythos selbst (Modelle, Tarife, Funktionen) brauchen den vollen Katalog, auch wenn sie kurz sind. */
export const asksAboutMythos = (text: string): boolean => ABOUT_MYTHOS.test(String(text || ""));

/** Internet nur bei Bau-Aufträgen auslassen, wenn niemand ausdrücklich danach fragt („Spiel mit einer Figur“ braucht keine Suche). */
export const wantsWebExplicitly = (text: string): boolean =>
  /https?:\/\/|(?<!\p{L})(?:such(?:e|en)?(?!\p{L})|google|recherchier|im internet|im netz|online nach|schau nach|aktuelle?[nrs]?(?!\p{L})|neueste|neuste|news|nachrichten)/iu.test(String(text || ""));

/** Kurzform der Oberflächen-Anleitung für einfache Fragen (die lange Fassung hat über 8.000 Zeichen). */
const UI_SHORT = `## Bausteine im Chat (Kurzfassung)
Wenn es wirklich hilft, setzt du nach dem Text einen Codeblock mit der Sprache mythos-ui und gültigem JSON:
- Foto aus dem Internet: {"type":"image","image":"Wikipedia-Titel","caption":"…"}; mehrere: {"type":"gallery","items":[{"image":"…","caption":"…"}]}. Nutze das von selbst bei Personen, Orten, Tieren, Dingen und „Wie sieht … aus?“. Keine Fotos bei Krankheiten, Verletzungen oder Körperteilen.
- Rückfrage: {"type":"question","question":"…","options":["…","…"]} · Vergleich: {"type":"table","columns":["…"],"rows":[["…"]]} · Formel: {"type":"formula","tex":"…"}
- Will jemand ein Spiel spielen: nur {"type":"gamesetup"}.
Alles andere beantwortest du als normalen Text. Sag nie, dass du keine Bilder zeigen kannst.`;
const HEAVY = ["## Deine Fähigkeiten (Mythos)", "## Arbeitsweise", "## Selbstständig weiterarbeiten", "## Dateien schicken"];

/** Hinweise der Apps für kurze Fragen eindampfen: weniger Tokens und ein früheres erstes Wort. Eigene Anweisungen,
 *  Projekt, Werkzeuge und Ziele bleiben unverändert. Gekürzt werden nur Nachrichten, die von den Apps stammen. */
export function shortHints<T extends { role?: string; content?: unknown }>(messages: T[]): T[] {
  return messages.map((m) => {
    if (m?.role !== "system" || typeof m.content !== "string" || !m.content.includes("## ")) return m;
    const parts = m.content.split(/\n(?=## )/);
    const kept = parts.map((p) => HEAVY.some((h) => p.startsWith(h)) ? "" : p.startsWith("## Intelligente Oberfläche") ? UI_SHORT + "\n" : p).filter(Boolean);
    return kept.length === parts.length && !m.content.includes("## Intelligente Oberfläche") ? m : { ...m, content: kept.join("\n") };
  });
}
