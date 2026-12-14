import { describe, it, expect } from "vitest";
import { resilientStream, resumeBody } from "../../supabase/functions/_shared/failover.ts";

const enc = new TextEncoder();
const ev = (content: string, finish?: string) => `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: finish ?? null }] })}\n\n`;
const readAll = async (r: Response) => {
  const reader = r.body!.getReader(); const dec = new TextDecoder(); let s = "";
  for (;;) { const { done, value } = await reader.read(); if (done) break; s += dec.decode(value); }
  return s;
};
const textOf = (sse: string) => sse.split("\n").filter((l) => l.startsWith("data: {")).map((l) => JSON.parse(l.slice(6)).choices?.[0]?.delta?.content ?? "").join("");
/** Stream, der ein paar Teile liefert und dann hängen bleibt oder abbricht. */
const flaky = (parts: string[], end: "hang" | "close" | "error" | "done") => new Response(new ReadableStream<Uint8Array>({
  start(c) {
    parts.forEach((p) => c.enqueue(enc.encode(p)));
    if (end === "close") c.close();
    if (end === "error") c.error(new Error("Verbindung weg"));
    if (end === "done") { c.enqueue(enc.encode("data: [DONE]\n\n")); c.close(); }
  },
}));

describe("Ausfallschutz zwischen Anbietern", () => {
  it("lässt den nächsten Anbieter weiterschreiben, wenn der erste hängen bleibt", async () => {
    let asked: any = null;
    const r = resilientStream(flaky([ev("Hallo, das ist "), ev("ein langer Satz")], "hang"), { stream: true, messages: [{ role: "user", content: "Hi" }] },
      async (b) => { asked = b; return flaky([ev("ein langer Satz, der weitergeht."), ev("", "stop")], "done"); }, { stallMs: 50 });
    const out = await readAll(r);
    expect(textOf(out)).toBe("Hallo, das ist ein langer Satz, der weitergeht.");
    expect(asked.messages.at(-2)).toEqual({ role: "assistant", content: "Hallo, das ist ein langer Satz" });
    expect(out.trim().endsWith("data: [DONE]")).toBe(true);
  });

  it("fängt bei einem Fehler vor dem ersten Wort von vorn an", async () => {
    const r = resilientStream(flaky([], "error"), { stream: true, messages: [] }, async (b) => {
      expect(b.messages).toHaveLength(0);
      return flaky([ev("Antwort", "stop")], "done");
    }, { stallMs: 50 });
    expect(textOf(await readAll(r))).toBe("Antwort");
  });

  it("wechselt nicht, wenn die Antwort sauber endet", async () => {
    let called = false;
    const r = resilientStream(flaky([ev("Fertig", "stop")], "done"), { stream: true, messages: [] }, async () => { called = true; return flaky([], "done"); });
    expect(textOf(await readAll(r))).toBe("Fertig");
    expect(called).toBe(false);
  });

  it("baut die Fortsetzungsanfrage richtig", () => {
    expect(resumeBody({ messages: [{ role: "user", content: "a" }] }, "").messages).toHaveLength(1);
    expect(resumeBody({ messages: [] }, "Teil").messages[0]).toEqual({ role: "assistant", content: "Teil" });
  });
});
