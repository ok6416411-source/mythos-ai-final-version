// Abgeschnittene Antworten serverseitig nahtlos fortsetzen (Website, iPhone-App, Gäste): Der Stream wird zeilenweise
// weitergereicht, "[DONE]" zurückgehalten, und wenn das Modell mitten im Code aufhört (Längenlimit, offener ```-Block,
// <html> ohne </html>), schreibt eine zweite Anfrage genau dort weiter – im selben Stream, in derselben Nachricht.
import { usageFromOpenAi, addUsage, type TokenUsage } from "./usageParse.ts";

export const MAX_SERVER_CONTINUE = 4;

export const CONTINUE_PROMPT =
  "Deine Antwort wurde abgeschnitten. Schreib EXAKT ab dem letzten Zeichen weiter: keine Einleitung, nichts wiederholen, " +
  "keinen neuen ```-Block öffnen (du bist noch mitten im Code). Schreib alles bis zum Ende vollständig und schließ am Ende alle offenen Blöcke und Tags.";

/** Ist die Antwort mittendrin abgebrochen? finish = finish_reason des Anbieters. */
export function looksCut(text: string, finish?: string | null): boolean {
  if (!text) return false;
  if (finish && /^(length|max_tokens|MAX_TOKENS)$/i.test(finish)) return true;
  const fences = (text.match(/^\s*```/gm) || []).length;
  if (fences % 2 === 1) return true;
  if (/<html[\s>]/i.test(text) && !/<\/html>/i.test(text)) return true;
  // Mitten im Satz/in der Liste aufgehört (z. B. „1. **tkinter“ oder „…zwei Dinge erfüllt sein:“).
  const prose = text.replace(/```[\s\S]*?```/g, "").trimEnd();
  if (((prose.match(/\*\*/g) || []).length) % 2 === 1) return true;
  if (/:$/.test(prose) && prose.length < 4000) return true;
  return /(^|\n)\s*(?:\d+\.|[-*])\s*$/.test(prose);
}

/** Anfang einer Fortsetzung säubern: neu geöffneten ```-Block im offenen Block und wiederholten Text entfernen. */
export function cleanHead(before: string, head: string): string {
  const open = ((before.match(/^\s*```/gm) || []).length) % 2 === 1;
  let h = open ? head.replace(/^\s*```[\w+#.-]*[^\n]*\n/, "") : head;
  const tail = before.slice(-400);
  for (let k = Math.min(h.length, tail.length); k >= 8; k--) {
    if (tail.endsWith(h.slice(0, k))) { h = h.slice(k); break; }
  }
  return h;
}

type Pipe = { usage: TokenUsage | null; finish: string | null; text: string };
const enc = new TextEncoder();
const deltaEvent = (content: string) => enc.encode(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content } }] })}\n\n`);

/** Stream weiterreichen (ohne "[DONE]"). before = bisheriger Text: dann ist das eine Fortsetzung und ihr Anfang wird gesäubert. */
export async function pipeStream(src: ReadableStream<Uint8Array>, emit: (v: Uint8Array) => void, before?: string): Promise<Pipe> {
  const reader = src.getReader(), dec = new TextDecoder();
  let buf = "", usage: TokenUsage | null = null, finish: string | null = null, text = "";
  let head = before != null ? "" : null; // null = Kopf schon raus
  const flushHead = () => {
    if (head == null) return;
    const h = cleanHead(before || "", head); head = null;
    if (h) { text += h; emit(deltaEvent(h)); }
  };
  const line = (raw: string) => {
    const l = raw.trim();
    if (!l.startsWith("data:")) { if (l) emit(enc.encode(raw + "\n")); return; }
    const data = l.slice(5).trim();
    if (data === "[DONE]") return;
    let j: any = null;
    try { j = JSON.parse(data); } catch { emit(enc.encode(l + "\n\n")); return; }
    usage = usageFromOpenAi(j) ?? usage;
    const ch = j?.choices?.[0];
    if (ch?.finish_reason) finish = String(ch.finish_reason);
    const d = ch?.delta?.content;
    if (head != null && typeof d === "string") {
      head += d;
      if (head.length >= 180) flushHead();
      return;
    }
    if (typeof d === "string") text += d;
    emit(enc.encode("data: " + data + "\n\n"));
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); }
    }
    buf += dec.decode();
    if (buf.trim()) line(buf);
    flushHead();
  } finally { reader.releaseLock(); }
  return { usage, finish, text };
}

export { addUsage };
