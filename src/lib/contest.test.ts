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

describe("Ausweichen auf Pebble", () => {
  const body = { model: "code11:high", effort: "high" };
  it("wechselt bei Überlastung sofort, merkt es sich und wechselt zurück", async () => {
    const seen: string[] = [], light: boolean[] = []; let down = true;
    vi.stubGlobal("fetch", async (_u: string, i: RequestInit) => { const b = JSON.parse(String(i.body)); seen.push(b.model); return b.model !== "pebble" && down ? stream(['data: {"type":"error","error":{"message":"ausgelastet"}}\n\n']) : stream([TEXT]); });
    const go = async () => read(await kit.openStream("https://x", {}, body, { wait: 5000, onLight: (l) => light.push(l) }));
    expect(await go()).toContain("Hallo"); expect(seen).toEqual(["code11:high", "pebble"]);
    await go(); expect(seen).toEqual(["code11:high", "pebble", "pebble"]);
    down = false; vi.useFakeTimers({ now: Date.now() + 200000, toFake: ["Date"] }); await go(); vi.useRealTimers();
    expect(seen[3]).toBe("code11:high"); expect(light).toEqual([true, true, false]); vi.unstubAllGlobals();
  });
  it("sagt den Wechsel einmal und ehrlich", () => {
    expect(kit.lightNote("Amber", true, false)).toContain("Pebble"); expect(kit.lightNote("Amber", true, true)).toBe(""); expect(kit.lightNote("Amber", false, true)).toContain("wieder da"); expect(kit.lightNote("Amber", false, false)).toBe("");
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

describe("Sport oder Videospiel", () => {
  it("lädt für Turnier und Verein keine Spiele-Anleitung", () => {
    for (const t of ["Baue eine Liga-Verwaltung für unser Hallenturnier: Spiele eintragen. Der Fehlertext nennt das Spiel. Heimspiel und Rückspiel getrennt zählen", "Programmier eine Tabelle für unseren Verein, Spiele eintragen, Punkte ausrechnen", "Baue mir einen Spielplan für 8 Mannschaften"]) { expect(kit.sportPlan(t)).toBe(true); expect(kit.gameWish(t)).toBe(false); }
    for (const t of ["Bau mir ein Fußballspiel mit Liga und Tabelle, in dem ich selbst schieße", "Mach ein Tennis Game", "bau ein spiel wo man eine mannschaft managt"]) { expect(kit.sportPlan(t)).toBe(false); expect(kit.gameWish(t)).toBe(true); }
  });
});
