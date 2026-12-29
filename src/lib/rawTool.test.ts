import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { kit } from "@/lib/mythosKit";

type Tool = Record<string, unknown> & { name: string };
const lib = new Function(`${readFileSync("src/lib/mythos-code-shared/toolparse.js", "utf8")}; return { parseToolBlocks, parseToolBlock, openCall, verifyTracker };`)() as {
  parseToolBlocks(t: string): { calls: { tool: Tool | null; error: string }[]; text: string; said: string }; parseToolBlock(t: string): { tool: Tool | null; error: string };
  verifyTracker(): { note(t: object, r: string): string };
  openCall(t: string): { name: string; path: string; size: number } | null;
};
const CODE = "console.log('\\n' + \"zwei\" + `\\d${1}`);\nif (a) { b(\"}\"); }\n";

describe("Dateien roh schreiben", () => {
  it("übernimmt Code Zeichen für Zeichen", () => {
    const r = lib.parseToolBlocks(`Ich lege die Datei an.\n<tool name="write" path="a.js">\n${CODE}</tool>\n<tool>{"name":"run","cmd":"node a.js"}</tool>\nLäuft!`);
    expect(r.calls.map((c) => c.tool)).toEqual([{ name: "write", path: "a.js", content: CODE }, { name: "run", cmd: "node a.js" }]); expect(r.text).toBe("Ich lege die Datei an."); expect(r.said).not.toContain("Läuft!");
  });
  it("schreibt JSON-Dateien, HTML und Dateien mit Codezaun richtig", () => {
    expect(lib.parseToolBlock('<tool name="write" path="package.json">\n{\n  "name": "x"\n}\n</tool>').tool?.content).toBe('{\n  "name": "x"\n}\n');
    expect(lib.parseToolBlock('<tool name="write" path="i.html">\n<b>x</b></tool>').tool?.content).toBe("<b>x</b>");
    expect(lib.parseToolBlock('<tool name="write" path="a.py">\n```python\nprint(1)\n```\n</tool>').tool?.content).toBe("print(1)\n");
  });
  it("ändert mehrere Stellen auf einmal", () => {
    const b = (a: string, c: string) => `<<<<<<< ALT\n${a}\n=======\n${c}\n>>>>>>> NEU\n`;
    expect(lib.parseToolBlock(`<tool name="edit" path="a.js">\n${b("x = '\\n'", 'x = "\\n"')}${b("weg", "")}</tool>`).tool).toEqual({ name: "edit", path: "a.js", edits: [{ old: "x = '\\n'", new: 'x = "\\n"' }, { old: "weg", new: "" }] });
    expect(lib.parseToolBlock(`<tool name="edit" path="a.js" all="true">\n${b("a", "b")}</tool>`).tool).toEqual({ name: "edit", path: "a.js", old: "a", new: "b", all: true });
    expect(lib.parseToolBlock('<tool name="edit" path="a.js">\nnur Text\n</tool>').error).toContain("ALT");
  });
  it("rettet Code, der roh in der JSON-Hülle steht", () => {
    expect(lib.parseToolBlock(`<tool>{"name":"write","path":"a.js","content":"${CODE}"}</tool>`).tool?.content).toBe(CODE);
    const e = lib.parseToolBlock("<tool>{\"name\":\"edit\",\"path\":\"t.js\",\"old\":\"console.log('\\n' + n);\nif (f) {\n}\",\"new\":\"\nconsole.log('\\n' + n);\nif (f) {\n}\"\n}</tool>").tool!;
    expect(e.old).toBe("console.log('\\n' + n);\nif (f) {\n}"); expect(e.new).toBe("\nconsole.log('\\n' + n);\nif (f) {\n}");
    expect(lib.parseToolBlock(JSON.stringify({ name: "write", path: "a.js", content: CODE }).replace(/^/, "<tool>") + "</tool>").tool?.content).toBe(CODE);
  });
  it("versteht einen JSON-Kopf mit rohem Inhalt dahinter, aber schreibt nie eine leere Datei", () => {
    expect(lib.parseToolBlocks(`<tool>{"name":"write","path":"a.js"\n}${CODE}</tool>`).calls[0].tool).toEqual({ name: "write", path: "a.js", content: CODE });
    expect(lib.parseToolBlocks(`<tool>{"name":"write","path":"a.js"}\n${CODE.slice(0, 20)}`).calls[0].error).toContain("abgeschnitten");
    expect(lib.parseToolBlock('<tool>{"name":"write","path":"a.js"}</tool>').error).toContain("fehlt der Inhalt");
    expect(lib.parseToolBlock('<tool>{"name":"edit","path":"a.js"}\n<<<<<<< ALT\na\n=======\nb\n>>>>>>> NEU\n</tool>').tool).toEqual({ name: "edit", path: "a.js", old: "a", new: "b" });
  });
  it("versteht die XML-Form und stoppt Endlosschleifen", () => {
    const x = 'Ich schaue nach.\n<tool><tool_name>ls</tool_name><tool_arguments>{"path": "src"}</tool_arguments></tool>';
    expect(lib.parseToolBlocks(x).calls[0].tool).toEqual({ name: "ls", path: "src" });
    const stop = kit.runaway(x + "\n</tool>".repeat(60)); expect(lib.parseToolBlocks(stop!).calls.map((c) => c.tool?.name)).toEqual(["ls"]);
    expect(kit.runaway(x + "\n\nWerkzeug-Ergebnis:\nsrc/a.js\nDas ist " + "erfunden ".repeat(9))).toBe(x);
    expect(kit.runaway("So geht es. " + "Ich prüfe das noch einmal genau. ".repeat(20))).toBe("So geht es.");
    for (const ok of ["-".repeat(900), "0, ".repeat(500), `<tool name="write" path="a.js">\nconst m = [\n${'  "                    ",\n'.repeat(30)}`, `<tool name="write" path="a.js">\nconst n = [${"null, ".repeat(35)}`, CODE.repeat(3), "| --- | --- |\n".repeat(4)]) expect(kit.runaway(ok), ok.slice(0, 40)).toBeNull();
    for (const f of ["src/lib/mythos-code-shared/gamekit.js", "src/lib/mythos-code-shared/agentkit.js", "src/index.css", "package-lock.json"]) {
      const s = readFileSync(f, "utf8").slice(0, 90000); for (let i = 200; i < s.length; i += 97) expect(kit.runaway('<tool name="write" path="x">\n' + s.slice(Math.max(0, i - 3000), i)), f + i).toBeNull();
    }
  });
  it("führt Abgeschnittenes nicht aus und setzt es fort", () => {
    const half = 'Text\n<tool name="write" path="a.js">\nconst a = 1;\nconst b';
    expect(lib.parseToolBlocks(half).calls[0].error).toContain("abgeschnitten"); expect(kit.cutOff(half)).toBe(true); expect(lib.openCall(half)).toMatchObject({ name: "write", path: "a.js" });
    const whole = kit.joinCut(half, " = 2;\n</tool>"); expect(lib.parseToolBlock(whole).tool?.content).toBe("const a = 1;\nconst b = 2;\n"); expect(kit.cutOff(whole)).toBe(false); expect(lib.openCall(whole)).toBeNull();
    expect(lib.parseToolBlock(kit.joinCut(half, '<tool name="write" path="a.js">\nconst a = 1;\nconst b = 3;\n</tool>')).tool?.content).toBe("const a = 1;\nconst b = 3;\n");
  });
  it("erkennt, wenn eine große Datei unnötig neu geschrieben wird", () => {
    const h = [{ role: "user", content: "Mach den Knopf blau" }, { role: "assistant", content: `<tool name="write" path="a.js">\n${"x;\n".repeat(2000)}</tool>` }, { role: "user", content: "Werkzeug-Ergebnis:\nOK" }];
    expect(kit.rewriteOf('<tool name="write" path="a.js">\nx;', h)).toBe("a.js"); expect(kit.rewriteOf('<tool name="write" path="b.js">\nx;', h)).toBe("");
  });
});

describe("Eigene Tests", () => {
  it("fragt nach der Erwartung, wenn dieselbe Meldung eine Änderung überlebt", () => {
    const t = lib.verifyTracker(), run = () => t.note({ name: "run", cmd: "node test.js" }, "OK: eins\nFEHLER: Serie: A = S W N S U\n46 Tests, 1 Fehler\nExit: 1"), edit = () => t.note({ name: "edit", path: "a.js", old: "a" + Math.random(), new: "b" }, "OK geändert: a.js");
    expect(run()).toBe(""); edit(); expect(run()).toContain("ERWARTUNG im Test"); edit(); run(); edit(); expect(run()).toContain("STOPP");
  });
});
