import { describe, expect, it, vi } from "vitest";
import { kit } from "@/lib/mythosKit";

const stream = (lines: string[], hold = false, onAbort?: () => void, signal?: AbortSignal | null) => new Response(new ReadableStream({ start(c) { signal?.addEventListener("abort", () => { onAbort?.(); try { c.error(new Error("abort")); } catch { /* zu */ } }); for (const l of lines) c.enqueue(new TextEncoder().encode("data: " + l + "\n\n")); if (!hold) c.close(); } }), { status: 200 });
const TEXT = '{"type":"content_block_delta","delta":{"type":"text_delta","text":"Hallo"}}', PING = '{"type":"ping"}';
const read = async (r: Response) => { const rd = r.body!.getReader(); let t = ""; for (;;) { const x = await rd.read(); if (x.done) return t; t += new TextDecoder().decode(x.value); } };

describe("Schneller erster Buchstabe", () => {
  it("fragt ein zweites Mal, wenn nur Lebenszeichen kommen, und beendet die hängende Anfrage", async () => {
    let stopped = 0; const bodies: { route?: string }[] = [];
    vi.stubGlobal("fetch", async (_u: string, i: RequestInit) => { bodies.push(JSON.parse(String(i.body))); return bodies.length === 1 ? stream([PING, PING], true, () => stopped++, i.signal) : stream([PING, TEXT]); });
    const r = await kit.openStream("https://x", {}, { model: "v2" }, { wait: 30 });
    expect(await read(r)).toContain("Hallo"); expect(bodies.map((b) => b.route)).toEqual([undefined, "alt"]); expect(stopped).toBe(1); vi.unstubAllGlobals();
  });
  it("fragt nur einmal, wenn sofort Text kommt, und gibt Anmeldefehler weiter", async () => {
    let n = 0; vi.stubGlobal("fetch", async () => { n++; return stream([TEXT]); });
    expect(await read(await kit.openStream("https://x", {}, {}, { wait: 5000 }))).toContain("Hallo"); expect(n).toBe(1);
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 401 })); expect((await kit.openStream("https://x", {}, {}, {})).status).toBe(401); vi.unstubAllGlobals();
  });
});

describe("Wettbewerb der Fassungen", () => {
  const call = { cmd: "node .mythos/pruefung/test.mjs", module: "a.js", test: ".mythos/pruefung/test.mjs" };
  const run = async (scores: string[]) => {
    const said: string[] = [], wrote: string[] = []; const files = [{ path: "a.js", text: "alt" }];
    const report = await kit.contest({ call, wish: "x", files, model: "v2:high", stopped: () => false, say: (t) => said.push(t), ask: async (_s, _t, i) => "```js\n" + "export const f = " + i + "; ".repeat(40) + "\n```",
      tool: async (t) => t.name === "versuche" ? JSON.stringify((t.versions as string[]).map((_v, i) => scores[i] ?? "✗ kaputt")) : t.name === "write" ? (wrote.push(String(t.content)), "ok") : "✓ eins\n✗ zwei → falsch\n" });
    return { said, wrote, files, report };
  };
  it("übernimmt die messbar beste Fassung", async () => {
    const r = await run(["✗ eins\n✗ zwei", "✓ eins\n✓ zwei", "✓ eins\n✗ zwei"]);
    expect(r.wrote).toHaveLength(1); expect(r.wrote[0]).toContain("f = 1"); expect(r.files[0].text).toContain("f = 1"); expect(r.said.join(" ")).toContain("Fassung 2 schafft 2 von 2"); expect(r.report).toContain("✓ zwei");
  });
  it("behält die alte, wenn keine besser ist", async () => { const r = await run(["✗ eins\n✗ zwei"]); expect(r.wrote).toHaveLength(0); expect(r.files[0].text).toBe("alt"); });
});
