import { describe, expect, it } from "vitest";
import "@/lib/mythos-code-shared/smartui.js";
import { kit } from "@/lib/mythosKit";
import { paramLine } from "@/lib/mcpClient";

const W = window as unknown as { MythosSmartUI: { PROMPT: string }; MythosWork: { PROMPT: string } };
const ui = W.MythosSmartUI.PROMPT, work = W.MythosWork.PROMPT, files = "## Dateien schicken";
const tools = ["Google Calendar", "Gmail", "Canva", "GitHub"].flatMap(server => Array.from({ length: 20 }, (_, i) => ({
  key: `${server.toLowerCase().replace(/ /g, "_")}__t${i}`, server, name: i === 7 ? "list_events" : `tool_${i}`, description: "Macht etwas im Dienst. ".repeat(10), params: "a* (string): etwas; ".repeat(20),
})));
const brief = (text: string, more = {}) => kit.brief({ text, ui, work, files, tools, ...more });
const size = (b: ReturnType<typeof brief>) => b.ui.length + b.work.length + b.files.length + b.tools.length;

describe("Anleitung nach Bedarf", () => {
  it("schickt bei Grüßen und einfachen Fragen fast nichts mit", () => {
    expect(size(brief("Hallo, wie gehts?"))).toBe(0);
    expect(size(brief("Was ist die Hauptstadt von Peru?"))).toBeLessThan(600);
    expect(size(brief("Und jetzt kürzer"))).toBeLessThan(600);
  });
  it("wählt den passenden Dienst und nennt die übrigen nur mit Namen", () => {
    const t = brief("Was steht morgen in meinem Kalender an?").tools;
    expect(t).toContain("google_calendar__");
    expect(t).not.toContain("- canva__");
    expect(t).toContain("Canva");
    expect(t).toContain(kit.SHOW_TOOL);
    expect(brief("Lass uns Imposter spielen").tools).not.toContain("- canva__");
  });
  it("behält benutzte Dienste und liefert ihre Werkzeuge auf Nachfrage", () => {
    expect(brief("ja, mach das", { used: ["GitHub"] }).tools).toContain("- github__");
    expect(kit.showTools(tools, "github").server).toBe("GitHub");
    expect(kit.showTools(tools, "gibtsnicht").text).toContain("Gmail");
  });
  it("gibt nur die passenden Bausteine der Oberfläche mit", () => {
    const b = brief("Vergleiche iPhone und Samsung").ui;
    expect(b).toContain("- compare:"); expect(b).not.toContain("- partygame"); expect(b.length).toBeLessThan(ui.length / 2);
    expect(brief("weiter", { recent: '```mythos-ui\n{"type":"quiz"}\n```' }).ui).toContain("- quiz:");
  });
  it("kürzt alte Fassungen einer Datei, nicht die letzte", () => {
    const page = (n: number) => "```datei:spiel.html\n<html>" + `v${n} `.repeat(600) + "</html>\n```";
    const out = kit.slimHistory([{ role: "assistant", content: page(1) }, { role: "user", content: "blau" }, { role: "assistant", content: page(2) }]);
    expect(out[0].content.length).toBeLessThan(200); expect(out[2].content).toContain("v2");
  });
  it("erkennt Texte, die mitten im Satz enden", () => {
    const long = "Das ist ein ganz normaler Satz mit einem Ende. ".repeat(8);
    expect(kit.proseCut(long + "Danach gehst du in die")).toBe(true);
    expect(kit.proseCut(long + "Danach bist du fertig.")).toBe(false);
    expect(kit.proseCut(long + "\n- Milch\n- Eier")).toBe(false);
    expect(kit.proseCut("Kurz")).toBe(false);
  });
  it("sagt bei Bauaufträgen sofort kurz, was gebaut wird", () => {
    expect(kit.buildStatus("Bau mir ein cooles Snake Spiel mit Level")).toBe("Baut dein cooles Snake Spiel …");
    expect(kit.buildStatus("Build me a cool snake game")).toBe("Building your cool snake game …");
    expect(kit.buildStatus("Wie baue ich ein Regal?")).toBe("");
    const last = kit.lastTurn([{ role: "user", content: "Bau mir einen Tetris Klon" }]).pop()!;
    expect(last.content).toContain("Ich baue dir deinen Tetris Klon");
  });
  it("fragt im Notfall ganz schlank", () => {
    const lean = kit.leanTurn([{ role: "system", content: "x".repeat(9000) }, { role: "user", content: "Hi" }]);
    expect(lean).toHaveLength(1);
  });
  it("beschreibt Parameter in einer Zeile", () => {
    expect(paramLine({ properties: { b: { type: "number" }, a: { type: "string", description: "Titel" } }, required: ["a"] })).toBe("a*: Titel · außerdem möglich: b");
  });
});
