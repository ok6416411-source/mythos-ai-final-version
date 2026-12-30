import { describe, expect, it } from "vitest";
import "./mythos-code-shared/widgetkit.js";
import "./mythos-code-shared/agentkit.js";
type Kit = { check(code: string): string[]; press(c: string, s: string | null, id: string, now: number): string; frame(...a: unknown[]): string; color(c: string): [string, number]; SNAKE: string; GUIDE: string };
const K = (globalThis as unknown as { MythosWidgets: Kit }).MythosWidgets;
describe("Eigene Widget-Programme", () => {
  it("Snake aus der Anleitung läuft in jeder Größe und bewegt sich Schritt für Schritt", () => {
    expect(K.check(K.SNAKE)).toEqual([]);
    const a = JSON.parse(JSON.parse(K.press(K.SNAKE, null, "up", 0)).state), b = JSON.parse(JSON.parse(K.press(K.SNAKE, JSON.stringify(a), "up", 0)).state);
    expect(b.body[0]).toEqual([a.body[0][0], a.body[0][1] - 1]);
    let s: string | null = null; for (let i = 0; i < 30; i++) s = JSON.parse(K.press(K.SNAKE, s, "up", 0)).state;
    expect(JSON.parse(s!).dead).toBe(true); expect(JSON.parse(s!).body.length).toBeGreaterThan(0);
    expect(JSON.parse(JSON.parse(K.press(K.SNAKE, s, "again", 0)).state).dead).toBe(false);
  });
  it("meldet Endlosschleifen, tote Knöpfe, leere und übergroße Bilder", () => {
    expect(K.check("function draw(g){ while(true){} }")[0]).toContain("Endlosschleife");
    expect(K.check("function press(s){return s} function draw(g){ g.rect(0,0,9,9,'#fff').circle(20,20,5,'#fff').button('a','Los',0,40,60,30) }").join()).toContain("Tippen verändert das Bild nicht");
    expect(K.check("function draw(g){ g.rect(0,0,900,9,'#fff');g.rect(0,0,9,9);g.rect(0,0,9,9) }").join()).toContain("außerhalb");
    expect(K.check("let x = 1;").join()).toContain("draw(g, s, now) fehlt");
  });
  it("versteht Farben", () => { expect(K.color("rgba(255,0,0,.5)")).toEqual(["#ff0000", 0.5]); expect(K.color("#abc")).toEqual(["#aabbcc", 1]); expect(K.color("quatsch")).toEqual(["#ffffff", 1]); });
  it("Snake-Widget bekommt nur die Widget-Anleitung, das Snake-Spiel weiterhin die Spiele-Anleitung", () => {
    const kit = (globalThis as unknown as { MythosKit: { enginePrompt(t: string, b: string, a: string[]): string; lastTurn(m: { role: string; content: string }[], o: object): { content: string }[] } }).MythosKit;
    const q = "Mach ein Snake-Widget\n\n---\n(Hinweis: NUR als Codeblock ```mythos-widget)";
    expect(kit.enginePrompt(q, "", [])).toBe("");
    expect(kit.lastTurn([{ role: "user", content: q }], { edits: true })[0].content).not.toContain("Projekt");
    expect(kit.enginePrompt("Mach ein Snake Spiel", "", []).length).toBeGreaterThan(5000);
  });
});
