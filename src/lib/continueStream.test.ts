import { describe, it, expect } from "vitest";
import { cleanHead, looksCut, pipeStream } from "../../supabase/functions/_shared/continueStream.ts";

const stream = (lines: string[]) => new ReadableStream<Uint8Array>({
  start(c) { const e = new TextEncoder(); lines.forEach((l) => c.enqueue(e.encode(l))); c.close(); },
});
const ev = (content: string, finish?: string) => `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: finish ?? null }] })}\n\n`;
const read = (chunks: Uint8Array[]) => chunks.map((c) => new TextDecoder().decode(c)).join("");

describe("Serverseitige Fortsetzung", () => {
  it("erkennt Abbruch durch Längenlimit und offenen Codeblock", () => {
    expect(looksCut("Hier:\n```html\n<!doctype html><style> .x { font")).toBe(true);
    expect(looksCut("fertig", "length")).toBe(true);
    expect(looksCut("```html\n<html></html>\n```", "stop")).toBe(false);
  });
  it("entfernt neu geöffneten Block und wiederholten Text", () => {
    const before = "```html\n<style>\n  .btn { color: #fff;\n    font";
    expect(cleanHead(before, "```html\n  .btn { color: #fff;\n    font-size: 14px; }")).toBe("-size: 14px; }");
  });
  it("hält [DONE] zurück und liefert Text und finish_reason", async () => {
    const out: Uint8Array[] = [];
    const r = await pipeStream(stream([ev("```html\n<p>"), ev("Hallo", "length"), "data: [DONE]\n\n"]), (v) => out.push(v));
    expect(r.text).toBe("```html\n<p>Hallo");
    expect(r.finish).toBe("length");
    expect(read(out)).not.toContain("[DONE]");
  });
  it("Fortsetzung startet sauber hinter dem bisherigen Text", async () => {
    const out: Uint8Array[] = [];
    const r = await pipeStream(stream([ev("```html\n<p>Hallo, hal"), ev("lo Welt</p>\n```")]), (v) => out.push(v), "```html\n<p>Hallo, hal");
    expect(r.text).toBe("lo Welt</p>\n```");
  });
});
