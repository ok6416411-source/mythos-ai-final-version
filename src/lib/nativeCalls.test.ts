import { describe, expect, it } from "vitest";
import { messageCalls, rescueError, rescued, textCalls } from "../../supabase/functions/_shared/nativeCalls.ts";

const ev = (delta: unknown, finish: string | null = null) => `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
const net = (parts: string[]) => new ReadableStream<Uint8Array>({
  async start(c) { for (const p of parts) { await new Promise((r) => setTimeout(r, 1)); c.enqueue(new TextEncoder().encode(p)); } c.close(); },
});
const run = async (parts: string[]) => {
  const raw = await new Response(textCalls(net(parts))).text();
  const text = raw.split("\n").filter((l) => l.startsWith("data: {")).map((l) => JSON.parse(l.slice(6)).choices?.[0]?.delta?.content ?? "").join("");
  return { raw, text };
};
const CALL = '<tool_call>{"name":"repo__baum","arguments":{"pfad":""}}</tool_call>';

describe("Werkzeug-Aufrufe im Format des Anbieters", () => {
  it("setzt gestückelte tool_calls als Text zusammen", async () => {
    const { raw, text } = await run([
      ev({ role: "assistant", content: null, tool_calls: [{ index: 0, id: "a", function: { name: "functions.repo__baum", arguments: '{"pf' } }] }),
      ev({ tool_calls: [{ index: 0, function: { arguments: 'ad":""}' } }] }), ev({}, "tool_calls"), "data: [DONE]\n\n"]);
    expect(text).toBe(CALL);
    expect(raw).not.toContain("tool_calls");
    expect(raw.trim().endsWith("data: [DONE]")).toBe(true);
  });
  it("verliert den Aufruf auch ohne Abschluss nicht", async () => {
    expect((await run([ev({ content: "Ich sehe nach. " }), ev({ tool_calls: [{ function: { name: "repo__baum", arguments: '{"pfad":""}' } }] })])).text).toBe("Ich sehe nach. " + CALL);
  });
  it("rettet den abgelehnten Aufruf aus einer Fehlermeldung", async () => {
    const error = { message: "Tool choice is none, but model called a tool", code: "tool_use_failed", failed_generation: '{"name": "repo__baum", "arguments": {"pfad": ""}}' };
    expect((await run(["event: error\n", `data: ${JSON.stringify({ error })}\n\n`])).text).toBe(CALL);
    const packed = JSON.stringify({ error: { message: `All providers failed → groq: HTTP 400 ${JSON.stringify({ error })}` } });
    expect(rescueError(packed)).toBe(CALL);
  });
  it("lässt gewöhnliche Antworten und Fehler in Ruhe", async () => {
    expect((await run([ev({ content: "Hallo" }), ev({}, "stop"), "data: [DONE]\n\n"])).text).toBe("Hallo");
    expect((await run([`data: ${JSON.stringify({ error: { message: "overloaded" } })}\n\n`])).text).toBe("");
    expect(rescueError('{"error":"HTTP 429"}')).toBe("");
  });
  it("packt doppelt verpackte Aufrufe aus", async () => {
    expect((await run([ev({ tool_calls: [{ function: { name: "repo__baum", arguments: '{"name":"repo__baum","arguments":{"pfad":""}}' } }] }, "tool_calls")])).text).toBe(CALL);
  });
  it("versteht das Harmony-Format und Antworten ohne Stream", () => {
    expect(rescued('<|channel|>commentary to=functions.repo__baum <|constrain|>json<|message|>{"pfad":""}<|call|>')).toBe(CALL);
    const m: any = { content: null, tool_calls: [{ function: { name: "repo__baum", arguments: '{"pfad":""}' } }] };
    messageCalls(m); expect(m.content).toBe(CALL); expect(m.tool_calls).toBeUndefined();
  });
});
