import { describe, expect, it } from "vitest";
import TOOL_PARSE from "@/lib/mythos-code-shared/toolparse.js?raw";
import SKILLS_JS from "@/lib/mythos-code-shared/skills.js?raw";
import { readFileSync } from "node:fs";
import { SKILLS, skillName, skillsJson } from "../../supabase/functions/_shared/skills";
import { CRAFT_PACKS, relevantCraftKnowledge, relevantPacks } from "../../supabase/functions/_shared/craftKnowledge";

type S = { id: string; name: string; when: string; text: string; pc?: string };
type L = { id: string; full: boolean };
// So wertet die gepackte App die beiden Dateien aus (hintereinander, ohne Module).
const lib = new Function(TOOL_PARSE + "\n" + SKILLS_JS + "; return { matchSkills, findSkill, addSkills, skillText, skillsPrompt, toolProblem };")() as {
  matchSkills(all: S[], t: string, max?: number): S[]; findSkill(all: S[], id: string): S | null; addSkills(l: L[] | undefined, s: S[], full: boolean): { list: L[]; added: S[] };
  skillText(s: S, full: boolean, craft: boolean): string; skillsPrompt(all: S[], l: L[], o: { craft?: boolean; late?: boolean }): string; toolProblem(t: object): string;
};
const all = JSON.parse(skillsJson()) as S[];
const ids = (t: string) => lib.matchSkills(all, t).map((s) => s.id);

describe("Skills", () => {
  it("jeder Skill ist vollständig und einmalig", () => {
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    for (const s of SKILLS) { expect((s.text + (s.pc ?? "")).length, s.id).toBeGreaterThan(200); expect(s.when.length, s.id).toBeLessThan(70); }
    for (const p of CRAFT_PACKS) expect(skillName(p.id, "?"), p.id).not.toBe("?");
  });
  it.each([
    ["Öffne den Mythos Launcher", "computer"], ["Wo liegt meine Rechnung vom Mai auf dem Rechner?", "computer"], ["Bau mir einen Fortnite Klon als 3D Spiel in HTML", "game"],
    ["Mach mir daraus eine exe", "exe"], ["Render das als Video für TikTok", "video"], ["Stell die Seite online", "veroeffentlichen"], ["Mach eine PowerPoint über den Mond", "dokumente"],
    ["Beim Starten kommt ein Fehler: Cannot GET /", "fehler"], ["Schreib ein Paper Plugin mit /heal", "plugin"], ["Bau ein Jump'n'Run wie Mario", "game2d"], ["Commit das und push es auf GitHub", "git"],
    ["Mach daraus einen Skill", "skill-bauen"], ["Erstelle eine Datei hut.bbmodel für Blockbench", "bbmodel"],
    ["Bau mir in Blender eine Insel mit Palme", "blender"],
  ])("„%s“ lädt %s", (text, id) => expect(ids(text)).toContain(id));
  it.each(["Hallo", "Danke dir", "Was ist 3D?", "Wie spät ist es in Tokio?", "Wer war Goethe"])("„%s“ lädt nichts", (text) => expect(ids(text)).toEqual([]));
  it("nie mehr als drei und nie zu viel Text auf einmal", () => {
    const picked = lib.matchSkills(all, "Bau eine 3D Spiel App mit Design, Animation, Backend, Datenbank, Video, exe, Git, Fehler, Minecraft Plugin, Discord Bot und Excel");
    expect(picked.length).toBeLessThanOrEqual(3);
    expect(picked.reduce((n, s) => n + s.text.length + (s.pc ?? "").length, 0)).toBeLessThan(40000);
  });
  it("Liste immer, Text nur geladen; alter Server schickt das Fachwissen noch selbst", () => {
    const base = lib.skillsPrompt(all, [], { craft: true });
    expect(base.length).toBeLessThan(2600); expect(base).toContain("- 3d: "); expect(base).not.toContain("GELADENE SKILLS (");
    const threeD = lib.findSkill(all, "3D")!;
    expect(lib.skillsPrompt(all, [{ id: "3d", full: false }], { craft: true })).toContain(threeD.text);
    expect(lib.skillsPrompt(all, [{ id: "3d", full: false }], { craft: false })).not.toContain(threeD.text);
    expect(lib.skillsPrompt(all, [{ id: "3d", full: true }], { craft: false })).toContain(threeD.text);
    expect(lib.skillsPrompt(all, [{ id: "game2d", full: true }], { late: true }).length).toBeLessThan(lib.skillsPrompt(all, [{ id: "game2d", full: true }], {}).length);
  });
  it("neue Skills zuerst, Folgefragen behalten die alten, höchstens fünf", () => {
    const pick = (...n: string[]) => n.map((x) => lib.findSkill(all, x)!);
    const a = lib.addSkills(undefined, pick("design", "3d"), false);
    expect(a.added.map((s) => s.id)).toEqual(["design", "3d"]);
    const b = lib.addSkills(a.list, pick("video", "3d"), false);
    expect(b.added.map((s) => s.id)).toEqual(["video"]); expect(b.list.map((x) => x.id)).toEqual(["video", "3d", "design"]);
    expect(lib.addSkills(b.list, pick("git", "exe", "computer"), false).list).toHaveLength(5);
  });
  it("Werkzeug skill ist erlaubt und beide Paketierer setzen die Skills ein", () => {
    expect(lib.toolProblem({ name: "skill", id: "3d" })).toBe("");
    const src = (p: string) => readFileSync(p, "utf8");
    expect(src("src/lib/mythos-code-shared/tools.js").split("/*@@SKILLS@@*/ []").length).toBe(2);
    for (const f of ["src/lib/mythosCli.ts", "scripts/build-desktop.mjs"]) { expect(src(f)).toContain("/*@@SKILLS@@*/ []"); expect(src(f)).toContain("skills.js"); }
  });
  it("Server: gleiche Auswahl für Text und Schritt-Anzeige", () => {
    const packs = relevantPacks("Bau mir ein 3D Rennspiel", 3);
    expect(packs.map((p) => p.id)).toContain("game");
    for (const p of packs) expect(relevantCraftKnowledge("Bau mir ein 3D Rennspiel", 3)).toContain(p.text);
  });
});
