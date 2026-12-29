import { describe, expect, it } from "vitest";
import { kit } from "@/lib/mythosKit";
import { matchSkills } from "@/test/skillsHelper";

describe("Abnahme am Ende einer Aufgabe", () => {
  it("nimmt nur die echten Worte des Nutzers", () => {
    const w = kit.auditWish([{ role: "user", content: "Bau mir eine KI" }, { role: "assistant", content: "ok" }, { role: "user", content: "Werkzeug-Ergebnis:\nfertig" }, { role: "user", content: "Bevor du fertig bist: …" }, { role: "user", content: "und eine Webseite dazu" }]);
    expect(w).toContain("Bau mir eine KI"); expect(w).toContain("[neueste Nachricht] und eine Webseite dazu");
    expect(w).not.toMatch(/Werkzeug|Bevor/);
  });
  it("lässt kleine Änderungen schnell durch", () => {
    expect(kit.auditNeeded("mach den Knopf blau", 2)).toBe(false);
    expect(kit.auditNeeded("Bau mir eine KI", 300)).toBe(true);
  });
  it("liest die Liste, auch unsauber geschrieben", () => {
    const r = kit.auditRead("Hier:\n- **JA** | Webseite | check ✓\n2. NEIN | ehrlich messen | nur 3 Sätze, kein Testlauf\nNEIN | Daten | 12 Beispiele");
    expect(r?.yes).toBe(1); expect(r?.open.map((x) => x.what)).toEqual(["ehrlich messen", "Daten"]);
    expect(kit.auditRead("Sieht gut aus!")).toBeNull();
    expect(kit.auditTask(r!)).toMatch(/^Bevor du fertig/);
  });
  it("kürzt große Projekte, nennt aber jede Datei", () => {
    const t = kit.auditAsk({ wish: "x", answer: "y", files: Array.from({ length: 9 }, (_, i) => ({ path: `f${i}.js`, text: "a\n".repeat(8000) })), evidence: ["[run] test"] });
    expect(t.length).toBeLessThan(60000); expect(t).toContain("f8.js"); expect(t).toContain("[run] test");
  });
});

describe("Skill „Eigene KI“", () => {
  it("kommt bei KI-Wünschen, ohne 3D-Ballast", () => {
    const s = matchSkills("Bau mir eine eigene kleine KI, komplett selbst trainiert (kein fertiges Modell), dazu eine Webseite");
    expect(s[0]).toBe("ki"); expect(s).not.toContain("3d");
    for (const t of ["Trainier ein Modell, das Katzen und Hunde erkennt", "Bau mir eine KI, die Spam erkennt", "Programmier ein neuronales Netz für Ziffern"]) expect(matchSkills(t), t).toContain("ki");
  });
  it("stört nicht bei anderen Bitten", () => {
    for (const t of ["Bau mir ein Spiel mit KI-Gegnern", "Bau ein 3D-Modell von einem Auto", "Erstelle einen Trainingsplan für die Brust", "Baue meine Website mit einem Chatbot"]) expect(matchSkills(t), t).not.toContain("ki");
  });

  it("macht aus den Fällen des Testers ein eigenes Prüfprogramm und lässt nichts Fremdes zu", () => {
    const plan = '```json\n{"module":"rechner.js","cases":[["rechne(\'1+2\')",3],["process.exit()",1],["rechne(\'\')","!"]],"cmds":[["node a.js","ok"],["rm -rf .","x"],["node -e 1","x"]],"page":"index.html","steps":[{"see":"42"},{"eval":"alert(1)"}],}\n```';
    const calls = kit.testPlan(plan);
    expect(calls.map((c) => c.path || c.cmd || c.url)).toEqual([".mythos/pruefung/test.mjs", "node .mythos/pruefung/test.mjs", ".mythos/pruefung/test2.mjs", "node .mythos/pruefung/test2.mjs", "index.html"]);
    expect(calls[2].content).toContain('"cmds":[["node a.js","ok"]]'); expect(calls[0].content).not.toContain('["process.exit()"'); expect(calls[1].module).toBe("rechner.js"); expect(calls[4].steps).toEqual([{ see: "42" }]);
    expect(kit.testPlan(plan.replace("rechner.js", "../geheim.js").replace("index.html", "https://example.com"))).toHaveLength(2);
    expect(kit.testPlan(plan, "MeinSpiel")[1].cmd).toBe("node MeinSpiel/.mythos/pruefung/test.mjs");
    expect(kit.testPlan("Alles gut!")).toEqual([]);
    const task = kit.auditTask({ yes: 2, open: [{ what: "Fehler", why: "kein Error" }] }, "✓ 1+2\n✗ 1/0 erwartet Error\n3 von 4");
    expect(task).toContain("✗ 1/0"); expect(task).not.toContain("✓ 1+2");
    expect(kit.auditAsk({ wish: "x", answer: "", files: [], evidence: [], proof: "✗ 1/0" })).toContain("UNABHÄNGIGE PRÜFUNG");
  });
});
