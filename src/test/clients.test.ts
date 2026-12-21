import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { mergeInstructions, mergeProjects, outgoing, packProjects, parseProjects, takeRemote } from "@/lib/accountPrefs";
import { addReport, cleanReport } from "../../supabase/functions/_shared/errorReports";

const src = (p: string) => readFileSync(p, "utf8");
const CLIENTS = {
  Website: src("src/lib/slashCommands.ts"), iPhone: src("src/lib/mythos-handy/Sources/SlashCommands.swift"),
  "Mythos Code": src("src/lib/mythos-code-app/renderer.js"), CLI: src("src/lib/mythos-code-cli/mythos.js"),
};

describe("Alle Clients gleich", () => {
  it.each(["/neu", "/anpassen", "/goal", "/einladen", "/rückblick", "/hilfe"])("%s gibt es überall", (cmd) => {
    for (const [name, text] of Object.entries(CLIENTS)) expect(text.includes(`"${cmd}`), `${cmd} fehlt: ${name}`).toBe(true);
  });
  it.each(["/connectoren", "/koppeln", "/suche", "/wetter", "/image"])("%s gibt es in allen Oberflächen", (cmd) => {
    for (const name of ["Website", "iPhone", "Mythos Code"] as const) expect(CLIENTS[name].includes(`"${cmd}"`), `${cmd} fehlt: ${name}`).toBe(true);
  });
  it("Stand der Server-Funktionen ist gestempelt", () => {
    expect(() => execFileSync("node", ["scripts/stamp-functions.mjs", "--check"], { stdio: "pipe" })).not.toThrow();
  });
});

describe("Konto-Abgleich", () => {
  const p = (id: string, chatIds: string[] = [], instructions = "") => ({ id, name: id, instructions, chatIds, createdAt: 1 });
  it("ein neues, leeres Gerät überschreibt das Konto nicht und übernimmt dessen Stand", () => {
    const out = outgoing({ instructions: "", chatProjects: "[]" }, {}, 100);
    expect(out).toEqual({});
    expect(takeRemote({ value: "Kurz antworten", at: 1 }, out.instructions, undefined)).toBe(true);
  });
  it("die neueste Änderung gewinnt, bewusst Geleertes zählt", () => {
    const seen = { instructions: { value: "alt", at: 5 } };
    const out = outgoing({ instructions: "" }, seen, 100);
    expect(out.instructions).toEqual({ value: "", at: 100 });
    expect(takeRemote({ value: "x", at: 50 }, out.instructions, seen.instructions)).toBe(false);
    expect(takeRemote({ value: "x", at: 200 }, out.instructions, seen.instructions)).toBe(true);
  });
  it("führt beim ersten Mal zusammen, ohne etwas zu verlieren", () => {
    const m = mergeProjects([p("a", ["1"], "A")], [p("a", ["1", "2"]), p("b")]);
    expect(m.map((x) => x.id)).toEqual(["a", "b"]);
    expect(m[0].chatIds).toEqual(["1", "2"]);
    expect(m[0].instructions).toBe("A");
    expect(mergeInstructions("Kurz.", "Locker.")).toBe("Kurz.\nLocker.");
    expect(mergeInstructions("Kurz.", "Kurz.")).toBe("Kurz.");
  });
  it("verkraftet kaputte Daten", () => {
    expect(parseProjects("{")).toBeNull();
    expect(packProjects([p("a")])).toBe(JSON.stringify([p("a")]));
  });
});

describe("Fehlerberichte", () => {
  it("entfernt Persönliches und zählt gleiche Fehler", () => {
    const e = cleanReport({ client: "web", message: "Fehler bei max@test.de mit sk-abcdefghijkl", stack: "at https://x.de/a.js?token=1\nC:\\Users\\Max\\app.js", route: "/app?q=geheim" })!;
    expect(e.message).toBe("Fehler bei [E-Mail] mit [Schlüssel]");
    expect(e.stack).not.toMatch(/token|Max/);
    expect(e.route).toBe("/app");
    const l = addReport(addReport([], "1", e, "t1"), "1", e, "t2");
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ count: 2, first: "t1", last: "t2" });
    expect(cleanReport({ message: "" })).toBeNull();
  });
});
