import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import AGENT_KIT from "@/lib/mythos-code-shared/agentkit.js?raw"; import KIT_NODE from "@/lib/mythos-code-shared/kitnode.js?raw"; import TOOL_PARSE from "@/lib/mythos-code-shared/toolparse.js?raw";

// kitnode.js ist CommonJS für die Desktop-App und das Kommandozeilen-Tool – hier genauso geladen.
new Function(AGENT_KIT)();
type Skill = { id: string; name: string; description: string; text: string; source?: string; on?: boolean };
type State = { seen?: string; at?: number };
const mod = { exports: {} as Record<string, unknown> };
new Function("require", "module", KIT_NODE)((n: string) => ({ fs, os, path })[n], mod);
const K = mod.exports as { mySkills(d: string): Skill[]; writeSkill(s: Partial<Skill>, d: string): string; removeSkill(id: string, d: string): void; addSkills(l: Skill[], d: string): string;
  syncOut(s: State | undefined, d: string, now?: number): { entry: { value: string; at: number } | null; state: State }; syncIn(r: unknown, s: State | undefined, d: string, now?: number): { state: State; changed: boolean };
  imageTool(t: object, o: object): Promise<{ result: string; saved?: string; images?: unknown[] }> };
const parse = new Function(TOOL_PARSE + "; return parseToolBlock;")() as (s: string) => { tool: Record<string, unknown> | null; text: string };
let a = "", b = "";
beforeEach(() => { [a, b] = [0, 1].map(() => fs.mkdtempSync(path.join(os.tmpdir(), "skills-"))); });
afterEach(() => { [a, b].forEach((d) => fs.rmSync(d, { recursive: true, force: true })); });
const skill = (name: string, text = "Tu das."): Skill => ({ id: name.toLowerCase(), name, description: "Wenn " + name, text });

describe("Eigene Skills auf dem Gerät und im Konto", () => {
  it("überstehen Speichern und Laden, auch ausgeschaltet und mit Quelle", () => {
    K.writeSkill({ ...skill("Referate"), source: "a/b", on: false }, a);
    expect(K.mySkills(a)).toEqual([{ ...skill("Referate"), source: "a/b", on: false }]);
  });
  it("wandern zwischen zwei Geräten: hinzufügen, ändern, löschen", () => {
    let server: { value: string; at: number } | null = null, now = 1000;
    const st: Record<string, State | undefined> = {};
    const sync = (d: string) => { now += 1000; const o = K.syncOut(st[d], d, now); if (o.entry && (!server || server.at < o.entry.at)) server = o.entry; st[d] = K.syncIn(server, o.state, d, now).state; };
    K.writeSkill(skill("Eins"), a); K.writeSkill(skill("Zwei"), b);
    for (let i = 0; i < 3; i++) { sync(a); sync(b); }
    expect(K.mySkills(a).map((s) => s.name)).toEqual(["Eins", "Zwei"]); expect(K.mySkills(b)).toEqual(K.mySkills(a));
    K.writeSkill(skill("Eins", "Neu."), b); sync(b); sync(a); expect(K.mySkills(a)[0].text).toBe("Neu.");
    K.removeSkill("zwei", a); sync(a); sync(b); expect(K.mySkills(b).map((s) => s.name)).toEqual(["Eins"]);
  });
  it("löscht nichts, solange der Server noch keine Skills kennt", () => {
    K.writeSkill(skill("Eins"), a);
    const o = K.syncOut(undefined, a), r = K.syncIn(null, o.state, a);
    expect(r.state.seen).toBeUndefined();
    K.syncIn({ value: JSON.stringify([skill("Web")]), at: 50 }, r.state, a);
    expect(K.mySkills(a).map((s) => s.name)).toEqual(["Eins", "Web"]);
  });
  it("lässt Ordner mit eigenen Dateien stehen", () => {
    K.writeSkill(skill("Eins"), a); fs.writeFileSync(path.join(a, "eins", "notiz.txt"), "x"); K.removeSkill("eins", a);
    expect(fs.existsSync(path.join(a, "eins", "notiz.txt"))).toBe(true); expect(K.mySkills(a)[0].on).toBe(false);
  });
});

describe("Werkzeug image", () => {
  it("wird auch ohne <tool>-Marke erkannt, Beispiel-JSON bleibt Text", () => {
    expect(parse('Ich male es.\n```json\n{"name": "bild_erstellen", "arguments": {"prompt": "a cat"}}\n```').tool).toMatchObject({ name: "image", prompt: "a cat" });
    expect(parse('```json\n{"name": "mein-paket", "version": "1.0.0"}\n```').tool).toBeNull();
  });
  it("speichert nur im Projekt", async () => {
    const o = { root: a, inside: (r: string, p: string) => !path.relative(r, path.resolve(r, p)).startsWith("..") }, old = globalThis.fetch;
    globalThis.fetch = (async () => new Response('data: {"jsonrpc":"2.0","id":1,"result":{"content":[{"type":"image","data":"aGk=","mimeType":"image/jpeg"}]}}')) as typeof fetch;
    try {
      const r = await K.imageTool({ prompt: "a cat", path: "assets/cat.png" }, o);
      expect(r.saved).toBe("assets/cat.jpg"); expect(fs.readFileSync(path.join(a, "assets/cat.jpg"), "utf8")).toBe("hi");
      expect((await K.imageTool({ prompt: "a cat", path: "../weg.png" }, o)).result).toContain("FEHLER");
    } finally { globalThis.fetch = old; }
  });
});
