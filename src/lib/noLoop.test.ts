import { afterAll, describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as http from "node:http";
import * as child from "node:child_process";
import { kit } from "@/lib/mythosKit";

type Tool = Record<string, unknown> & { name: string };
const parse = new Function(`${fs.readFileSync("src/lib/mythos-code-shared/toolparse.js", "utf8")}; return { parseToolBlocks, compactCodingHistory, verifyTracker };`)() as {
  parseToolBlocks(t: string): { calls: { tool: Tool | null; error: string }[] };
  compactCodingHistory(h: { role: string; content: string }[], level?: number): { role: string; content: string }[];
  verifyTracker(): { note(t: object, r: string): string; said(t: string): string };
};
const m = { exports: {} as { fileTool(t: object, root: string): { result: string } } };
new Function("fs", "path", "spawn", "execFileSync", "os", "http", "module", fs.readFileSync("src/lib/mythos-code-shared/tools.js", "utf8") + "\nmodule.exports = { fileTool };")(fs, path, child.spawn, child.execFileSync, os, http, m);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mythos-edit-")), file = path.join(dir, "a.js");
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
const run = (text: string) => { const c = parse.parseToolBlocks(kit.closeTool(text)).calls[0]; return c.tool ? m.exports.fileTool(c.tool, dir).result : c.error; };
const START = "function a() {\n  return 1;\n}\nfunction b() {\n  return 1;\n}\n";
const set = (s = START) => fs.writeFileSync(file, s), get = () => fs.readFileSync(file, "utf8");

describe("Mythos bleibt nicht in einer Schleife hängen", () => {
  it("schreibt nie Trennzeilen in den Code, auch wenn der Block doppelt ist", () => {
    set(); const old = "function a() {\n  return 1;\n}", neu = "function a() {\n  return 2;\n}";
    expect(run(`<tool name="edit" path="a.js">\n<<<<<<< ALT\nfunction a() {\n=======\n${old}\n=======\n${neu}\n>>>>>>> NEU\n</tool>`)).toContain("OK geändert");
    expect(get()).toBe(START.replace("return 1", "return 2")); expect(get()).not.toContain("=======");
  });
  it("übernimmt keine Änderung, die eine heile Datei zerstört", () => {
    set(); const r = run('<tool name="edit" path="a.js">\n<<<<<<< ALT\nfunction b() {\n=======\nfunction b( {\n>>>>>>> NEU\n</tool>');
    expect(r).toContain("NICHT übernommen"); expect(r).toContain("function b( {"); expect(get()).toBe(START);
    set("function a( {\n}\nlet x = ;\n"); // schon kaputt: Schritt für Schritt reparieren ist erlaubt
    expect(run('<tool name="edit" path="a.js">\n<<<<<<< ALT\nfunction a( {\n=======\nfunction a() {\n>>>>>>> NEU\n</tool>')).toContain("OK geändert");
  });
  it("zeigt bei mehreren Treffern die Zeilen und ersetzt nach Zeilennummern", () => {
    set(); const r = run('<tool name="edit" path="a.js">\n<<<<<<< ALT\n  return 1;\n=======\n  return 3;\n>>>>>>> NEU\n</tool>');
    expect(r).toContain("2-mal"); expect(r).toContain("ab Zeile 2, 5"); expect(r).toContain('from="2" to="2"');
    const ok = run('<tool name="edit" path="a.js" from="5" to="5">\n  return 3;\n</tool>'); expect(ok).toContain("OK geändert"); expect(ok).toContain("5|   return 3;");
    expect(get()).toBe("function a() {\n  return 1;\n}\nfunction b() {\n  return 3;\n}\n");
    expect(run('<tool name="edit" path="a.js" from="50" to="51">\nx\n</tool>')).toContain("nur 7 Zeilen");
  });
  it("nimmt fertige Aufrufe ohne schließendes Tag und Mischformen an", () => {
    const js = "const x = { a: 1 };\nfunction f() {\n  return `${x.a}`;\n}\nmodule.exports = { f };\n";
    expect(kit.cutOff('<tool>{"name":"run","cmd":"node test.js"}')).toBe(false);
    expect(kit.cutOff('<tool>{"name":"run","cmd":"node te')).toBe(true);
    const half = '<tool>{"name":"write","path":"b.js","content":' + js; expect(kit.cutOff(half)).toBe(false); expect(kit.cutOff(half.slice(0, -14))).toBe(true);
    expect(run(half)).toContain("OK angelegt"); expect(fs.readFileSync(path.join(dir, "b.js"), "utf8")).toBe(js);
    expect(kit.cutOff('<tool name="write" path="i.html">\n<!doctype html><html><body>'.padEnd(120))).toBe(true);
    set(); expect(run('<tool>{"name":"edit","path":"a.js","all":"true" <<<<<<< ALT\n  return 1;\n=======\n  return 9;\n>>>>>>> NEU\n</tool>')).toContain("OK geändert"); expect(get().split("return 9").length).toBe(3);
  });
  it("behält viele kleine Schritte und fasst weggekürzte zusammen", () => {
    const h = [{ role: "user", content: "Bau eine Tabelle" }];
    for (let i = 0; i < 20; i++) h.push({ role: "assistant", content: `<tool>{"name":"run","cmd":"node test${i}.js"}</tool>` }, { role: "user", content: "Werkzeug-Ergebnis:\nBestanden: " + i });
    expect(parse.compactCodingHistory(h, 0).length).toBe(41);
    const big = h.map((x, i) => (i && x.role === "user" ? { ...x, content: x.content + "\n" + "z".repeat(9000) } : x)), out = parse.compactCodingHistory(big, 0);
    expect(out.length).toBeLessThan(24); expect(out[0].content).toBe("Bau eine Tabelle"); expect(out[1].content).toContain("FRÜHERE SCHRITTE"); expect(out[1].content).toContain("node test0.js → Bestanden: 0");
  });
  it("gibt nach drei gescheiterten Änderungen den Ausweg vor, auch wenn dazwischen gelesen wird, und erinnert ans Erzählen", () => {
    const t = parse.verifyTracker(); let hint = "";
    for (let i = 0; i < 3; i++) { hint = t.note({ name: "edit", path: "a.js", old: "x" + i }, "FEHLER: Text kommt 2-mal vor"); t.note({ name: "read", path: "a.js", from: i }, "1| a"); }
    expect(hint).toContain('from="12"');
    expect(t.said("")).toBe(""); expect(t.said("")).toContain("laut mitdenkt"); expect(t.said("Gefunden: Der Zähler startet neu.")).toBe("");
  });
});
