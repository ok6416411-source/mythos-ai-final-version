// Ältere Versionen der Apps hielten kurze deutsche Sätze für eine andere Sprache („Na klar, bei dir?“ → Polnisch) und hängten
// „(Answer in Polski …)“ an. Steht in der Nachricht selbst klar Deutsches, fällt dieser Hinweis hier weg.
const NOTE = /\n*\(Answer in (?!English\b)[^\n]{2,40}, the language of my message[^\n]*\)/;
const GERMAN = /(?<!\p{L})(?:ich|nicht|ist|und|das|klar|bei|dir|dich|mich|lass|doch|schon|dann|gut|alles|auch|noch|wie|was|bitte|heute|jetzt|geht|gehts|läuft|passt|genau|danke|kein|keine|dein|deine|wir|uns|weiter|okay|mach|wieder|nochmal|gerade|nur|sag|warte)(?!\p{L})|ß/iu;

const clean = (t: string) => { const m = NOTE.exec(t); return m && m.index < 400 && GERMAN.test(t.slice(0, m.index)) ? t.slice(0, m.index) + t.slice(m.index + m[0].length) : t; };

/** Nur die neueste Nachricht des Nutzers; alles andere bleibt unverändert. */
export function dropWrongLang<T>(messages: T[]): T[] {
  if (!Array.isArray(messages)) return messages;
  const i = messages.map((m) => (m as { role?: string })?.role).lastIndexOf("user"); if (i < 0) return messages;
  const m = messages[i] as { content?: unknown }, c = m.content;
  if (typeof c === "string") { const n = clean(c); if (n === c) return messages; const out = messages.slice(); out[i] = { ...m, content: n } as T; return out; }
  if (!Array.isArray(c)) return messages;
  // Der Hinweis ist ein eigenes Textstück hinter der Nachricht.
  const texts = c.filter((x) => x?.type === "text" && typeof x.text === "string"), own = texts.map((x) => x.text).join("\n");
  if (clean(own) === own) return messages;
  const out = messages.slice();
  out[i] = { ...m, content: c.map((x) => (x?.type === "text" && typeof x.text === "string" ? { ...x, text: x.text.replace(NOTE, "").trim() } : x)).filter((x) => x?.type !== "text" || x.text) } as T;
  return out;
}
