// Mythos bekommt Werkzeuge als Text beschrieben und soll sie als <tool_call>{…}</tool_call> aufrufen. Manche Modelle
// (vor allem gpt-oss) schicken den Aufruf trotzdem im eigenen Format des Anbieters: als `tool_calls` oder, weil gar keine
// Werkzeuge angemeldet waren, als Fehler mit `failed_generation`. Für die Clients sah das wie eine leere Antwort aus.
// Hier wird daraus wieder der Text, den alle Clients verstehen.

const enc = new TextEncoder();
type Call = { name: string; args: string };

function callText(name: string, args: unknown): string {
  const clean = name.replace(/^functions?\./, "").replace(/<\|.*$/s, "").trim();
  let a: unknown = args;
  for (let i = 0; i < 2 && typeof a === "string"; i++) { try { a = JSON.parse(a || "{}"); } catch { break; } }
  // Manche Modelle packen den ganzen Aufruf noch einmal in die Argumente.
  const inner = a as { name?: unknown; arguments?: unknown } | null;
  if (inner && typeof inner === "object" && typeof inner.name === "string" && "arguments" in inner && Object.keys(inner).length === 2) return callText(inner.name, inner.arguments);
  return clean ? `<tool_call>${JSON.stringify({ name: clean, arguments: a ?? {} })}</tool_call>` : "";
}

/** Text aus dem, was der Anbieter abgelehnt hat: Aufruf als JSON, im Harmony-Format oder schlicht der Antworttext. */
export function rescued(raw: unknown): string {
  const text = String(raw ?? "").trim();
  if (!text) return "";
  if (/<tool_call>/.test(text)) return text;
  const harmony = /to=(?:functions?\.)?([\w.-]+)[\s\S]*?<\|message\|>([\s\S]*?)(?:<\|(?:call|end|return)\|>|$)/.exec(text);
  if (harmony) return callText(harmony[1], harmony[2].trim());
  try {
    const j = JSON.parse(text);
    const one = Array.isArray(j) ? j[0] : j;
    const name = one?.name ?? one?.function?.name;
    if (typeof name === "string") return callText(name, one.arguments ?? one.parameters ?? one.function?.arguments ?? {});
  } catch { /* kein JSON: normaler Text */ }
  return text.replace(/<\|[^|]*\|>/g, "").trim();
}

/** `failed_generation` aus einer Fehlermeldung holen, auch wenn sie mehrfach als Text eingepackt ist. */
export function rescueError(body: string): string {
  let s = body;
  for (let i = 0; i < 4; i++) {
    const at = s.search(/"failed_generation"\s*:\s*"/);
    if (at >= 0) {
      const m = /"failed_generation"\s*:\s*("(?:[^"\\]|\\.)*")/s.exec(s.slice(at));
      if (!m) return "";
      try { return rescued(JSON.parse(m[1])); } catch { return ""; }
    }
    if (!s.includes("failed_generation")) return "";
    s = s.replace(/\\(["\\])/g, "$1");
  }
  return "";
}

/** Antwort ohne Stream: Werkzeug-Aufruf in den Text schreiben. */
export function messageCalls(m: any): void {
  if (!m?.tool_calls?.length) return;
  const text = m.tool_calls.map((t: any) => callText(String(t?.function?.name ?? ""), t?.function?.arguments)).filter(Boolean).join("\n");
  m.content = [m.content, text].filter(Boolean).join("\n");
  delete m.tool_calls;
}

/** Stream (OpenAI-Format): eigene Aufrufe des Anbieters am Ende als Text ausgeben, alles andere unverändert lassen. */
export function textCalls(src: ReadableStream<Uint8Array>, onError: (why: string) => void = () => {}): ReadableStream<Uint8Array> {
  const reader = src.getReader(), dec = new TextDecoder();
  const calls = new Map<number, Call>();
  let buf = "", sent = 0;
  const handle = (raw: string, ctl: ReadableStreamDefaultController<Uint8Array>) => {
    const out = (s: string) => { sent++; ctl.enqueue(enc.encode(s)); };
    const say = (content: string) => { if (content) out(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\n`); };
    const flush = () => { const list = [...calls.values()]; calls.clear(); say(list.map((c) => callText(c.name, c.args)).filter(Boolean).join("\n")); };
    const l = raw.trim();
    if (!l) return;
    if (!l.startsWith("data:")) { if (!l.startsWith("event:")) out(l + "\n\n"); return; }
    const data = l.slice(5).trim();
    if (data === "[DONE]") { flush(); out("data: [DONE]\n\n"); return; }
    let j: any; try { j = JSON.parse(data); } catch { out(l + "\n\n"); return; }
    if (j?.error) {
      onError(String(j.error?.message ?? j.error?.code ?? "Fehler im Stream").slice(0, 160));
      const text = rescued(j.error?.failed_generation) || rescueError(data);
      calls.clear();
      if (text) { say(text); out(`data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\n`); }
      return;
    }
    const ch = j?.choices?.[0], d = ch?.delta;
    if (Array.isArray(d?.tool_calls)) {
      d.tool_calls.forEach((t: any, i: number) => {
        const k = Number(t?.index ?? i), c = calls.get(k) ?? { name: "", args: "" };
        if (t?.function?.name && !c.name) c.name = String(t.function.name);
        const a = t?.function?.arguments;
        if (typeof a === "string") c.args += a; else if (a) c.args = JSON.stringify(a);
        calls.set(k, c);
      });
      delete d.tool_calls;
    }
    if (ch?.finish_reason) { flush(); if (ch.finish_reason === "tool_calls") ch.finish_reason = "stop"; }
    if (d && !Object.keys(d).length && !ch.finish_reason && !j.usage) return;
    out(`data: ${JSON.stringify(j)}\n\n`);
  };
  return new ReadableStream<Uint8Array>({
    async pull(ctl) {
      // Weiterlesen, bis wirklich etwas weitergereicht wurde (sonst ruft niemand pull noch einmal auf).
      for (const before = sent; sent === before;) {
        const { done, value } = await reader.read();
        if (done) {
          buf += dec.decode(); if (buf.trim()) handle(buf, ctl); buf = "";
          if (calls.size) handle(`data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}`, ctl);
          ctl.close(); return;
        }
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); handle(line, ctl); }
      }
    },
    cancel(r) { reader.cancel(r).catch(() => {}); },
  });
}
