import { describe, expect, it, vi } from "vitest";
import { kit } from "@/lib/mythosKit";
import { execFileSync } from "node:child_process"; import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";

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

describe("Prüffälle Regel für Regel", () => {
  const wish = "1. preis.js mit preis(menge): Je Stück 2 Euro. Ab 10 Stück gibt es genau 10 % Rabatt. Unter 1 Stück: Error.\n- summe(liste): Zählt alle Preise zusammen, abgesagte Posten zählen nicht. Die Reihenfolge ist egal, leere Liste ergibt 0.\n2. test.js mit eigenen Tests, die ohne Fehler durchlaufen. Alles bleibt nach dem Neuladen erhalten.";
  it("teilt den Auftrag, ohne einen Satz zu verlieren", () => {
    const parts = kit.ruleParts(wish), all = parts.join(" "); expect(parts.length).toBeGreaterThan(1);
    for (const x of ["genau 10 % Rabatt", "Unter 1 Stück: Error.", "leere Liste ergibt 0", "Neuladen erhalten"]) expect(all).toContain(x);
    expect(kit.ruleParts("Mach den Knopf blau.")).toHaveLength(1); expect(kit.ruleParts("Regel eins gilt immer und überall. ".repeat(200)).length).toBeLessThanOrEqual(10);
  });
  it("legt die Fälle aller Tester zusammen und liest auch schlampiges JSON", async () => {
    const asked: string[] = [];
    const calls = await kit.proofCalls({ wish, files: [{ path: "preis.js", text: "### preis.js (Zeilen 1–1 von 1)\n1| exports.preis = 1" }], ask: async (_s, t) => { asked.push(t);
      return t.includes("DEIN TEIL") ? '```json\n{"module":"preis.js","cases":[["preis(1)",2],["preis({a:1})",{x:1}],["typeof module.exports","function"],["f(",]]}\n```' : '```json\n{"module":"preis.js","cases":[["preis(1)",2],["preis(9)",18],["preis(0)","!"]]}\n```'; } });
    const props = asked.filter((t) => t.includes("DIE EINE REGEL")); expect(props.length).toBeGreaterThan(1); expect(asked.length).toBe(1 + kit.ruleParts(wish).length + props.length); expect(asked[0]).toContain("exports.preis = 1"); expect(asked[0]).not.toContain("1| exports");
    expect(calls.map((c) => c.name)).toEqual(["write", "run"]); const cases = JSON.parse(/const P = (\{.*?\}); if/s.exec(calls[0].content!)![1]).cases;
    expect(cases.map((c: unknown[]) => c[0]).sort()).toEqual(["preis(0)", "preis(1)", "preis(9)", "preis({a:1})"]);
  });
  it("prüft allgemeine Regeln an vielen Größen und nennt ein Gegenbeispiel", async () => {
    const dir = mkdtempSync(join(tmpdir(), "regel-")); writeFileSync(join(dir, "paare.js"), "exports.paare = (l) => l.length % 2 ? l.slice(1) : l;");
    const text = "- paare(liste): Jede Person kommt genau einmal vor, egal wie viele es sind.\n- Die Liste ist nie leer, wenn Leute da sind, und behält die Reihenfolge immer bei.";
    const calls = await kit.proofCalls({ wish: text.repeat(4), files: [{ path: "paare.js", text: "exports.paare" }], ask: async (_s, t) => t.split("DIE EINE REGEL")[1]?.includes("genau einmal vor")
      ? "```js\n// MODUL: paare.js\nfunction pruefe({ paare }) {\n  for (const n of [2, 4, 5]) { const l = Array.from({ length: n }, (_, i) => 'P' + i); if (paare(l).length !== n) return 'Bei ' + n + ' fehlt jemand'; }\n  return '';\n}\n```" : t.includes("DIE EINE REGEL") ? "```js\nfunction pruefe({ paare }) { while (true) { paare([]); } }\n```" : "KEINE" });
    for (const c of calls) if (c.name === "write") { mkdirSync(join(dir, ".mythos/pruefung"), { recursive: true }); writeFileSync(join(dir, c.path!), c.content!); }
    const out = execFileSync("node", [calls[1].cmd!.split(" ")[1]], { cwd: dir, encoding: "utf8" });
    expect(out).toContain("Gegenbeispiel: \"Bei 5 fehlt jemand\""); expect(out).toContain("übersprungen"); expect(kit.caseScore(out)).toMatchObject({ ok: 0, n: 1 });
  });
  it("wirft nur Prüffälle raus, denen die Gegenrechnung widerspricht", async () => {
    const answers = ['Rechnung …\n```json\n[2, "!", {"x": 1}]\n```', "```json\n[2, 5, {x: 1}]\n```", "```json\n[3, 5, {x: 2}]\n```"];
    expect(await kit.recount(wish, [["a()", 2], ["b()", "!"], ["c()", { x: 1 }]], async (_t, i) => answers[i])).toEqual([["a()", 2], ["c()", { x: 1 }]]);
    const call = { cmd: "node t.mjs", module: "a.js", test: "t.mjs" }, write = { path: "t.mjs", content: 'const P = {"module":"a.js","cases":[["a()",2],["b()",9]],"cmds":[]}; if (1) {}' }, said: string[] = [];
    let falsch = true; const r = await kit.contest({ call, write, wish, files: [{ path: "a.js", text: "x" }], model: "v2", stopped: () => false, say: (t) => said.push(t), ask: async () => "```json\n[4]\n```", tool: async (t) => { if (t.name === "write") { falsch = false; return "ok"; } return falsch ? "✓ a() = 2\n✗ b() = 9 → bekommen: 4\n" : "✓ a() = 2\n"; } });
    expect(write.content).not.toContain("b()"); expect(r).toBe("✓ a() = 2\n"); expect(said.join()).toContain("selbst falsch");
  });
  it("schreibt eine abgebrochene Antwort zu Ende", async () => {
    let n = 0; const ev = (t: string) => JSON.stringify({ type: "content_block_delta", delta: { type: "text_delta", text: t } }), STOP = '{"type":"message_stop"}';
    vi.stubGlobal("fetch", async () => stream(n++ ? [ev(" b = 2;\n```"), STOP] : [ev("```js\nconst a = 1;".padEnd(120, " ") + "\nconst")]));
    const t = await kit.oneShot("https://x", {}, { model: "pebble", messages: [{ role: "user", content: "x" }] }, {}); expect(n).toBe(2); expect(t).toMatch(/const b = 2;\n```$/); vi.unstubAllGlobals();
  });
  it("fragt höchstens fünf gleichzeitig und stellt eine überlastete Frage noch einmal", async () => {
    let now = 0, peak = 0, n = 0; const ev = JSON.stringify({ type: "content_block_delta", delta: { type: "text_delta", text: "fertig" } });
    vi.stubGlobal("fetch", async () => { n++; now++; peak = Math.max(peak, now); await new Promise((r) => setTimeout(r, 5)); now--; return n <= 2 ? new Response("{}", { status: 503 }) : stream([ev, '{"type":"message_stop"}']); });
    const one = () => kit.oneShot("https://x", {}, { model: "pebble", messages: [{ role: "user", content: "x" }] }, { rest: 1 });
    expect(await Promise.all(Array.from({ length: 12 }, one))).toEqual(Array(12).fill("fertig")); expect(peak).toBeLessThanOrEqual(5);
    n = 9; let asks = 0; vi.stubGlobal("fetch", async () => { asks++; return new Response("{}", { status: 401 }); }); await expect(one()).rejects.toThrow("401"); expect(asks).toBe(1); vi.unstubAllGlobals();
  });
});
