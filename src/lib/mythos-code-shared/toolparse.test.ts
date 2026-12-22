import { describe, expect, it } from "vitest";
import TOOL_PARSE from "./toolparse.js?raw";

// toolparse.js wird roh in CLI und App eingefügt – hier genauso auswerten.
const lib = new Function(TOOL_PARSE + "; return { looksLikeServer, verifyTracker, toolProblem, looksLikeTutorial, compactCodingHistory, FERTIG_RE };")();

describe("looksLikeServer", () => {
  it("erkennt Befehle, die nicht von selbst enden", () => {
    for (const c of ["npm run dev", "npx vite --port 3000", "node server.js", "python -m http.server 8000", "npm install && npm run dev", "npx serve dist", "tsc --watch"])
      expect(lib.looksLikeServer(c), c).toBe(true);
  });
  it("lässt normale Befehle mit run laufen", () => {
    for (const c of ["npm run build", "vite build", "npm test", "vitest", "next build", "node script.js", "grep -w foo bar.txt"])
      expect(lib.looksLikeServer(c), c).toBe(false);
  });
});

describe("verifyTracker", () => {
  it("verlangt nach Änderungen erst verify, dann check bei Webseiten", () => {
    const t = lib.verifyTracker();
    expect(t.nudge()).toBe("");
    t.note({ name: "write", path: "index.html" }, "OK geschrieben: index.html");
    expect(t.nudge()).toMatch(/verify/);
    expect(t.nudge()).toMatch(/verify/);
    t.note({ name: "verify" }, "ERGEBNIS: ✓");
    expect(t.nudge()).toMatch(/check/);
    t.note({ name: "check" }, "ERGEBNIS: ✓ Seite lädt ohne Fehler und zeigt Inhalt.");
    expect(t.nudge()).toBe("");
  });
  it("prüft reine Textdateien nicht wie Code", () => {
    const t = lib.verifyTracker();
    t.note({ name: "write", path: "witz.md" }, "OK geschrieben: witz.md");
    expect(t.pending()).toBe(false); expect(t.nudge("Fertig", "Sprachnachricht")).toBe("");
    t.note({ name: "write", path: "app.py" }, "OK geschrieben: app.py");
    t.note({ name: "write", path: "README.md" }, "OK geschrieben: README.md");
    expect(t.pending()).toBe(true);
  });
  it("erkennt die Bestätigung [FERTIG], aber keine echte Antwort", () => {
    for (const x of ["[FERTIG]", "FERTIG.", " **[Fertig]** ✓"]) expect(lib.FERTIG_RE.test(x), x).toBe(true);
    for (const x of ["", "Fertig: Das Spiel läuft.", "Noch nicht fertig"]) expect(lib.FERTIG_RE.test(x), x).toBe(false);
  });
  it("ist zufrieden, wenn geprüft wurde", () => {
    const t = lib.verifyTracker();
    t.note({ name: "edit", path: "src/App.tsx" }, "OK geändert");
    t.note({ name: "verify" }, "ERGEBNIS: ✓ alle Prüfungen bestanden.");
    t.note({ name: "check" }, "ERGEBNIS: ✓ Seite lädt ohne Fehler und zeigt Inhalt.");
    expect(t.nudge()).toBe("");
  });
  it("zählt einen fehlgeschlagenen check nicht als geprüft", () => {
    const t = lib.verifyTracker();
    t.note({ name: "write", path: "app.js" }, "OK geschrieben");
    t.note({ name: "verify" }, "ERGEBNIS: ✓");
    t.note({ name: "check" }, "ERGEBNIS: ✗ Probleme gefunden");
    expect(t.nudge()).toMatch(/check/);
  });
  it("zählt fehlgeschlagene und nicht erkannte Prüfungen niemals als Erfolg", () => {
    for (const result of ["ERGEBNIS: ✗", "Keine automatischen Prüfungen erkannt", "Geprüfter Ordner: Spiel\nFEHLER: npm fehlt", "⚠ SYNTAXFEHLER"]) {
      const t = lib.verifyTracker();
      t.note({ name: "write", path: "main.py" }, "OK geschrieben");
      t.note({ name: "verify" }, result);
      expect(t.pending()).toBe(true);
      expect(t.nudge()).toMatch(/verify/);
    }
  });
  it("hält fehlgeschlagene Tests und reine HTTP-Prüfung offen", () => {
    const t = lib.verifyTracker();
    t.note({ name: "write", path: "index.html" }, "OK geschrieben");
    t.note({ name: "run", cmd: "npm test" }, "Exit: 1\nfailed");
    expect(t.nudge()).toMatch(/verify/);
    t.note({ name: "run", cmd: "npm test" }, "Exit: 0\npassed");
    t.note({ name: "check" }, "ERGEBNIS: ✓ Seite antwortet, alle Dateien laden.");
    expect(t.nudge()).toMatch(/check/);
    expect(t.pending()).toBe(true);
  });
  it("bleibt nach ausgeschöpften Erinnerungen ungeprüft", () => {
    const t = lib.verifyTracker();
    t.note({ name: "write", path: "main.py" }, "OK geschrieben");
    for (let i = 0; i < 8; i++) t.nudge();
    expect(t.pending()).toBe(true);
  });
});

describe("coding context", () => {
  it("behält die Nutzeranforderung und aktuelle Dateien auch bei Wiederholungen", () => {
    const request = "Baue ein 3D-Spiel mit Neustart und Punktestand";
    const file = "const scene = new THREE.Scene();\n".repeat(600);
    const history = [{ role: "user", content: request }, ...Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "Werkzeug-Ergebnis:\n" + i })), { role: "user", content: "Werkzeug-Ergebnis:\n" + file }];
    const compact = lib.compactCodingHistory(history, 2);
    expect(compact[0].content).toBe(request);
    expect(compact.at(-1).content).toContain(file);
    expect(compact.length).toBe(9);
  });
});

describe("toolProblem", () => {
  it("kennt die neuen Prüf-Werkzeuge", () => {
    for (const name of ["start", "logs", "stop", "serve", "check", "verify"]) expect(lib.toolProblem({ name })).toBe("");
  });
});

describe("Anleitung statt Tat", () => {
  const tutorial = "So baust du die exe:\n\n1. Installiere PyInstaller\n2. Führe folgenden Befehl aus:\n```bash\npyinstaller --onefile main.py\n```\n3. Die exe liegt dann in dist.";
  it("erkennt Anleitungen", () => {
    expect(lib.looksLikeTutorial(tutorial)).toBe(true);
    expect(lib.looksLikeTutorial("### ✅ Ergebnis\nDie exe liegt in `dist/main.exe`.\n**Geprüft** – ✓ Datei existiert")).toBe(false);
  });
  it("schickt Mythos zurück an die Arbeit, wenn er nichts getan hat", () => {
    const t = lib.verifyTracker();
    expect(t.nudge(tutorial)).toMatch(/selbst/);
    expect(t.nudge(tutorial)).toBe("");
  });
  it("lässt Antworten nach echter Arbeit in Ruhe", () => {
    const t = lib.verifyTracker();
    t.note({ name: "run", cmd: "pyinstaller --onefile main.py" }, "OK");
    expect(t.nudge(tutorial)).toBe("");
  });
});
