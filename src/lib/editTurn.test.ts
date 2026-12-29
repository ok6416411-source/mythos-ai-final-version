import { describe, expect, it } from "vitest";
import { kit } from "@/lib/mythosKit";

const page = `<!doctype html>
<html>
<head>
<style>
  body { background: #000; }
  .btn { color: red; }
  .card { padding: 8px; }
</style>
</head>
<body>
  <h1>Hallo</h1>
  <button class="btn">Los</button>
  <p>Text</p>
</body>
</html>`;
const chat = [
  { role: "user", content: "Bau mir eine Seite" },
  { role: "assistant", content: "Hier ist sie.\n\n```datei:index.html\n" + page + "\n```\n\nViel Spaß." },
];
const edit = (a: string, b: string) => `<<<<<<< SUCHEN\n${a}\n=======\n${b}\n>>>>>>> ERSETZEN`;

describe("Gezielt ändern statt neu schreiben", () => {
  it("schickt den Hinweis nur bei einem Änderungswunsch an einer vorhandenen Datei", () => {
    const ask = (t: string, h = chat) => kit.editNote([...h, { role: "user", content: t }]);
    expect(ask("passe das Design an")).toContain("SUCHEN");
    expect(ask("make the button blue")).toContain("SUCHEN");
    expect(ask("Schreib alles komplett neu")).toBe("");
    expect(ask("Schick mir den ganzen Code noch mal")).toBe("");
    expect(ask("passe das Design an", [{ role: "user", content: "Hi" }, { role: "assistant", content: "Hallo" }])).toBe("");
    const out = kit.lastTurn([...chat, { role: "user", content: "mach den Knopf blau" }], { edits: true });
    expect(String(out[2].content)).toContain("SUCHEN");
    expect(String(kit.lastTurn([...chat, { role: "user", content: "mach den Knopf blau" }])[2].content)).not.toContain("SUCHEN");
  });
  it("setzt die fertige Datei selbst zusammen", () => {
    const r = kit.applyAnswer("Der Knopf ist jetzt blau.\n\n```edit\n" + edit("  .btn { color: red; }", "  .btn { color: blue; }") + "\n" + edit("<h1>Hallo</h1>", "<h1>Servus</h1>") + "\n```\n\nPasst das?", chat)!;
    expect(r.applied).toBe(2); expect(r.failed).toEqual([]);
    expect(r.text).toContain("```datei:index.html\n<!doctype html>");
    expect(r.text).toContain("color: blue"); expect(r.text).toContain("  <h1>Servus</h1>"); expect(r.text).toContain(".card { padding: 8px; }");
    expect(r.text).not.toMatch(/SUCHEN|<<<<|```edit/);
    expect(r.text.startsWith("Der Knopf ist jetzt blau.")).toBe(true); expect(r.text).toContain("Passt das?");
    // Die neue Fassung ist die Grundlage für die nächste Änderung.
    expect(kit.latestFiles([...chat, { role: "assistant", content: r.text }])[0].code).toContain("color: blue");
  });
  it("findet die Stelle auch mit falscher Einrückung oder einem kleinen Abschreibfehler", () => {
    expect(kit.applyEdit(page, { search: ".btn {color:red;}\n.card { padding: 8px; }", replace: ".btn { color: green; }\n.card { padding: 9px; }" })).toContain("  .btn { color: green; }");
    const near = "<body>\n  <h1>Hallo</h1>\n  <button class=\"btn\">Start</button>\n  <p>Text</p>\n</body>";
    expect(kit.applyEdit(page, { search: near, replace: near.replace("Hallo", "Moin") })).toContain("<h1>Moin</h1>");
    const js = "let a = 1;\n// Hindernisse (3 Stück)\nfor (let i = 0; i < 3; i++) add();\nend();";
    expect(kit.applyEdit(js, { search: "// Hindernisse (3 Stück) anlegen\nfor (let i = 0; i < 3; i++) add();", replace: "// Hindernisse (5 Stück)\nfor (let i = 0; i < 5; i++) add();" })).toBe("let a = 1;\n// Hindernisse (5 Stück)\nfor (let i = 0; i < 5; i++) add();\nend();");
    expect(kit.applyAnswer("Ok.\n```edit\n<<<<<<<\n<h1>Hallo</h1>\n=======\n<h1>Neu</h1>\n>>>>>>> ERSETZEN\n```", chat)!.applied).toBe(1);
    expect(kit.editProse("Ok.\n\n```edit\n<<<<<<<\n<h1>Ha")).toBe("Ok.");
    expect(kit.applyEdit(page, { search: "gibt es nicht", replace: "x" })).toBeNull();
  });
  it("meldet Stellen, die nicht passen, und zeigt beim Schreiben keine Blöcke", () => {
    const r = kit.applyAnswer("Ok.\n" + edit("gibt es nicht", "x"), chat)!;
    expect(r.applied).toBe(0); expect(kit.editFix(r.failed)).toContain("gibt es nicht");
    expect(kit.editProse("Ich mache ihn blau.\n\n```edit\n<<<<<<< SUCHEN\n  .btn { co")).toBe("Ich mache ihn blau.");
    expect(kit.editProse("Beispiel:\n```js\nlet a = 1;\n```")).toBe("Beispiel:\n```js\nlet a = 1;\n```");
    expect(kit.applyAnswer("Ganz normale Antwort", chat)).toBeNull();
  });
});

describe("Git-Konflikte sind keine Änderungen", () => {
  it("lässt Beispiele stehen und versteckt halbe Blöcke", () => {
    const git = "So sieht ein Konflikt aus:\n\n```\n<<<<<<< HEAD\nfarbe = rot\n=======\nfarbe = blau\n>>>>>>> feature\n```\n\nEntscheide dich.";
    expect(kit.applyAnswer(git, [])).toBeNull();
    expect(kit.editStarts(git)).toBe(0);
    expect(kit.editProse(git)).toBe(git);
    const half = "Ok.\n\n```edit\n<<<<<<< .hero\n.hero { pad";
    expect(kit.editStarts(half)).toBe(1);
    expect(kit.editProse(half)).toBe("Ok.");
    expect(kit.editProse("Ok.\n\n```edit\n<<<<<<< SU")).toBe("Ok.");
  });
});

describe("Mythos Code schreibt vorhandene Dateien nicht neu", () => {
  const big = "x".repeat(5000);
  const h = [
    { role: "user", content: "Bau eine Seite" },
    { role: "assistant", content: `<tool>{"name":"write","path":"index.html","content":"${big}"}</tool>` },
    { role: "user", content: "Werkzeug-Ergebnis: OK angelegt" },
    { role: "assistant", content: "Fertig." },
  ];
  const start = 'Ich ändere das Design.\n<tool>{"name":"write","path":"index.html","content":"<!doc';
  it("stoppt nur bei bekannten großen Dateien und nicht bei „komplett neu“", () => {
    expect(kit.rewriteOf(start, [...h, { role: "user", content: "passe das Design an" }])).toBe("index.html");
    expect(kit.rewriteOf(start.replace("index.html", "neu.html"), [...h, { role: "user", content: "passe das Design an" }])).toBe("");
    expect(kit.rewriteOf(start, [...h, { role: "user", content: "Schreib alles komplett neu" }])).toBe("");
    expect(kit.rewriteOf('<tool>{"name":"edit","path":"index.html","old":"a","new":"b"}</tool>', h)).toBe("");
    expect(kit.rewriteFix("index.html")).toContain("mehrere Blöcke");
  });
});

describe("Textarbeit bleibt Textarbeit", () => {
  it("baut kein Spiel und keinen Film, nur weil sie im Text vorkommen", () => {
    for (const t of ["Edit my essay about video games", "Korrigiere: Ich habe gestern ein Spiel gespielt", "Kannst du den Text über mein Computerspiel verbessern", "Schreib einen Aufsatz über Videospiele", "translate this: we made a game", "Verbessere diesen Text über meinen Lieblingsfilm"]) {
      expect(kit.gameWish(t), t).toBeFalsy(); expect(kit.filmWish(t), t).toBeFalsy(); expect(kit.siteWish(t), t).toBeFalsy(); expect(kit.editFilm(t), t).toBe(false);
    }
    for (const t of ["Bau mir ein Snake-Spiel", "Mach ein Textadventure als Spiel", "Schreib mir ein Spiel mit einer Geschichte über Drachen", "make a game with a story", "Bau ein Quiz-Spiel mit Text und Bildern",  "Verbessere das Spiel", "Programmier ein Quiz-Spiel"]) expect(kit.gameWish(t), t).toBeTruthy();
  });
});

describe("Edits baut Mythos selbst", () => {
  it("erkennt den Wunsch und schickt die Edit-Anleitung, jedes Mal mit eigener Richtung", () => {
    for (const t of ["make an edit about Mythos Atlas 5.8, yourself", "mach mir einen Edit über dich", "Mach einen krassen Edit über Haie", "make an edit of messi", "ich will ein TikTok-Edit über die Nacht"]) {
      expect(kit.editFilm(t), t).toBe(true); expect(kit.filmWish(t), t).toBe(true);
      const p = kit.enginePrompt(t, "", false, false, []); expect(p, t).toContain("f.pulse(1)"); expect(p, t).toContain("Richtung für diesen Edit");
    }
    expect(kit.enginePrompt("Mach mir ein Silvester-Video", "", false, false, [])).not.toContain("f.pulse(1)");
  });
  it("Bearbeiten bleibt Bearbeiten", () => {
    for (const t of ["edit the file about mythos", "Mach einen Edit an der Datei von Mythos", "Was ist ein Edit?", "edit this text", "make edit this text", "Mach edit this text", "can you edit this", "I want you to edit this for me", "I need you to edit my essay", "please edit this so it sounds like you",
      "Mach edit this: Hello, how are you today", "can you make an edit to this", "make an edit so you sound nicer", "Kannst du mir das editieren", "Ich will dass du das edit machst", "do an edit\nHi you, this is my message", "Zeig dir den Edit an und verbessere ihn"]) { expect(kit.editFilm(t), t).toBe(false); expect(kit.filmWish(t), t).toBe(false); }
  });
});
