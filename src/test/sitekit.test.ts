// Website- und Film-Baukasten: Wünsche erkennen, Engine einsetzen, Umfragen einlesen, Dienste vorschlagen.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import "@/lib/mythos-code-shared/agentkit.js";
import { matchSkills } from "./skillsHelper";

type AnyKit = Record<string, (...a: unknown[]) => unknown>;
const kit = (globalThis as unknown as { MythosKit: AnyKit }).MythosKit;
const read = (f: string) => readFileSync(`src/lib/mythos-code-shared/${f}.js`, "utf8");
const page = (body: string) => `<!doctype html><html lang="de"><head><title>x</title></head><body><script src="mythos-web.js"></script><script>${body}</script></body></html>`;

describe("Wünsche", () => {
  it("erkennt Websites", () => {
    for (const t of ["Bau mir eine Website für meinen Friseursalon", "Mach mir einen Online-Shop für Sneaker", "Bau einen Friseur-Termin-Shop mit Login", "Ich brauche einen Probenplaner, der eine Umfrage einliest", "Build a landing page for my app"]) expect(kit.siteWish(t), t).toBe(true);
    for (const t of ["Was ist eine Website?", "Bau mir ein Snake Spiel", "Baue ein Workshop-Konzept", "Mach mir ein Photoshop Tutorial", "Mach ein Minecraft Shop Plugin", "Bau eine React App mit Vite", "Hallo"]) expect(kit.siteWish(t), t).toBe(false);
  });
  it("erkennt Filme", () => {
    for (const t of ["Mach mir ein Silvester-Video", "Erstelle eine 20 Sekunden Animation mit Feuerwerk", "/animation Countdown bis Mitternacht"]) expect(kit.filmWish(t), t).toBe(true);
    for (const t of ["Fass das Video zusammen", "Bau ein Rennspiel", "CSS Animation für meinen Button"]) expect(kit.filmWish(t), t).toBe(false);
  });
  it("wählt genau eine Anleitung und bleibt bei der Datei im Chat", () => {
    expect(kit.enginePrompt("Bau mir ein Snake Spiel", "")).toContain("mythos-spiel.js");
    expect(kit.enginePrompt("Mach ein Silvester-Video", "")).toContain("mythos-film.js");
    expect(kit.enginePrompt("Bau eine Website für mein Café", "")).toContain("mythos-web.js");
    expect(kit.enginePrompt("Mach den Knopf rot", page("MythosSite({})"))).toContain("mythos-web.js");
    expect(kit.enginePrompt("Wie wird das Wetter?", "")).toBe("");
  });
  it("Mythos Code lädt den passenden Skill statt allgemeiner Web-Regeln", () => {
    expect(matchSkills("Bau mir eine Website für meinen Friseursalon mit Buchung")).toContain("site");
    expect(matchSkills("Bau mir eine Website für meinen Friseursalon mit Buchung")).not.toContain("web");
    expect(matchSkills("Mach mir ein Silvester-Video")[0]).toBe("film");
    expect(matchSkills("Bau eine React App mit Login")).not.toContain("site");
  });
});

describe("Dienste", () => {
  it("schlägt höchstens zwei vor und nichts, was schon drin ist", () => {
    const l = kit.siteServices("Shop mit Login und Bezahlung", [{ name: "Stripe" }], "de", page("MythosSite({})")) as { id: string; connected: boolean }[];
    expect(l.map((x) => x.id)).toEqual(["supabase", "stripe"]);
    expect(l[1].connected).toBe(true);
    expect((kit.siteServices("Shop mit Login", [], "de", page('MythosSite({supabase:{url:"x"}})')) as { id: string }[]).map((x) => x.id)).not.toContain("supabase");
  });
  it("gibt das SQL nur bei verbundenem Supabase mit und nie den geheimen Schlüssel", () => {
    expect(kit.enginePrompt("Bau eine Website mit Login", "", false, false, [{ name: "Supabase" }])).toContain("create table if not exists public.site_inbox");
    expect(kit.enginePrompt("Bau eine Website mit Login", "", false, false, [])).not.toContain("create table");
    const sql = kit.siteSql("Mein Laden!") as string;
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("values ('mein-laden')");
  });
});

describe("Baukasten", () => {
  it("wird fest eingesetzt", () => {
    const out = kit.inlineGame(page("MythosSite({})"), "", "", read("sitekit")) as string;
    expect(out).not.toMatch(/<script[^>]+src=/); expect(out).toContain("MythosSite({})"); expect(out).toContain("charset");
    expect(kit.inlineGame(page("x"), "SPIEL", "FILM", "")).toContain('src="mythos-web.js"');
  });
  it("liest eine Google-Forms-Umfrage ein und findet die Schnittmenge", async () => {
    document.body.innerHTML = "";
    new Function(read("sitekit"))();
    const w = window as unknown as { MythosSite: (o: unknown) => void; __mythosSite: { check(): string[]; state(): { data: Record<string, Record<string, unknown>[]> }; importText(t: string, o: { to: string }): void } };
    w.MythosSite({ name: "Probe", app: true, data: { leute: { one: "Person", fields: { name: "text", instrument: ["Surdo", "Caixa"], da: "check", skills: { type: "levels", levels: ["nein", "Hilfe", "sicher"] } }, start: [] } },
      blocks: [{ type: "import", to: "leute" }, { type: "picker", of: "leute", flag: "da" }, { type: "coach", of: "leute", key: "skills" }] });
    await new Promise((r) => setTimeout(r, 30));
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; }; HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
    w.__mythosSite.importText('"Zeitstempel","Name","Instrument","Wie sicher? [Break 1]","Wie sicher? [Break 2]"\n"1.1.2026","Person A","Surdo","Kann ich sicher","Kann ich noch nicht"\n"1.1.2026","Person B","Caixa","Kann ich sicher","Kann ich mit Hilfe"\n', { to: "leute" });
    const ok = [...document.querySelectorAll("button")].find((b) => /Übernehmen/.test(b.textContent || "")); ok?.click();
    await new Promise((r) => setTimeout(r, 30));
    const l = w.__mythosSite.state().data.leute;
    expect(l.map((x) => x.name)).toEqual(["Person A", "Person B"]);
    expect(l.map((x) => x.skills)).toEqual([{ "Break 1": 2, "Break 2": 0 }, { "Break 1": 2, "Break 2": 1 }]);
    expect(w.__mythosSite.check()).toEqual([]);
  });
});
