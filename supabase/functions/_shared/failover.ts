// Ausfallschutz mitten in der Antwort: Hört ein Anbieter (Offload Cloud oder einer der eigenen) auf zu liefern –
// Fehler, Verbindungsabbruch oder minutenlang nichts –, bricht die Anfrage nicht ab. Der schnellste andere Anbieter
// schreibt im selben Stream genau dort weiter, wo der erste stehen geblieben ist. Gilt für Website, iPhone-App,
// Mythos Code und CLI, weil alle über aiChat() laufen.
import { cleanHead } from "./continueStream.ts";

export const MAX_SWITCHES = 2;
export const STALL_MS = 45_000;
export const RESUME_PROMPT =
  "Der vorige KI-Anbieter ist mitten in deiner Antwort ausgefallen. Schreib EXAKT ab dem letzten Zeichen deiner bisherigen Antwort weiter: " +
  "keine Einleitung, nichts wiederholen, keinen neuen ```-Block öffnen, wenn du noch mitten im Code bist.";

const enc = new TextEncoder();
const delta = (content: string) => enc.encode(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content } }] })}\n\n`);

type Next = (body: Record<string, any>) => Promise<Response>;

/** Anfrage für den Ersatz-Anbieter: von vorn (noch nichts geschrieben) oder ab dem bisherigen Text weiter. */
export function resumeBody(body: Record<string, any>, text: string): Record<string, any> {
  if (!text) return body;
  const messages = Array.isArray(body.messages) ? body.messages : [];
  return { ...body, messages: [...messages, { role: "assistant", content: text }, { role: "user", content: RESUME_PROMPT }] };
}

/** Streaming-Antwort mit Ausfallschutz umhüllen. */
export function resilientStream(first: Response, body: Record<string, any>, next: Next, opts: { stallMs?: number; maxSwitches?: number } = {}): Response {
  if (!first.body) return first;
  const stallMs = opts.stallMs ?? STALL_MS, maxSwitches = opts.maxSwitches ?? MAX_SWITCHES;
  let current: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let cancelled = false;

  const out = new ReadableStream<Uint8Array>({
    async start(c) {
      let text = "", finished = false, sawTool = false;
      let src: ReadableStream<Uint8Array> | null = first.body;
      for (let attempt = 0; src && !cancelled; attempt++) {
        const before = attempt === 0 ? null : text;
        let head: string | null = before == null ? null : "";
        const flushHead = () => {
          if (head == null) return;
          const h = cleanHead(before || "", head); head = null;
          if (h) { text += h; c.enqueue(delta(h)); }
        };
        const line = (raw: string) => {
          const l = raw.trim();
          if (!l) return;
          if (!l.startsWith("data:")) { c.enqueue(enc.encode(l + "\n\n")); return; }
          const data = l.slice(5).trim();
          if (data === "[DONE]") { finished = true; return; }
          let j: any = null;
          try { j = JSON.parse(data); } catch { c.enqueue(enc.encode(l + "\n\n")); return; }
          const ch = j?.choices?.[0];
          if (ch?.finish_reason) finished = true;
          if (ch?.delta?.tool_calls) sawTool = true;
          const d = ch?.delta?.content;
          if (head != null && typeof d === "string") { head += d; if (head.length >= 120) flushHead(); return; }
          if (typeof d === "string") text += d;
          c.enqueue(enc.encode("data: " + data + "\n\n"));
        };

        const reader = src.getReader();
        current = reader;
        const dec = new TextDecoder();
        let buf = "", broken = false;
        try {
          while (!cancelled) {
            let timer: ReturnType<typeof setTimeout> | undefined;
            const stall = new Promise<"stall">((r) => { timer = setTimeout(() => r("stall"), stallMs); });
            const got = await Promise.race([reader.read(), stall]).finally(() => clearTimeout(timer));
            if (got === "stall") { broken = true; reader.cancel().catch(() => {}); break; }
            if (got.done) break;
            buf += dec.decode(got.value, { stream: true });
            let i;
            while ((i = buf.indexOf("\n")) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); }
          }
          buf += dec.decode();
          if (buf.trim()) line(buf);
        } catch {
          broken = true;
        }
        flushHead();
        // Ohne Abschluss (kein finish_reason, kein [DONE]) zu Ende = abgebrochen.
        if (!finished && !cancelled) broken = true;
        if (!broken || cancelled || sawTool || attempt >= maxSwitches) break;

        console.warn(`[ai] Anbieter ausgefallen nach ${text.length} Zeichen – nächster Anbieter macht weiter`);
        src = null;
        try {
          const r = await next(resumeBody(body, text));
          if (r.ok && r.body) src = r.body; else await r.body?.cancel().catch(() => {});
        } catch { /* kein Ersatz erreichbar */ }
      }
      if (!cancelled) {
        try { c.enqueue(enc.encode("data: [DONE]\n\n")); c.close(); } catch { /* schon zu */ }
      }
    },
    cancel() {
      cancelled = true;
      current?.cancel().catch(() => {});
    },
  });
  const headers = new Headers(first.headers);
  headers.delete("content-length");
  return new Response(out, { status: first.status, headers });
}
