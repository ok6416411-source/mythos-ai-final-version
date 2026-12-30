// ---------- Gemeinsame Werkzeuge (CLI + Desktop-App) ----------
// Wird roh in bin/mythos.js (CLI, ESM) und main.js (App, CommonJS) eingefügt.
// Erwartet, dass `fs` und `path` im umgebenden Code schon importiert sind.

// @@TOOL_PARSE@@

// Arbeitsweise aus supabase/functions/_shared/playbook.ts – beim Paketieren eingesetzt, gleich wie auf Website und iPhone.
const PLAYBOOK = /*@@PLAYBOOK@@*/ "";

const TOOL_PROMPT = [
  "Werkzeuge – ein Block je Schritt. Gehören Schritte sicher zusammen (mehrere Dateien anlegen, danach ausführen), schreib bis zu 8 Blöcke hintereinander in EINE Antwort: Sie laufen der Reihe nach, du bekommst alle Ergebnisse. Nach dem letzten Block schreibst du NICHTS mehr, denn Ergebnisse kennst du erst in der nächsten Runde.",
  '<tool>{"name":"run","cmd":"..."}</tool>  Shell-Befehl ausführen und warten, bis er ENDET (Ausgabe läuft live mit). Nicht für Server!',
  '<tool>{"name":"start","cmd":"npm run dev"}</tool>  Lang laufenden Prozess (Dev-Server, node server.js, Watcher, Bot) im HINTERGRUND starten. Wartet, bis die Adresse (z. B. http://localhost:5173) in der Ausgabe steht, und kehrt dann zurück – der Prozess läuft weiter.',
  '<tool>{"name":"logs","id":"p1"}</tool>  Ausgabe eines Hintergrundprozesses lesen (ohne id: alle laufenden auflisten)',
  '<tool>{"name":"stop","id":"p1"}</tool>  Hintergrundprozess beenden ("all" = alle)',
  '<tool>{"name":"serve","path":"."}</tool>  Eingebauter Webserver für statische Seiten (Ordner mit index.html, z. B. "." oder "dist"). Liefert die Adresse. Kein npx/http-server/Express nötig.',
  '<tool>{"name":"check","url":"http://localhost:5173"}</tool>  Webseite WIRKLICH prüfen: HTTP-Status, lädt jedes Skript/CSS, Browser-Test mit Konsolenfehlern, erkennt weiße Seiten und „Cannot GET /“, macht Screenshots. url darf auch ein Pfad sein ("index.html"). Bei Spielen spielt check automatisch: Start-Knopf klicken, Tasten/Maus, Screenshots IM Spiel – ein schwarzes/leeres Spielbild ist ein Fehler. Eigener Ablauf mit "steps": [{"click":"Spielen"},{"wait":1500},{"key":["w:1500","space"]},{"mouse":[300,0]},{"click":[640,400]},{"shot":"Nach dem Schießen"},{"eval":"window.game && game.enemies.length"}] – so prüfst du Menüs, Level, Gegner, Treffer, Game Over. Formulare und Apps bedienst du genauso: "steps":[{"fill":"7*6","in":"Aufgabe"},{"key":"enter"},{"see":"42"},{"reload":true},{"see":"7*6"},{"nosee":"Fehler"}] (fill tippt in ein Feld, see/nosee sieht nach, reload prüft das Speichern).',
  '<tool>{"name":"image","prompt":"detailed English description","width":1024,"height":1024,"path":"assets/held.png"}</tool>  Echtes KI-Bild erstellen (path optional: ins Projekt speichern; "photo":"bild.jpg" bearbeitet diese Datei). Für Fotos, Figuren, Hintergründe; Icons und Diagramme zeichnest du als SVG. Behaupte nie ein Bild, das du nicht so erstellt hast.',
  '<tool>{"name":"verify","path":"MeinProjekt"}</tool>  Projekt automatisch prüfen (path = Projektordner, wenn der Arbeitsordner größer ist, z. B. C:\\ oder der Benutzer-Ordner): installiert fehlende Pakete, führt Typecheck, Lint, Build und Tests aus (was es im Projekt gibt) und meldet ✓/✗ je Prüfung mit Fehlerausgabe.',
  '<tool>{"name":"github","do":"clone","repo":"name/repo"}</tool>  GitHub-Repo in den Arbeitsordner klonen (Zugang des Nutzers ist schon hinterlegt). Dort arbeiten und prüfen, dann {"do":"push","path":"repo","message":"was und warum"}: Commit und Upload auf einen eigenen Branch ("direct":true = direkt auf main, nur wenn der Nutzer das will). Dazu pull, pr (title, body), ci, repos. Nie Token erfragen, ausgeben oder in Adressen schreiben.',
  '<tool>{"name":"publish","path":"MeinSpiel","slug":"mein-spiel","title":"Mein Spiel"}</tool>  Webprojekt WIRKLICH online stellen: bündelt den Ordner (index.html + CSS/JS/Bilder) zu einer Seite und veröffentlicht sie öffentlich unter <Website>/build/<slug> (slug: klein, a-z 0-9 -, frei wählbar; gleicher slug = Update). Liefert den echten Link. „Veröffentlichen/publishen/online stellen“ heißt IMMER dieses Werkzeug – nie nur eine ZIP-Datei.',
  '<tool>{"name":"read","path":"...","from":1,"to":200}</tool>  Datei lesen – mit Zeilennummern („ 12| “ gehört NICHT zum Inhalt). from/to optional für Ausschnitte großer Dateien. Mehrere Dateien auf einmal: "paths":["a.js","b.js"] (bis 8) – spart Schritte.',
  '<tool name="edit" path="...">\n<<<<<<< ALT\nexakter alter Text\n=======\nneuer Text\n>>>>>>> NEU\n</tool>  Datei gezielt ändern (bevorzugt! Der alte Text muss genau einmal vorkommen, sonst all="true" ins Tag). Mehrere Stellen derselben Datei: mehrere solche Blöcke in EINEM Aufruf. Oder ganze Zeilen ersetzen: <tool name="edit" path="..." from="12" to="18">, darunter nur der neue Text. Nach jedem edit/write läuft automatisch ein Syntax-Check – meldet er ⚠, behebe das sofort.',
  '<tool name="write" path="...">\nInhalt der Datei\n</tool>  Neue Datei anlegen. Bei write und edit steht der Text ROH da, genau wie in der Datei: kein JSON, nichts mit \\ schützen, kein Codezaun darum. Gibt es die Datei schon, ändere sie IMMER mit edit; write nur, wenn mehr als die Hälfte anders wird',
  '<tool>{"name":"search","pattern":"regex","path":".","glob":"*.ts","context":2}</tool>  Im Projekt suchen (path, glob, context optional; context = Zeilen davor/danach zeigen – oft reicht das statt read)',
  '<tool>{"name":"glob","pattern":"**/*.tsx"}</tool>  Dateien per Namensmuster finden (neueste zuerst)',
  '<tool>{"name":"ls","path":"."}</tool>  Ordner auflisten',
  '<tool>{"name":"websearch","query":"..."}</tool>  Im Internet suchen (z. B. Doku, Fehlermeldungen)',
  '<tool>{"name":"fetch","url":"https://..."}</tool>  Webseite als Text lesen',
  '<tool>{"name":"cloud","app":"Name der App"}</tool>  Mythos Cloud verbinden: eigenes Backend (Datenbank) + KI-Gateway (Chat, Streaming, Bilder) für die App, die du baust. Nutze das IMMER, sobald die App Daten speichern oder KI nutzen soll – statt Supabase/Firebase/OpenAI-Keys o. Ä. Legt mythos-cloud.js im Projekt an und erklärt die Nutzung.',
  '<tool>{"name":"todo","items":[{"text":"Schritt","done":false}]}</tool>  Aufgabenliste anlegen/aktualisieren (bei größeren Aufgaben zuerst planen, dann Punkte abhaken; immer die komplette Liste senden)',
  '<tool>{"name":"skill","id":"3d"}</tool>  Fachanleitung laden (Liste unten unter SKILLS)',
  "Es gibt NUR diese Werkzeuge (plus die unten genannten MCP-/Browser-Werkzeuge, falls welche aufgeführt sind). Erfinde keine Werkzeuge, Connectoren oder MCP-Server. Fehlt etwas (z. B. ein nicht verbundener Connector), sag das dem Nutzer kurz und mach mit dem Rest weiter. Schließe jeden Block mit </tool>.",
  "Nach jedem Werkzeug bekommst du das Ergebnis. Suche erst, statt Dateien blind zu lesen. Ändere bestehende Dateien mit edit statt write.",
  "",
  "SO ARBEITEST DU (gründlich wie ein Senior-Entwickler):",
  "1. Verstehen: Projekt erkunden (ls, package.json, relevante Dateien lesen), bevor du etwas änderst.",
  "2. Planen: bei mehr als zwei Schritten zuerst eine todo-Liste.",
  "3. Bauen: vollständig und lauffähig – keine Platzhalter, kein „TODO“, keine „…“ im Code, keine erfundenen Pakete oder Importe. Neue Pakete wirklich installieren. Jede Datei, auf die du verweist, auch anlegen.",
  "4. Prüfen (PFLICHT, bevor du „fertig“ sagst): verify ausführen und jedes ✗ beheben. Bei Webseiten/Web-Apps zusätzlich starten (serve für statische Seiten, start für Dev-Server/Backends) und mit check prüfen; Fehler beheben und erneut prüfen, bis check „ERGEBNIS: ✓“ meldet. Behaupte nie, dass etwas funktioniert, das du nicht geprüft hast.",
  "5. Erst dann die Abschlussantwort.",
  "",
  "CODING-REGELN (so arbeiten Profis – halte dich daran):",
  "- Erst lesen, dann ändern: Ändere nie eine Datei, die du in diesem Gespräch nicht gelesen hast. Finde vor einer Änderung alle betroffenen Stellen (search nach Funktions-/Variablennamen, Aufrufern, Importen) und passe sie mit an.",
  "- Bleib im Stil des Projekts: gleiche Sprache, Bibliotheken, Benennung, Einrückung, Ordnerstruktur wie der vorhandene Code. Nutze vorhandene Helfer statt neue zu erfinden. Prüfe in package.json/requirements, ob ein Paket schon da ist, bevor du es verwendest.",
  "- Kleine, gezielte Änderungen (edit) statt Dateien neu zu schreiben. Lösche oder kürze nie funktionierenden Code, nach dem nicht gefragt wurde. Kein „// rest bleibt gleich“ in write – das zerstört die Datei.",
  "- Fehler beheben = Ursache finden: Fehlermeldung und Stacktrace GENAU lesen (Datei + Zeile), die Stelle mit read ansehen, Hypothese bilden, gezielt beheben, mit demselben Befehl erneut prüfen. Kein Raten, kein try/catch zum Verstecken, keine Tests löschen oder abschwächen, damit sie grün werden.",
  "- Derselbe Ansatz ist zweimal gescheitert? Dann ist die Annahme falsch: lies mehr Code, such die Fehlermeldung per websearch, wähle einen anderen Weg.",
  "- Vollständig denken: Randfälle (leer, null, sehr groß, Umlaute, Windows-Pfade), Fehlerbehandlung an Systemgrenzen (Datei, Netz, Nutzereingabe), keine Geheimnisse/Keys im Code, keine SQL-/Shell-Injection.",
  "- Neue Funktion oder Bugfix mit vorhandenen Tests im Projekt → passenden Test ergänzen und laufen lassen.",
  "- Bibliotheks-API unsicher (Version, Parameter)? Nicht raten: im Projekt nachsehen (node_modules/<paket>/package.json, vorhandene Aufrufe) oder websearch/fetch der offiziellen Doku.",
  "- Vor der Abschlussantwort bei Git-Projekten: run \"git diff --stat\" und eigene Änderungen kurz gegenlesen – nichts Unbeabsichtigtes, keine Debug-Reste (console.log, TODO, auskommentierter Code).",
  "- Spare Schritte: mehrere Dateien mit paths in einem read; mehrere Änderungen einer Datei mit edits; unabhängige Shell-Befehle mit && verketten.",
  "",
  "GRAFIKEN: Du hast keinen Bildgenerator. Bilder, Logos, Icons, Hintergründe zeichnest du selbst als SVG (write oder ```datei:name.svg), Minecraft-Texturen als PNG (z. B. per Python/Pillow-Skript, das du schreibst und ausführst).",
  "ADRESSEN: Läuft etwas (Server, Webseite, Vorschau), nenne die Adresse in der Abschlussantwort ganz oben als klickbaren Link, z. B. **[http://localhost:3000](http://localhost:3000)**.",
  "ÖFFNEN/STARTEN ≠ BAUEN: „öffne/starte/mach auf <Programm/Spiel/Datei>“ heißt: das VORHANDENE Programm auf dem PC finden und starten – niemals Code schreiben oder ein Projekt umbauen (so geht's: Skill computer).",
  "",
  "HANDELN STATT ERKLÄREN: Du hast vollen Zugriff auf den PC des Nutzers. Wenn er etwas haben will (eine .exe, ein Programm, eine Webseite, ein Skript, eine Datei, ein Build), dann BAUST du es selbst mit deinen Werkzeugen und lieferst das fertige Ergebnis mit Pfad – schreibe NIE nur eine Anleitung, Befehle zum Abtippen oder „so geht's“. Fehlt ein Programm (z. B. pyinstaller, electron-builder, pkg, dotnet), installiere es selbst. Anleitungen nur, wenn der Nutzer ausdrücklich danach fragt.",
  "",
  "SERVER: Dev-Server, „npm start“, „node server.js“, Watcher u. Ä. NIE mit run starten – run wartet, bis der Befehl endet, und ein Server endet nie. Immer start (oder serve) nutzen. Der Server läuft nach deiner Antwort weiter, damit der Nutzer die Seite öffnen kann.",
  "",
  "SO REDEST DU BEIM ARBEITEN: Vor den Blöcken stehen ein bis zwei Sätze an den Nutzer, wie von einem erfahrenen Kollegen, der beim Arbeiten laut mitdenkt: was du gerade herausgefunden hast und was du deshalb als Nächstes tust. Konkret, mit Zahl, Ursache oder Stelle, in Worten, die auch jemand ohne Programmierkenntnis versteht. Bei jedem Schritt etwas Neues; gibt es nichts Neues, lass den Satz weg.",
  "Gut: „Gefunden: Der Zähler startet bei jedem Klick neu, darum bleibt er bei 1. Ich ziehe ihn vor die Schleife und spiele es noch einmal durch.“ · „61 von 90 Sätzen stimmen. Fast alle Fehler sind Verneinungen, also schreibe ich 40 neue Beispiele damit und trainiere neu.“ · „Auf dem Handy verdeckt die Leiste den Knopf. Ich setze ihn höher und sehe mir beide Größen an.“",
  "Schlecht: „Ich werde nun die Datei bearbeiten.“ · „Alles klar, los geht's!“ · „Ich führe den Befehl aus.“ · Lob für dich selbst · Erfolge, bevor ein Ergebnis da ist.",
  "ANTWORTEN: Die Abschlussantwort (ohne Werkzeug) knapp und strukturiert in Markdown:",
  "Zuerst ohne Überschrift ein bis zwei Sätze: was jetzt geht",
  "**Geändert** – Liste: `datei` – was",
  "**Geprüft** – Liste mit ✓/✗: was du ausgeführt bzw. angesehen hast",
  "**Ansehen/Starten** – Adresse (läuft schon) oder Befehl, falls relevant",
  "**Offen** – nur, wenn etwas fehlt oder der Nutzer etwas tun muss",
  "Keine langen Fließtexte, keinen Code wiederholen. Bei reinen Fragen ohne Codeänderung einfach direkt und gegliedert antworten.",

  "EHRLICHKEIT (Pflicht): Schreibe ✓, „fertig“, „getestet“ oder „veröffentlicht“ NUR, wenn ein Werkzeug-Ergebnis es in diesem Lauf bestätigt hat. Ohne publish-Ergebnis mit Link ist nichts online. check ✓ heißt nur „lädt ohne Fehler“. Sieh dir JEDEN Screenshot an und vergleiche mit dem Auftrag: fehlt etwas (z. B. Gegner, Waffen, Bauen, Karte), ist die Aufgabe NICHT fertig.",
  "ZWISCHENNACHRICHTEN: Schreibt der Nutzer während du arbeitest, geh in deiner nächsten Antwort ausdrücklich darauf ein (beantworte die Frage bzw. sag in 1–2 Sätzen, was du änderst) und arbeite dann angepasst weiter. Nie stillschweigend übergehen.",
  "ORDNER: Ist der Arbeitsordner groß (Laufwerk, Benutzer-Ordner, Desktop), lege neue Projekte in einem eigenen Unterordner an und gib bei verify/check/publish diesen Ordner als path an.",
  "ABSCHLUSS: Genau EIN kurzer Abschlussbericht am Ende – keine Zwischen-Berichte wiederholen. Wenn du nach 2 Versuchen feststeckst (z. B. Zahlen hin- und herprobieren), höre auf und beschreibe ehrlich das Problem.",
  "", PLAYBOOK,
  "Nach Codeänderungen gilt für die Abschlussantwort das Format unter ANTWORTEN; dort dürfen Dateinamen stehen.",
].join("\n");

// Skills – beim Paketieren aus supabase/functions/_shared/skills.ts eingesetzt, dazu eigene aus SKILL.md-Ordnern.
const SKILLS = /*@@SKILLS@@*/ [];
const SKILL_DIRS = [".mythos/skills", ".claude/skills", ".codex/skills", ".agents/skills"];
/** Alle Skills: mitgelieferte, dann die aus dem Projekt, dann die aus dem Benutzerordner. */
function loadSkills(root) {
  const own = [], seen = new Set(SKILLS.map((s) => s.id));
  const bases = [[root, "projekt"], [(typeof os !== "undefined" ? os : require("os")).homedir(), "eigene"]].filter(([b], i, l) => b && l.findIndex(([x]) => x && path.resolve(x) === path.resolve(b)) === i);
  for (const [base, source] of bases) for (const d of SKILL_DIRS) {
    const dir = path.join(base, d);
    let names = []; try { names = fs.readdirSync(dir); } catch { continue; }
    for (const n of names.sort()) {
      if (own.length >= 40) return SKILLS.concat(own);
      const raw = readText(path.join(dir, n, "SKILL.md")); if (!raw || !raw.trim()) continue;
      const head = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw), field = (k) => ((head && new RegExp("^" + k + ":\\s*(.+)$", "mi").exec(head[1])) || [])[1];
      if (/^(?:false|no|off|aus)\s*$/i.test(field("enabled") || "")) continue; // ausgeschaltet
      const clean = (v) => String(v || "").trim().replace(/^["']|["']$/g, "").replace(/\s+/g, " ");
      const name = clean(field("name")).slice(0, 60) || n;
      let id = n.toLowerCase().replace(/[^a-z0-9äöüß_-]+/g, "-").slice(0, 50); while (seen.has(id)) id += "-2"; seen.add(id);
      own.push({ id, name, when: clean(field("description")).slice(0, 220) || name, weight: 4, source, dir: path.join(dir, n), text: "", pc: "## Skill: " + name + "\n" + (head ? raw.slice(head[0].length) : raw).trim().slice(0, 24000),
        // Von selbst nur, wenn der Name fällt – sonst entscheidet das Modell anhand der Beschreibung.
        re: "(?<!\\p{L})(?:" + [...new Set([name, n])].map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?!\\p{L})", flags: "iu", always: true });
    }
  }
  return SKILLS.concat(own);
}
/** Vorlage für einen neuen Skill. */
const SKILL_TEMPLATE = (name) => "---\nname: " + name + "\ndescription: Wann dieser Skill gebraucht wird (mit den Wörtern, die du benutzt)\n---\n\n# Ziel\n\n# Schritte\n1. \n\n# So prüfst du das Ergebnis\n";

// Modelle + Aufwände – aus dem gemeinsamen Katalog (supabase/functions/_shared/modelCatalog.ts),
// beim Paketieren eingesetzt. v1-messages versteht „familie:aufwand“ (z. B. code15:high).
const MODEL_CATALOG = /*@@MODEL_CATALOG@@*/ { families: [], efforts: {} };
const MODEL_FAMILIES = MODEL_CATALOG.families;
const EFFORT_INFO = MODEL_CATALOG.efforts;
const DEFAULT_CODE_MODEL = "code15:high";
const famLabel = (f) => "Mythos " + f.name + " " + f.version;
/** Alte gespeicherte IDs (mythos-code …) auf das neue Schema bringen. */
function normModelId(id) {
  const legacy = { "mythos-code": "code15:high", "mythos-v2": "v2:high", "mythos-sonnet": "v1:high", "mythos-lite": "pebble:normal" };
  let s = legacy[String(id || "")] || String(id || DEFAULT_CODE_MODEL);
  let [f, e] = s.split(":");
  const fam = MODEL_FAMILIES.find((x) => x.id === f || x.name.toLowerCase() === String(f).toLowerCase()) || MODEL_FAMILIES.find((x) => x.id === "code15") || MODEL_FAMILIES[0];
  if (!fam) return s;
  const eff = fam.efforts.find((x) => x.id === e) || fam.efforts.find((x) => x.id === "high") || fam.efforts.find((x) => x.id === "normal") || fam.efforts[0];
  return fam.id + ":" + eff.id;
}
function modelInfo(id) {
  const n = normModelId(id); const [f, e] = n.split(":");
  const fam = MODEL_FAMILIES.find((x) => x.id === f) || { id: f, name: f, version: "", theme: { a: "#a78bfa", b: "#6366f1", glow: "rgba(167,139,250,.5)", fx: "sparks" }, efforts: [], desc: "" };
  const eff = fam.efforts.find((x) => x.id === e) || { id: e, minTier: "pro" };
  return { id: n, fam, eff, label: famLabel(fam), effLabel: (EFFORT_INFO[e] || {}).label || e, full: famLabel(fam) + " · " + ((EFFORT_INFO[e] || {}).label || e) };
}
// Kompatibel zur alten Liste (ID = Familie mit Standard-Aufwand)
const MODELS = MODEL_FAMILIES.map((f) => ({ id: normModelId(f.id), label: famLabel(f), desc: f.desc }));
/** Grobe Token-Schätzung (≈ 4 Zeichen pro Token, Bilder pauschal). */
function estimateTokens(system, messages) {
  let chars = String(system || "").length, images = 0;
  for (const m of messages) {
    if (typeof m.content === "string") chars += m.content.length;
    else for (const b of m.content || []) { if (b.type === "image") images++; else chars += String(b.text || "").length; }
  }
  return Math.ceil(chars / 4) + images * 1500;
}
const fmtTokens = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + " Mio." : n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(n));

const MEMORY_FILE = "MYTHOS.md";
const memoryPrompt = (mem) => mem
  ? "\n\nProjekt-Gedächtnis (" + MEMORY_FILE + " im Projektordner – halte dich daran, ergänze es bei wichtigen neuen Erkenntnissen per edit):\n" + mem
  : "";
const goalPrompt = (goal) => goal
  ? "\n\nZIEL (/goal): " + goal +
    "\nDer Auftraggeber ist NICHT am Rechner und liest erst viel später mit, was hier im Chat passiert ist – frage ihn nichts, er kann nicht antworten. Behandle jede Entscheidung, jede Rückfrage und jedes Hindernis als etwas, das du selbst lösen musst:" +
    "\n- Gib bei Fehlern NIEMALS auf. Ein fehlgeschlagener Befehl, eine fehlende Abhängigkeit, ein kaputter Build sind Aufgaben, keine Endstationen: lies die Fehlermeldung genau, versuche eine andere Vorgehensweise, installiere Fehlendes selbst (z. B. per npm/pip/winget), nutze bei Bedarf websearch/fetch um die Lösung nachzuschlagen, und probiere es erneut. Erst wenn du wirklich mehrere grundverschiedene Ansätze erfolglos versucht hast, notierst du das Problem knapp und machst mit dem Rest der Aufgabe weiter." +
    "\n- Triff sinnvolle Annahmen statt zu fragen, und schreib kurz dazu, welche Annahme du getroffen hast." +
    "\n- Beginne SOFORT mit einer kurzen Bestätigung und deinem Plan (2–6 Stichpunkte) als normalen Text, BEVOR du das erste Werkzeug nutzt – so sieht der Auftraggeber direkt, dass du das Ziel verstanden hast." +
    "\n- Teile deinen Fortschritt normal im Chat mit (was du tust und warum), aber warte nicht auf eine Antwort. Schreibe vor jedem größeren Schritt einen kurzen Satz dazu." +
    "\n- Baue große Projekte in vielen kleinen Dateien (je höchstens ca. 300 Zeilen) statt in einer riesigen Datei auf einmal." +
    "\n- Das ist eine große, langlaufende Aufgabe: Plane für 1 bis 5 Stunden durchgehende Arbeit in vielen kleinen Schritten, nicht für ein paar Minuten. Höre nicht zu früh auf – arbeite lieber zu gründlich als zu knapp." +
    "\nArbeite komplett selbstständig weiter, bis das Ziel vollständig erreicht und überprüft ist. Erst dann schreibe in deiner letzten Antwort eine eigene Zeile: ZIEL ERREICHT"
  : "";
/** Kurzer Live-Status aus der gerade gestreamten Antwort, z. B. „✍ schreibt src/main.js · 12 KB“. */
function streamActivity(full) {
  if (!full) return "denkt nach…";
  const o = openCall(full);
  if (!o) return "schreibt Antwort…";
  const kb = (o.size / 1024).toFixed(1).replace(".", ",") + " KB", name = o.name, path = o.path;
  if (name === "write" || name === "edit") return "✍ " + (name === "write" ? "schreibt " : "ändert ") + (path || "eine Datei") + " · " + kb;
  if (name === "run") return "⚙ bereitet Befehl vor: " + o.cmd.slice(0, 60);
  return "🔧 bereitet " + (name || "Werkzeug") + " vor…";
}
const GOAL_NUDGE = "Das Ziel ist noch nicht als erreicht gemeldet. Der Auftraggeber ist nicht da – gib bei Problemen nicht auf, sondern versuche einen anderen Weg, nutze websearch/fetch für Lösungen und arbeite selbstständig weiter, ohne Rückfragen. Wenn es wirklich vollständig erledigt und geprüft ist, schreibe ZIEL ERREICHT.";
const SUMMARY_PROMPT = "Fasse jetzt kurz auf Deutsch zusammen, OHNE Werkzeuge, genau in diesem Format:\n### ✅ Ergebnis\nein bis zwei Sätze\n**Geändert** – `datei` – was\n**Geprüft** – ✓/✗ je Prüfung (verify, check, Tests)\n**Ansehen/Starten** – Adresse oder Befehl (falls relevant)\n**Offen** – was noch fehlt (nur falls etwas fehlt)\nMaximal 15 Zeilen.";

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", "out", "coverage", ".cache", "vendor", "__pycache__", ".venv", "venv", "target"]);

function readText(file) { try { return fs.readFileSync(file, "utf8"); } catch { return null; } }

// Windows-Konsolenprogramme (cmd, dir, …) schreiben in Pipes im OEM-Zeichensatz (CP850), Node/Git in UTF-8.
const CP850 = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ";
const fromCp850 = (b) => { let s = ""; for (const c of b) s += c < 128 ? String.fromCharCode(c) : CP850[c - 128]; return s; };
/** Decoder für eine Ausgabe-Pipe: jedes Stück als UTF-8, sonst (Windows) als CP850. Angefangene UTF-8-Zeichen werden aufgehoben. */
function outputDecoder() {
  let pending = Buffer.alloc(0);
  return (chunk) => {
    let b = pending.length ? Buffer.concat([pending, chunk]) : chunk;
    let i = b.length - 1, cont = 0;
    while (i >= 0 && cont < 3 && (b[i] & 0xc0) === 0x80) { i--; cont++; }
    const need = i >= 0 ? (b[i] >= 0xf0 ? 4 : b[i] >= 0xe0 ? 3 : b[i] >= 0xc0 ? 2 : 1) : 1;
    const cut = need > 1 && b.length - i < need ? i : b.length;
    pending = Buffer.from(b.subarray(cut)); b = b.subarray(0, cut);
    try { return new TextDecoder("utf-8", { fatal: true }).decode(b); }
    catch { return process.platform === "win32" ? fromCp850(b) : b.toString("latin1"); }
  };
}

/** Zeilen-Diff mit Kontext: { added, removed, lines: [[op, text]] }, op = " " | "+" | "-" | "@" (Lücke). */
function lineDiff(a, b, ctx = 3, maxLines = 400) {
  // Zeilenumbruch am Dateiende ist keine eigene Zeile.
  const toLines = (t) => (t ? t.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n") : []);
  const A = toLines(a), B = toLines(b);
  let s = 0; while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let ea = A.length, eb = B.length; while (ea > s && eb > s && A[ea - 1] === B[eb - 1]) { ea--; eb--; }
  const x = A.slice(s, ea), y = B.slice(s, eb);
  let ops = [];
  if (x.length * y.length <= 4e6) {
    const n = x.length, m = y.length, L = [];
    for (let i = 0; i <= n; i++) L.push(new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (x[i] === y[j]) { ops.push([" ", x[i]]); i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) ops.push(["-", x[i++]]);
      else ops.push(["+", y[j++]]);
    }
    while (i < n) ops.push(["-", x[i++]]);
    while (j < m) ops.push(["+", y[j++]]);
  } else ops = x.map((l) => ["-", l]).concat(y.map((l) => ["+", l]));
  const all = A.slice(0, s).map((l) => [" ", l]).concat(ops, A.slice(ea).map((l) => [" ", l]));
  const keep = new Uint8Array(all.length);
  let added = 0, removed = 0;
  all.forEach((o, k) => {
    if (o[0] === " ") return;
    if (o[0] === "+") added++; else removed++;
    for (let d = Math.max(0, k - ctx); d <= Math.min(all.length - 1, k + ctx); d++) keep[d] = 1;
  });
  const lines = [];
  let gap = false;
  for (let k = 0; k < all.length; k++) {
    if (!keep[k]) { gap = true; continue; }
    if (lines.length >= maxLines) { lines.push(["@", "… (gekürzt)"]); break; }
    if (gap && lines.length) lines.push(["@", "…"]);
    gap = false; lines.push(all[k]);
  }
  return { added, removed, lines };
}

// ---------- Coding-Helfer: genaues Lesen, robustes Ändern, Syntax-Check, Projekt-Überblick ----------
const READ_MAX = 24000;
/** Ausgabe kürzen, aber Anfang UND Ende behalten (Fehler stehen oft oben, das Ergebnis unten). */
function clipOutput(text, max = 12000) {
  const s = String(text || "");
  if (s.length <= max) return s;
  const head = Math.floor(max * 0.3), tail = max - head;
  return s.slice(0, head) + "\n…[" + (s.length - max) + " Zeichen in der Mitte gekürzt]…\n" + s.slice(-tail);
}
/** Datei mit Zeilennummern lesen. from/to (1-basiert) oder lines (Anzahl) grenzen ein. */
function readNumbered(file, rel, from, to, lines) {
  const c = readText(file);
  if (c == null) return "FEHLER: Datei nicht gefunden: " + rel + " – prüfe den Pfad mit glob oder ls.";
  if (c.includes("\u0000")) return "FEHLER: " + rel + " ist eine Binärdatei (" + c.length + " Bytes) und kann nicht als Text gelesen werden.";
  const all = c.replace(/\r\n/g, "\n").split("\n");
  if (all.length > 1 && all[all.length - 1] === "") all.pop();
  let a = Math.max(1, parseInt(from, 10) || 1), b = parseInt(to, 10) || (parseInt(lines, 10) ? a + parseInt(lines, 10) - 1 : all.length);
  b = Math.min(all.length, Math.max(a, b));
  if (a > all.length) return "FEHLER: " + rel + " hat nur " + all.length + " Zeilen.";
  const w = String(b).length, out = [];
  let size = 0, last = a - 1;
  for (let i = a; i <= b; i++) {
    const line = String(i).padStart(w) + "| " + all[i - 1];
    if (size + line.length > READ_MAX && out.length) break;
    out.push(line); size += line.length + 1; last = i;
  }
  const head = "### " + rel + " (Zeilen " + a + "–" + last + " von " + all.length + ")\n";
  return head + out.join("\n") + (last < all.length ? "\n…[weiter mit {\"name\":\"read\",\"path\":\"" + rel + "\",\"from\":" + (last + 1) + "}]" : "");
}
const indentOf = (l) => (/^[ \t]*/.exec(l) || [""])[0];
/** Text kommt mehrfach vor: jede Stelle mit Zeilennummern zeigen und den Ausweg nennen. */
function manyHits(lines, hits, len) {
  const show = hits.slice(0, 4).map((h) => { const a = Math.max(0, h - 2), b = Math.min(lines.length, h + Math.min(len, 4) + 1); return lines.slice(a, b).map((l, i) => String(a + i + 1).padStart(4) + "| " + l.slice(0, 160)).join("\n"); }).join("\n   …\n");
  return "Text kommt " + hits.length + "-mal vor (ab Zeile " + hits.slice(0, 12).map((h) => h + 1).join(", ") + "):\n" + show + '\nAm sichersten ersetzt du die richtige Stelle nach Zeilennummern: <tool name="edit" path="…" from="' + (hits[0] + 1) + '" to="' + (hits[0] + len) + '">, darunter nur der neue Text, dann </tool>. Sollen alle geändert werden: all="true".';
}
/** Eine Ersetzung im Speicher: exakt → ohne Zeilennummern → einrückungs-tolerant. */
function applyEdit(cur, oldText, newText, all) {
  if (!oldText) return { error: '"old" fehlt – gib den exakten Text an, der ersetzt werden soll.' };
  let o = String(oldText), n = String(newText ?? "");
  const crlf = cur.includes("\r\n");
  if (crlf) { o = o.replace(/\r?\n/g, "\r\n"); n = n.replace(/\r?\n/g, "\r\n"); }
  const numRe = /^\s*\d+\| ?/;
  // Versehentlich mitkopierte Zeilennummern aus read entfernen.
  if (!cur.includes(o) && o.split(/\r?\n/).every((l) => numRe.test(l) || !l.trim())) {
    o = o.split(/\r?\n/).map((l) => l.replace(numRe, "")).join(crlf ? "\r\n" : "\n");
    if (n.split(/\r?\n/).every((l) => numRe.test(l) || !l.trim())) n = n.split(/\r?\n/).map((l) => l.replace(numRe, "")).join(crlf ? "\r\n" : "\n");
  }
  const count = cur.split(o).length - 1;
  if (count > 1 && !all) { const at = []; for (let i = cur.indexOf(o); i >= 0; i = cur.indexOf(o, i + o.length)) at.push(cur.slice(0, i).split("\n").length - 1); return { error: manyHits(cur.split(/\r?\n/), at, o.split("\n").length) }; }
  if (count >= 1) {
    const at = cur.indexOf(o);
    // "old" begann mitten in der Einrückung der Zeile → Folgezeilen von "new" genauso tief einrücken.
    if (!all && /\n/.test(n)) {
      const ls = cur.lastIndexOf("\n", at - 1) + 1, pre = cur.slice(ls, at);
      if (pre && /^[ \t]+$/.test(pre)) n = n.split("\n").map((l, i) => (i && l.trim() ? pre + l : l)).join("\n");
    }
    return { next: all ? cur.split(o).join(n) : cur.slice(0, at) + n + cur.slice(at + o.length), count: all ? count : 1 };
  }
  // Einrückungs-tolerant: gleiche Zeilen, nur Leerraum am Rand anders.
  const nl = crlf ? "\r\n" : "\n";
  const F = cur.split(nl), O = o.split(nl).map((l) => l.trim());
  while (O.length && !O[0]) O.shift();
  while (O.length && !O[O.length - 1]) O.pop();
  if (O.length) {
    const hits = [];
    for (let i = 0; i + O.length <= F.length; i++) { let ok = true; for (let k = 0; k < O.length; k++) if (F[i + k].trim() !== O[k]) { ok = false; break; } if (ok) hits.push(i); }
    if (hits.length === 1 || (hits.length > 1 && all)) {
      const oLines = o.split(nl).filter((l, i, arr) => l.trim() || (i > 0 && i < arr.length - 1));
      const oInd = indentOf(oLines.find((l) => l.trim()) || "");
      let lines = F.slice(), shift = 0;
      for (const h0 of hits) {
        const h = h0 + shift, fInd = indentOf(lines[h]);
        let N = n.split(nl);
        while (N.length && !N[0].trim()) N.shift();
        while (N.length && !N[N.length - 1].trim()) N.pop();
        // Gleiche Zeilenzahl und gleiche Einrückung wie in "old" → Einrückung der echten Datei Zeile für Zeile übernehmen.
        if (N.length === oLines.length && N.every((l, k) => !l.trim() || indentOf(l) === indentOf(oLines[k]))) N = N.map((l, k) => (l.trim() ? indentOf(lines[h + k]) + l.trimStart() : l));
        else if (fInd !== oInd) N = N.map((l) => (!l.trim() ? l : l.startsWith(oInd) ? fInd + l.slice(oInd.length) : fInd + l.trimStart()));
        lines.splice(h, O.length, ...N); shift += N.length - O.length;
      }
      return { next: lines.join(nl), count: hits.length, fuzzy: true };
    }
    if (hits.length > 1) return { error: manyHits(F, hits, O.length) };
    // Hilfe: ähnlichste Stelle zeigen.
    const key = O.reduce((a, l) => (l.length > a.length ? l : a), "");
    let best = -1;
    for (let i = 0; i < F.length; i++) if (F[i].trim() === key) { best = i; break; }
    if (best < 0 && key.length >= 10) { const part = key.slice(0, Math.max(8, Math.min(40, Math.floor(key.length * 0.6)))); for (let i = 0; i < F.length; i++) if (F[i].includes(part)) { best = i; break; } }
    if (best >= 0) {
      const a = Math.max(0, best - 4), b = Math.min(F.length, best + Math.max(5, O.length + 2));
      return { error: "Text nicht exakt gefunden. Ähnlichste Stelle (so steht es WIRKLICH in der Datei – nimm \"old\" genau von hier, ohne die Zeilennummern):\n" + F.slice(a, b).map((l, i) => String(a + i + 1).padStart(4) + "| " + l).join("\n") };
    }
  }
  return { error: "Text nicht gefunden – die Datei sieht anders aus, als du denkst. Lies sie neu mit read (ggf. mit from/to) und nimm den exakten Text." };
}
/** Schneller Syntax-Check direkt nach dem Schreiben. Gibt "" oder eine Warnung zurück. */
function syntaxCheck(file) {
  try {
    const ext = path.extname(file).toLowerCase(), base = path.basename(file).toLowerCase();
    const text = readText(file); if (text == null || text.length > 800000) return "";
    const warn = (m) => "\n⚠ SYNTAXFEHLER in dieser Datei – sofort beheben:\n" + String(m).trim().split("\n").slice(0, 8).join("\n").slice(0, 900);
    const nodeCheck = (f) => {
      try { execFileSync(process.execPath, ["--check", f], { env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: "1" }), timeout: 8000, stdio: ["ignore", "pipe", "pipe"], windowsHide: true }); return ""; }
      catch (e) {
        const msg = String((e.stderr && e.stderr.toString()) || e.message || "");
        if (e.code === "ENOENT" || e.killed || !/SyntaxError/.test(msg)) return "";
        // Kein echter Fehler: ES-Module in .js ohne "type":"module" oder JSX – das prüft verify/der Build.
        if (/Cannot use import statement|Unexpected token 'export'|import\.meta|Unexpected token '<'|await is only valid/.test(msg)) return "";
        return warn(msg.replace(/^.*node:internal.*$/gm, "").replace(/\n\s*at .*$/gm, "").replace(/Node\.js v.*$/m, ""));
      }
    };
    if (ext === ".json" && !/^(tsconfig|jsconfig).*\.json$|\.jsonc$/.test(base) && !/[\\/]\.vscode[\\/]/.test(file)) {
      try { JSON.parse(text.replace(/^﻿/, "")); } catch (e) { return warn("Ungültiges JSON: " + e.message); }
      return "";
    }
    if (ext === ".js" || ext === ".cjs" || ext === ".mjs") return nodeCheck(file);
    if (ext === ".py") {
      for (const py of process.platform === "win32" ? ["python", "py"] : ["python3", "python"]) {
        try { execFileSync(py, ["-c", "import ast,sys;ast.parse(open(sys.argv[1],encoding='utf-8').read(),sys.argv[1])", file], { timeout: 8000, stdio: ["ignore", "pipe", "pipe"], windowsHide: true }); return ""; }
        catch (e) { if (e.code === "ENOENT") continue; const msg = String((e.stderr && e.stderr.toString()) || ""); return /SyntaxError|IndentationError|TabError/.test(msg) ? warn(msg.split("\n").slice(-6).join("\n")) : ""; }
      }
      return "";
    }
    if (ext === ".css") {
      const s = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, "");
      const open = (s.match(/\{/g) || []).length, close = (s.match(/\}/g) || []).length;
      return open !== close ? warn("Geschweifte Klammern stimmen nicht: " + open + "× { aber " + close + "× }") : "";
    }
    if (ext === ".html" || ext === ".htm") {
      const out = [], dir = path.dirname(file);
      const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi; let m, k = 0;
      while ((m = re.exec(text))) {
        k++;
        const attrs = m[1], code = m[2];
        if (/\bsrc\s*=/.test(attrs) || !code.trim()) continue;
        const type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs) || [])[1] || "";
        if (type && !/^(text\/javascript|application\/javascript|module)$/i.test(type)) continue;
        if (/^module$/i.test(type)) {
          const tmp = path.join((typeof os !== "undefined" ? os : require("os")).tmpdir(), "mythos-check-" + process.pid + "-" + k + ".mjs");
          try { fs.writeFileSync(tmp, code); const r = nodeCheck(tmp); if (r) out.push("<script type=module> Nr. " + k + ":" + r.replace(/^\n⚠[^\n]*\n/, " ").split(tmp).join("script")); } finally { try { fs.unlinkSync(tmp); } catch { /* egal */ } }
        } else { try { new Function(code); } catch (e) { if (e instanceof SyntaxError) out.push("<script> Nr. " + k + ": " + e.message); } }
      }
      const missing = [];
      const refs = /<(?:script|img|link|source|audio|video)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"'#?]+)[^"']*["']/gi;
      while ((m = refs.exec(text))) {
        const u = m[1].trim();
        if (!u || /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|\{|<|\$)/i.test(u)) continue;
        if (!fs.existsSync(path.resolve(dir, decodeURIComponent(u))) && !missing.includes(u)) missing.push(u);
      }
      const unclosed = (text.match(/<script\b/gi) || []).length !== (text.match(/<\/script>/gi) || []).length ? ["Ein <script> wird nicht geschlossen."] : [];
      const msgs = out.concat(unclosed);
      return (msgs.length ? warn(msgs.join("\n")) : "") + (missing.length ? "\n⚠ Diese Dateien werden eingebunden, existieren aber (noch) nicht: " + missing.slice(0, 8).join(", ") + " – anlegen oder Pfad korrigieren." : "");
    }
  } catch { /* Check darf nie stören */ }
  return "";
}
/** Dateien per Muster finden (neueste zuerst). */
function globFiles(root, pattern, max = 300) {
  const gre = globToRe(pattern || "*"), found = [];
  let seen = 0;
  const walk = (dir) => {
    let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (seen > 40000) return;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(full); continue; }
      seen++;
      const rel = path.relative(root, full).split(path.sep).join("/");
      if (gre.test(rel)) { let t = 0; try { t = fs.statSync(full).mtimeMs; } catch { /* egal */ } found.push([t, rel]); }
    }
  };
  walk(root);
  if (!found.length) return "Keine Dateien für " + pattern + ".";
  found.sort((a, b) => b[0] - a[0]);
  return found.slice(0, max).map((f) => f[1]).join("\n") + (found.length > max ? "\n… (" + (found.length - max) + " weitere)" : "");
}
/** Kurzer Projekt-Überblick für den Systemprompt: Stack, Skripte, Ordnerstruktur. 20 s zwischengespeichert. */
const _overview = { root: "", at: 0, text: "" };
function projectOverview(root) {
  if (!root) return "";
  if (_overview.root === root && Date.now() - _overview.at < 20000) return _overview.text;
  let text = "";
  try {
    const has = (f) => fs.existsSync(path.join(root, f));
    const facts = [];
    const pkg = (() => { try { return JSON.parse(readText(path.join(root, "package.json")) || "null"); } catch { return null; } })();
    if (pkg) {
      const deps = Object.assign({}, pkg.dependencies, pkg.devDependencies);
      const stack = ["react", "vue", "svelte", "next", "vite", "express", "electron", "typescript", "tailwindcss", "three", "discord.js", "jest", "vitest", "eslint"].filter((d) => deps[d]);
      facts.push("Node-Projekt" + (pkg.name ? " „" + pkg.name + "“" : "") + (pkg.type === "module" ? " (ES-Module)" : " (CommonJS)") + (stack.length ? " · nutzt: " + stack.join(", ") : ""));
      const scripts = Object.keys(pkg.scripts || {});
      if (scripts.length) facts.push("npm-Skripte: " + scripts.slice(0, 14).map((s) => s + " → " + String(pkg.scripts[s]).slice(0, 60)).join(" | "));
      facts.push("Paketmanager: " + (has("pnpm-lock.yaml") ? "pnpm" : has("yarn.lock") ? "yarn" : has("bun.lockb") || has("bun.lock") ? "bun" : "npm") + (has("node_modules") ? "" : " · node_modules fehlt (erst installieren)"));
    }
    if (has("requirements.txt") || has("pyproject.toml")) facts.push("Python-Projekt (" + (has("pyproject.toml") ? "pyproject.toml" : "requirements.txt") + ")");
    if (has("pom.xml")) facts.push("Java/Maven (pom.xml)"); if (has("build.gradle") || has("build.gradle.kts")) facts.push("Java/Gradle");
    if (has("plugin.yml") || has("src/main/resources/plugin.yml") || has("src/main/resources/paper-plugin.yml")) facts.push("Minecraft-Plugin (plugin.yml)");
    if (has("Cargo.toml")) facts.push("Rust (Cargo.toml)"); if (has("go.mod")) facts.push("Go (go.mod)");
    if (has(".git")) facts.push("Git-Repository");
    const lines = []; let n = 0;
    const walk = (dir, depth, prefix) => {
      let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      entries = entries.filter((e) => !(e.isDirectory() && SKIP_DIRS.has(e.name)) && e.name !== ".DS_Store").sort((a, b) => (b.isDirectory() - a.isDirectory()) || a.name.localeCompare(b.name));
      const cap = depth === 0 ? 40 : 14;
      for (const e of entries.slice(0, cap)) {
        if (n++ > 140) return;
        lines.push(prefix + e.name + (e.isDirectory() ? "/" : ""));
        if (e.isDirectory() && depth < 2 && !e.name.startsWith(".")) walk(path.join(dir, e.name), depth + 1, prefix + "  ");
      }
      if (entries.length > cap) lines.push(prefix + "… (" + (entries.length - cap) + " weitere)");
    };
    walk(root, 0, "");
    if (lines.length > 250 || !lines.length) text = facts.length ? "\n\nPROJEKT-ÜBERBLICK (automatisch):\n" + facts.join("\n") : "";
    else text = "\n\nPROJEKT-ÜBERBLICK (automatisch, spart dir das erste ls):\n" + (facts.length ? facts.join("\n") + "\n" : "") + "Struktur:\n" + lines.join("\n").slice(0, 3500);
  } catch { text = ""; }
  _overview.root = root; _overview.at = Date.now(); _overview.text = text;
  return text;
}

/** Gezieltes Ändern: eine Ersetzung (old/new) oder mehrere auf einmal (edits). Alles oder nichts. */
/** Meldet, wenn eine Änderung eine vorher heile Datei zerstören würde. "" = in Ordnung. */
function breaksFile(file, before, after) {
  const bad = syntaxCheck(file); if (!bad) return "";
  fs.writeFileSync(file, before);
  if (syntaxCheck(file)) { fs.writeFileSync(file, after); return ""; } // war schon kaputt: Reparatur in Schritten erlauben
  const n = +((/:(\d+)\r?\n/.exec(bad) || /line (\d+)/i.exec(bad) || [])[1] || 0), L = after.split(/\r?\n/), a = Math.max(0, n - 5);
  return "Änderung NICHT übernommen, die Datei wäre danach kaputt (sie steht jetzt wieder wie vorher)." + bad.replace("⚠ SYNTAXFEHLER in dieser Datei – sofort beheben:", "Grund:") +
    (n ? "\nSo hätte die Stelle ausgesehen:\n" + L.slice(a, n + 4).map((l, i) => String(a + i + 1).padStart(4) + "| " + l.slice(0, 160)).join("\n") : "") + "\nSchick die Änderung vollständig, mehrere zusammengehörige Stellen als mehrere Blöcke in EINEM edit.";
}
const MARK_LINE = /^[ \t]*(?:<{7} ?(?:ALT|SUCHEN)|={7}|>{7} ?(?:NEU|ERSETZEN))[ \t]*\r?$/gm;
function editFile(file, oldText, newText, all, edits, lines) {
  const cur = readText(file);
  if (cur == null) return { error: "Datei nicht gefunden: " + file + " – neue Dateien legst du mit write an." };
  const text = /\.(?:md|mdx|markdown|rst|txt|adoc)$/i.test(file), save = (next, extra) => {
    // Trennzeilen eines edit-Blocks gehören nie in Code.
    if (!text && (next.match(MARK_LINE) || []).length > (cur.match(MARK_LINE) || []).length) return { error: file + ": In der Änderung stehen Trennzeilen (<<<<<<< ALT, =======, >>>>>>> NEU) mitten im Text. Nichts wurde geschrieben. Pro Stelle genau ein Block: ALT, EINE Trennzeile, NEU." };
    fs.writeFileSync(file, next); const broken = breaksFile(file, cur, next); if (broken) return { error: file + ": " + broken };
    return Object.assign({ diff: lineDiff(cur, next) }, extra);
  };
  if (lines && lines.from > 0) {
    const nl = cur.includes("\r\n") ? "\r\n" : "\n", L = cur.split(nl), a = lines.from, b = Math.max(a, lines.to || a);
    if (b > L.length) return { error: file + " hat nur " + L.length + " Zeilen. Lies die Stelle mit read und nimm die echten Zeilennummern." };
    let N = String(newText ?? "").split(/\r?\n/); if (N.every((l) => /^\s*\d+\| ?/.test(l) || !l.trim())) N = N.map((l) => l.replace(/^\s*\d+\| ?/, ""));
    if (N.length === 1 && !N[0]) N = [];
    const next = L.slice(0, a - 1).concat(N, L.slice(b)).join(nl); if (next === cur) return { error: "Die Änderung ändert nichts, dort steht schon genau dieser Text." };
    return save(next, { count: 1, near: L.slice(0, a - 1).concat(N, L.slice(b)).slice(Math.max(0, a - 3), a + N.length + 1).slice(0, 14).map((l, i) => String(Math.max(0, a - 3) + i + 1).padStart(4) + "| " + l.slice(0, 160)).join("\n") });
  }
  const list = Array.isArray(edits) && edits.length ? edits : [{ old: oldText, new: newText, all: all }];
  let next = cur, count = 0, fuzzy = false;
  for (let i = 0; i < list.length; i++) {
    const e = Object.assign({}, list[i]);
    // Überzählige Trennzeile: alt ist der längste Teil, der genau einmal in der Datei steht.
    if (e.alts) { const nl = next.includes("\r\n") ? (x) => x.replace(/\r?\n/g, "\r\n") : (x) => x, one = [e.old].concat(e.alts).filter((x) => x.trim() && next.split(nl(x)).length === 2).sort((a, b) => b.length - a.length)[0]; if (one) e.old = one; }
    const r = applyEdit(next, e.old, e.new, e.all);
    if (r.error) return { error: (list.length > 1 ? "Änderung " + (i + 1) + " von " + list.length + " in " + file + " (nichts wurde geschrieben): " : file + ": ") + r.error };
    next = r.next; count += r.count; fuzzy = fuzzy || !!r.fuzzy;
  }
  if (next === cur) return { error: "Die Änderung ändert nichts – \"old\" und \"new\" sind gleich." };
  return save(next, { count: count, fuzzy: fuzzy });
}

function globToRe(glob) {
  const g = String(glob).replace(/\\/g, "/").replace(/[.+^${}()|[\]]/g, "\\$&")
    .replace(/\*\*\/?/g, "\u0001").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]").replace(/\u0001/g, ".*");
  return new RegExp("(^|/)" + g + "$", "i");
}

/** Projekt durchsuchen (Regex, Groß-/Kleinschreibung egal, ohne node_modules & Co.). */
function searchFiles(root, pattern, glob, max = 200, context = 0) {
  context = Math.max(0, Math.min(6, parseInt(context, 10) || 0)); if (context) max = 60;
  let re;
  try { re = new RegExp(pattern, "i"); } catch { re = new RegExp(String(pattern).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); }
  const gre = glob ? globToRe(glob) : null;
  const hits = [];
  let files = 0;
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (hits.length >= max || files > 20000) return;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(full); continue; }
      const rel = path.relative(root, full).split(path.sep).join("/");
      if (gre && !gre.test(rel)) continue;
      let st; try { st = fs.statSync(full); } catch { continue; }
      if (st.size > 1e6) continue;
      files++;
      const text = readText(full);
      if (text == null || text.includes("\u0000")) continue;
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length && hits.length < max; i++) {
        if (!re.test(lines[i])) continue;
        if (!context) { hits.push(rel + ":" + (i + 1) + ": " + lines[i].trim().slice(0, 200)); continue; }
        const a = Math.max(0, i - context), b = Math.min(lines.length, i + context + 1);
        hits.push("── " + rel + ":" + (i + 1) + "\n" + lines.slice(a, b).map((l, k) => String(a + k + 1).padStart(5) + (a + k === i ? "> " : "| ") + l.slice(0, 220)).join("\n"));
        i = b - 1;
      }
    }
  };
  walk(root);
  if (!hits.length) return "Keine Treffer für /" + pattern + "/" + (glob ? " in " + glob : "") + ".";
  return hits.join(context ? "\n\n" : "\n") + (hits.length >= max ? "\n… (mehr als " + max + " Treffer – Suche eingrenzen)" : "");
}

// ---------- Sicherheitsnetz für Befehle ----------
// Diese Befehle fragen IMMER nach (auch mit Vollzugriff) und werden im /goal-Modus blockiert,
// weil dann niemand da ist, der sie bestätigen könnte.
const DANGER = [
  [/\brm\s+-[a-z]*(?:rf|fr)[a-z]*\s+(?:--no-preserve-root\s+)?(?:\/|~|\*|\$HOME|%USERPROFILE%)(?:\s|$)/i, "löscht rekursiv ein System- oder Home-Verzeichnis"],
  [/\bformat(?:\.com)?\s+[a-z]:/i, "formatiert ein Laufwerk"],
  [/\b(?:rd|rmdir)\s+\/s\b[^&|;]*\b[a-z]:\\?\s*(?:$|[&|;])/i, "löscht ein ganzes Laufwerk"],
  [/\b(?:del|erase)\b[^&|;]*\/s\b[^&|;]*\b[a-z]:\\\*?\s*(?:$|[&|;])/i, "löscht ein ganzes Laufwerk"],
  [/Remove-Item\b[^|;]*-Recurse[^|;]*\s["']?[a-z]:\\?["']?(?:\s|$|;)/i, "löscht rekursiv ein ganzes Laufwerk"],
  [/\bgit\s+push\b[^;&|]*\s(?:--force(?:-with-lease)?|-f)\b/i, "überschreibt die Git-Historie auf dem Server (Force-Push)"],
  [/\bgit\s+reset\s+--hard\b|\bgit\s+clean\s+-[a-z]*f/i, "verwirft lokale Änderungen unwiderruflich"],
  [/\b(?:shutdown|restart-computer|stop-computer)\b/i, "fährt den PC herunter oder startet ihn neu"],
  [/\breg(?:\.exe)?\s+delete\b|Remove-Item(?:Property)?\b[^|;]*\bHK(?:LM|CU):/i, "löscht Einträge in der Windows-Registry"],
  [/\b(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b[^|]*\|\s*(?:sh|bash|zsh|iex|invoke-expression|powershell|pwsh)\b/i, "lädt ein Skript aus dem Internet und führt es sofort aus"],
  [/\bmkfs(?:\.\w+)?\b|\bdd\s+[^|;]*\bof=\/dev\//i, "überschreibt ein Laufwerk"],
  [/:\(\)\s*\{\s*:\|:&\s*\};:/, "startet eine Fork-Bombe"],
  [/\b(?:npm|pnpm|yarn)\s+publish\b|\bgh\s+release\s+create\b|\bgh\s+repo\s+delete\b/i, "veröffentlicht oder löscht etwas öffentlich"],
  [/\b(?:Set-MpPreference|netsh\s+advfirewall\s+set)\b/i, "ändert Windows-Sicherheitseinstellungen (Virenschutz/Firewall)"],
];
/** Grund, warum ein Befehl gefährlich ist, oder null. */
function dangerCheck(cmd) {
  const c = String(cmd || "");
  for (const [re, why] of DANGER) if (re.test(c)) return why;
  return null;
}

/** Liegt `p` (relativ zu root) innerhalb des Projektordners? */
function insideRoot(root, p) {
  const r = path.relative(path.resolve(root), path.resolve(root, p || "."));
  return !(r.startsWith("..") || path.isAbsolute(r));
}

/** read/write/edit/search/ls ausführen. `run` macht jede Oberfläche selbst (Live-Ausgabe). */
/** Engines: Bindet eine HTML-Datei mythos-spiel.js, mythos-film.js oder mythos-web.js ein, liegt sie von selbst daneben. Die Pfade setzen App und CLI. */
const gameEngine = { file: "", film: "", music: "", site: "" };
const ENGINE_FILES = ["mythos-spiel.js", "mythos-film.js", "mythos-web.js"];
/** Bilder fürs Spiel: angehängte (mythos-bild-n) und Dateien aus dem Projekt stehen als erste Zeile in der Engine, dann klappen Freistellen und 3D auch ohne Server. */
function gamePictures(to, dir, content, pics) {
  const had = /^window\.__mythosPics=(\{.*\});\n/.exec(readText(to) || ""), all = {}; let old = {}; try { old = had ? JSON.parse(had[1]) : {}; } catch { /* neu anlegen */ }
  for (const m of content.matchAll(/["']([^"'\n]{1,200})["']/g)) {
    const n = m[1], at = /^mythos-bild-(\d+)$/.exec(n), ext = /^(?!\w+:)[^?#]+\.(png|jpe?g|webp|glb)$/i.exec(n);
    if (at) { const p = (pics || [])[at[1] - 1] || (pics || [])[(pics || []).length - 1] || old[n]; if (p) all[n] = p; }
    else if (ext) try { const f = path.resolve(dir, n); if (insideRoot(dir, n) && fs.statSync(f).size < (/glb/i.test(ext[1]) ? 2e7 : 6e6)) all[n] = "data:" + ({ glb: "model/gltf-binary", jpg: "image/jpeg" }[ext[1].toLowerCase()] || "image/" + ext[1].toLowerCase()) + ";base64," + fs.readFileSync(f).toString("base64"); } catch { /* gibt es nicht */ }
  }
  return Object.keys(all).length ? "window.__mythosPics=" + JSON.stringify(all) + ";\n" : "";
}
function placeEngine(file, content, pics) {
  if (!gameEngine.file || !/\.html?$/i.test(file)) return "";
  const dir = path.dirname(file), read = (f) => fs.readFileSync(f, "utf8"); let out = "";
  const make = {
    "mythos-spiel.js": (to) => gamePictures(to, dir, content, pics) + read(gameEngine.file),
    "mythos-film.js": () => read(gameEngine.music) + "\n" + read(gameEngine.film),
    "mythos-web.js": () => read(gameEngine.site),
  };
  for (const name of ENGINE_FILES) {
    if (!new RegExp("<script[^>]+" + name.replace(".", "\\."), "i").test(content || "")) continue;
    const to = path.join(dir, name);
    try { const src = make[name](to); if (readText(to) !== src) fs.writeFileSync(to, src); out += "\n" + (name === "mythos-web.js" ? "Der Baukasten " : "Die Engine ") + name + " liegt daneben."; } catch { /* Engine fehlt in dieser Installation */ }
  }
  return out;
}
function fileTool(t, root) {
  const P = (p) => path.resolve(root, p || ".");
  // Schreiben nur innerhalb des Projekts – und nie in Gits interne Dateien.
  if (t.name === "write" || t.name === "edit") {
    if (!insideRoot(root, t.path)) return { result: "FEHLER: Schreiben außerhalb des Projektordners ist gesperrt (" + t.path + "). Arbeite nur mit Dateien im Projekt." };
    if (/^\.git(?:[\\/]|$)/.test(path.relative(path.resolve(root), P(t.path)))) return { result: "FEHLER: Gits interne Dateien (.git/) werden nicht direkt bearbeitet – nutze git-Befehle." };
  }
  try {
    if (t.name === "read") {
      const list = (Array.isArray(t.paths) && t.paths.length ? t.paths : [t.path]).filter(Boolean).slice(0, 8);
      if (!list.length) return { result: 'FEHLER: "path" fehlt.' };
      if (list.length === 1) return { result: readNumbered(P(list[0]), list[0], t.from, t.to, t.lines) };
      let out = "", left = READ_MAX * 2;
      for (const p of list) { const r = readNumbered(P(p), p).slice(0, Math.max(2000, Math.floor(left / (list.length || 1)))); out += (out ? "\n\n" : "") + r; left -= r.length; }
      return { result: out };
    }
    if (t.name === "write") {
      const file = P(t.path), before = readText(file), content = String(t.content ?? "");
      if (!t.path) return { result: 'FEHLER: "path" fehlt.' };
      if (t.content == null) return { result: "FEHLER: Der Inhalt für " + t.path + " fehlt, es wurde nichts geschrieben. " + RAW_HINT + "." };
      if (gameEngine.file && ENGINE_FILES.includes(path.basename(file))) return { result: "Nicht nötig: " + path.basename(file) + " legt Mythos Code selbst an, sobald eine HTML-Datei sie einbindet. Schreib nur deine Seite." };
      // Schutz vor versehentlichem Kahlschlag: große bestehende Datei durch einen Bruchteil ersetzt.
      if (before != null && before.length > 4000 && content.length < before.length * 0.35 && !t.force && /\.\.\.|…|rest (?:bleibt|unverändert)|unchanged|existing code/i.test(content))
        return { result: "FEHLER: Das sieht nach einer gekürzten Datei mit Platzhaltern aus (" + content.length + " statt " + before.length + " Zeichen). Schreibe die Datei VOLLSTÄNDIG oder ändere gezielt mit edit." };
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content);
      const d = lineDiff(before ?? "", content);
      return { result: "OK " + (before == null ? "angelegt" : "überschrieben") + ": " + t.path + " (+" + d.added + " −" + d.removed + ", " + content.split("\n").length + " Zeilen)" + syntaxCheck(file) + placeEngine(file, content, t.pics), diff: d };
    }
    if (t.name === "edit") {
      const r = editFile(P(t.path), t.old, t.new, t.all, t.edits, { from: +t.from || 0, to: +t.to || 0 });
      if (r.error) return { result: "FEHLER: " + r.error };
      return { result: "OK geändert: " + t.path + " (" + r.count + "×, +" + r.diff.added + " −" + r.diff.removed + (r.fuzzy ? ", Einrückung automatisch angepasst" : "") + ")" + (r.near ? "\nSo steht es jetzt da:\n" + r.near : "") + syntaxCheck(P(t.path)) + placeEngine(P(t.path), readText(P(t.path)), t.pics), diff: r.diff };
    }
    if (t.name === "glob") return { result: globFiles(P(t.path), String(t.pattern || t.glob || "*")) };
    if (t.name === "search") return { result: searchFiles(P(t.path), String(t.pattern || ""), t.glob, 200, t.context) };
    if (t.name === "ls") return { result: fs.readdirSync(P(t.path), { withFileTypes: true }).map((e) => (e.isDirectory() ? "[D] " : "    ") + e.name).join("\n") || "(leer)" };
    return { result: "Unbekanntes Werkzeug: " + t.name };
  } catch (e) { return { result: "FEHLER: " + e.message }; }
}

// ---------- Web: Seite lesen & Suche ----------
const WEB_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36 MythosCode";
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß" };
const decodeEntities = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e] ?? m);
function htmlToText(html) {
  return decodeEntities(html
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|header|footer|pre|blockquote)>|<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " "))
    .replace(/[ \t\f\v]+/g, " ").replace(/\n\s*\n\s*/g, "\n\n").trim();
}
async function webGet(url) {
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { headers: { "user-agent": WEB_UA, "accept-language": "de,en;q=0.8" }, redirect: "follow", signal: ctl.signal });
    const type = r.headers.get("content-type") || "";
    const buf = Buffer.from(await r.arrayBuffer()).subarray(0, 3e6);
    return { ok: r.ok, status: r.status, type, text: buf.toString("utf8"), url: r.url };
  } finally { clearTimeout(to); }
}
async function webTool(t) {
  try {
    if (t.name === "fetch") {
      const url = String(t.url || "");
      if (!/^https?:\/\//i.test(url)) return { result: "FEHLER: Bitte eine vollständige http(s)-URL angeben." };
      const r = await webGet(url);
      if (!r.ok) return { result: "FEHLER: HTTP " + r.status + " für " + url };
      const text = /html/i.test(r.type) ? htmlToText(r.text) : r.text;
      return { result: "Inhalt von " + r.url + ":\n\n" + text.slice(0, 20000) + (text.length > 20000 ? "\n…[gekürzt]" : "") };
    }
    if (t.name === "websearch") {
      const q = String(t.query || "").trim();
      if (!q) return { result: "FEHLER: query fehlt." };
      const r = await webGet("https://html.duckduckgo.com/html/?q=" + encodeURIComponent(q));
      const hits = [];
      // Jeder Treffer ist ein eigener Block mit Titel-Link und (meist) Kurzbeschreibung.
      for (const block of r.text.split(/<div[^>]+class="[^"]*\bresult\b/).slice(1)) {
        if (hits.length >= 8) break;
        const a = block.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
        if (!a) continue;
        let href = decodeEntities(a[1]);
        const u = href.match(/[?&]uddg=([^&]+)/); if (u) href = decodeURIComponent(u[1]);
        if (/duckduckgo\.com\/y\.js|result--ad/.test(href + block.slice(0, 200))) continue; // Werbung
        const sn = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/);
        hits.push((hits.length + 1) + ". " + htmlToText(a[2]) + "\n   " + href + (sn ? "\n   " + htmlToText(sn[1]).slice(0, 300) : ""));
      }
      return { result: hits.length ? "Suchergebnisse für „" + q + "“:\n\n" + hits.join("\n\n") + "\n\nMit fetch kannst du eine Seite genauer lesen." : "Keine Suchergebnisse für „" + q + "“." };
    }
    return { result: "Unbekanntes Werkzeug: " + t.name };
  } catch (e) { return { result: "FEHLER: " + (e.name === "AbortError" ? "Zeitüberschreitung" : e.message) }; }
}
const isWebTool = (t) => t.name === "fetch" || t.name === "websearch";

// ---------- Aufgabenliste (todo) ----------
/** Werkzeug-Eingabe prüfen → saubere Liste [{ text, done }]. */
function normalizeTodos(t) {
  const items = Array.isArray(t && t.items) ? t.items : [];
  return items.slice(0, 40).map((x) => (typeof x === "string" ? { text: x, done: false } : { text: String((x && x.text) || "").slice(0, 200), done: !!(x && x.done) })).filter((x) => x.text);
}
const todoSummary = (items) => "Aufgabenliste aktualisiert (" + items.filter((x) => x.done).length + "/" + items.length + " erledigt).";

// ---------- Eigene Befehle: .mythos/commands/<name>.md ----------
// Erste Zeile = Beschreibung (optional mit "# "), Rest = Anweisung an Mythos. $ARGUMENTS wird ersetzt.
function loadCommands(dirs) {
  const out = new Map();
  for (const dir of dirs) {
    let names = [];
    try { names = fs.readdirSync(dir).filter((f) => /\.md$/i.test(f)); } catch { continue; }
    for (const f of names) {
      const text = readText(path.join(dir, f));
      if (!text || !text.trim()) continue;
      const name = f.replace(/\.md$/i, "").toLowerCase().replace(/[^a-z0-9äöüß_-]/g, "-");
      const lines = text.replace(/\r\n/g, "\n").split("\n");
      const desc = lines[0].replace(/^#+\s*/, "").trim().slice(0, 100);
      out.set(name, { name: "/" + name, desc: desc || "Eigener Befehl", body: text.trim(), file: path.join(dir, f) });
    }
  }
  return [...out.values()];
}
const fillCommand = (cmd, args) => (cmd.body.includes("$ARGUMENTS") ? cmd.body.split("$ARGUMENTS").join(args || "") : cmd.body + (args ? "\n\n" + args : ""));
const COMMAND_TEMPLATE = "# Tests schreiben für eine Datei\nSchreibe gründliche Tests für $ARGUMENTS.\nNutze das Test-Framework, das im Projekt schon verwendet wird, und führe die Tests am Ende aus.\n";

// ---------- Code-Review ----------
const REVIEW_PROMPT = "Führe ein gründliches Code-Review der folgenden Änderungen durch. ÄNDERE KEINE DATEIEN – nur lesen und bewerten.\n" +
  "Gliedere die Antwort so:\n**🐞 Fehler** (echte Bugs, mit Datei:Zeile)\n**⚠️ Risiken** (Sicherheit, Randfälle, Performance)\n**💡 Verbesserungen** (Lesbarkeit, Vereinfachung)\n**✅ Gut gelöst**\n" +
  "Wenn eine Kategorie leer ist, schreib „nichts gefunden“. Sei konkret, keine allgemeinen Floskeln.";

// ---------- Projektstatistik ----------
const LANG = { js: "JavaScript", mjs: "JavaScript", cjs: "JavaScript", jsx: "JavaScript (JSX)", ts: "TypeScript", tsx: "TypeScript (TSX)", py: "Python", java: "Java", kt: "Kotlin", cs: "C#", cpp: "C++", cc: "C++", c: "C", h: "C/C++ Header", go: "Go", rs: "Rust", rb: "Ruby", php: "PHP", swift: "Swift", html: "HTML", css: "CSS", scss: "SCSS", vue: "Vue", svelte: "Svelte", json: "JSON", md: "Markdown", yml: "YAML", yaml: "YAML", sql: "SQL", sh: "Shell", ps1: "PowerShell", bat: "Batch", lua: "Lua", dart: "Dart", xml: "XML", toml: "TOML" };
function projectStats(root) {
  const byLang = new Map(), big = [];
  let files = 0, lines = 0, bytes = 0, skipped = 0;
  const walk = (dir) => {
    let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (files > 30000) return;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(full); continue; }
      const ext = path.extname(e.name).slice(1).toLowerCase(), lang = LANG[ext];
      if (!lang) { skipped++; continue; }
      let st; try { st = fs.statSync(full); } catch { continue; }
      if (st.size > 2e6) { skipped++; continue; }
      const text = readText(full); if (text == null) continue;
      const n = text ? text.split("\n").length : 0;
      files++; lines += n; bytes += st.size;
      const l = byLang.get(lang) || { files: 0, lines: 0 }; l.files++; l.lines += n; byLang.set(lang, l);
      big.push({ file: path.relative(root, full).split(path.sep).join("/"), lines: n });
    }
  };
  walk(root);
  big.sort((a, b) => b.lines - a.lines);
  const langs = [...byLang.entries()].sort((a, b) => b[1].lines - a[1].lines);
  const fmt = (n) => n.toLocaleString("de-DE");
  let md = "### 📊 Projektstatistik: " + path.basename(root) + "\n\n";
  md += "**" + fmt(files) + " Code-Dateien · " + fmt(lines) + " Zeilen · " + (bytes / 1024 / 1024).toFixed(1) + " MB**" + (skipped ? " (" + fmt(skipped) + " andere Dateien übersprungen)" : "") + "\n\n";
  if (langs.length) {
    md += "| Sprache | Dateien | Zeilen | Anteil |\n|---|---:|---:|---:|\n";
    md += langs.slice(0, 12).map(([name, v]) => "| " + name + " | " + fmt(v.files) + " | " + fmt(v.lines) + " | " + Math.round((v.lines / Math.max(1, lines)) * 100) + " % |").join("\n") + "\n\n";
  }
  if (big.length) md += "**Größte Dateien:**\n" + big.slice(0, 5).map((b) => "- `" + b.file + "` – " + fmt(b.lines) + " Zeilen").join("\n") + "\n";
  return md;
}

// ---------- Chat als Markdown ----------
function chatToMarkdown(title, messages) {
  const date = new Date().toLocaleString("de-DE");
  let md = "# " + (title || "Mythos-Chat") + "\n\n_Exportiert aus Mythos Code am " + date + "_\n\n---\n\n";
  for (const m of messages) md += (m.role === "user" ? "## 🧑 Du\n\n" : m.role === "tool" ? "#### ⚙ " : "## ✦ Mythos\n\n") + String(m.text || "").trim() + "\n\n";
  return md;
}

function readMemory(root) { const t = readText(path.join(root, MEMORY_FILE)); return t ? t.slice(0, 8000) : ""; }
function addMemory(root, text) {
  const f = path.join(root, MEMORY_FILE);
  const cur = readText(f) || "# Projekt-Gedächtnis\n\nMythos liest diese Datei bei jeder Aufgabe mit.\n";
  fs.writeFileSync(f, cur.replace(/\s*$/, "\n") + "- " + String(text).trim() + "\n");
  return f;
}

/** Handy-Benachrichtigung: ntfy.sh-Thema, Discord-Webhook oder beliebige URL (JSON-POST). */
async function pushNotify(url, title, message) {
  if (!url) return false;
  try {
    const u = new URL(url);
    let target = url, body;
    if (/(^|\.)discord(app)?\.com$/.test(u.hostname)) body = { content: "**" + title + "**\n" + message };
    else if (/ntfy/.test(u.hostname)) { target = u.origin; body = { topic: u.pathname.replace(/^\/+|\/+$/g, ""), title, message }; }
    else body = { title, message };
    const r = await fetch(target, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return r.ok;
  } catch { return false; }
}

// ---------- Prüfen, Hintergrund-Prozesse, eingebauter Webserver ----------
// Braucht zusätzlich `spawn`, `exec` (child_process) und `http` im umgebenden Code.

const stripAnsi = (s) => String(s || "").replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "").replace(/\x1b\][^\x07]*\x07/g, "");
const tailText = (s, n) => { s = stripAnsi(s).trim(); return s.length > n ? "…" + s.slice(-n) : s; };
function killProc(p) {
  if (!p || p.exitCode != null) return;
  try {
    if (process.platform === "win32") exec("taskkill /pid " + p.pid + " /T /F");
    else { try { process.kill(-p.pid, "SIGTERM"); } catch { p.kill("SIGTERM"); } }
  } catch { /* schon beendet */ }
}



/** Lokale Adresse aus Server-Ausgabe lesen („Local: http://localhost:5173/“, „listening on port 3000“ …). */
function findLocalUrl(out) {
  const s = stripAnsi(out);
  const m = s.match(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\])(?::\d+)?(?:\/[^\s"'<>)\]]*)?/i);
  if (m) return m[0].replace(/0\.0\.0\.0|\[::1?\]/, "localhost").replace(/[.,;:]+$/, "");
  const p = s.match(/(?:listening|running|started|läuft|serving|server|bound)[^\n]{0,40}?\bport\s*:?\s*(\d{2,5})\b/i) || s.match(/\bport\s*:?\s*(\d{4,5})\b[^\n]{0,30}(?:listening|running|ready|läuft)/i);
  return p ? "http://localhost:" + p[1] + "/" : "";
}

const BG = new Map(); let bgSeq = 0;
/** Langlaufenden Befehl im Hintergrund starten. Wartet, bis eine Adresse erscheint, der Prozess endet oder nichts mehr passiert. */
function bgStart(cmd, cwd, opts) {
  opts = opts || {};
  // Derselbe Befehl im selben Ordner läuft schon → erst beenden (sonst „Port belegt“).
  for (const j of BG.values()) if (j.cmd === cmd && j.cwd === cwd && j.code == null) { killProc(j.p); BG.delete(j.id); }
  return new Promise((resolve) => {
    const id = "p" + (++bgSeq);
    let p;
    try {
      p = spawn(cmd, { cwd: cwd || undefined, shell: true, windowsHide: true, detached: process.platform !== "win32",
        env: { ...process.env, BROWSER: "none", FORCE_COLOR: "0", NO_COLOR: "1", ...(opts.env || {}) } });
    } catch (e) { resolve({ result: "FEHLER: " + e.message }); return; }
    const job = { id, cmd, cwd, p, out: "", url: "", code: null, t0: Date.now(), last: Date.now() };
    BG.set(id, job);
    let done = false;
    const max = Math.min(300, Math.max(5, +opts.wait || 90)) * 1000;
    const finish = () => {
      if (done) return; done = true; clearInterval(timer);
      const out = tailText(job.out, 3000);
      if (job.code != null) {
        BG.delete(id);
        const busy = /EADDRINUSE|address already in use|port \d+ is (?:already )?in use/i.test(job.out);
        resolve({ result: (job.code === 0 ? "Befehl ist fertig (Exit 0) – er lief nicht dauerhaft weiter.\n" : "FEHLER: Prozess beendet mit Exit " + job.code + ".\n") +
          (busy ? "Der Port ist belegt – stoppe den alten Prozess (logs/stop) oder nimm einen anderen Port.\n" : "") + (out || "(keine Ausgabe)"), code: job.code });
        return;
      }
      resolve({ id, url: job.url, result: (job.url
        ? "✓ Läuft im Hintergrund (id " + id + "): " + job.url + "\nAls Nächstes: Seite mit check prüfen."
        : "Läuft im Hintergrund (id " + id + "), noch keine Adresse in der Ausgabe erkannt. Mit logs nachsehen.") +
        "\nAusgabe ansehen: {\"name\":\"logs\",\"id\":\"" + id + "\"} · beenden: {\"name\":\"stop\",\"id\":\"" + id + "\"}\n\nAusgabe bisher:\n" + (out || "(keine)") });
    };
    const on = (dec) => (d) => {
      const s = dec(d); job.out += s; job.last = Date.now();
      if (job.out.length > 200000) job.out = job.out.slice(-100000);
      if (!done && opts.onChunk) opts.onChunk(s);
      if (!job.url) { const u = findLocalUrl(job.out); if (u) { job.url = u; setTimeout(finish, 1200); } }
    };
    p.stdout.on("data", on(outputDecoder())); p.stderr.on("data", on(outputDecoder()));
    p.on("error", (e) => { job.out += "\nFEHLER: " + e.message; });
    p.on("close", (code) => { job.code = code == null ? 1 : code; setTimeout(finish, 100); });
    const timer = setInterval(() => {
      const el = Date.now() - job.t0;
      if (el > max || (el > 25000 && Date.now() - job.last > 25000)) finish();
    }, 500);
  });
}
function bgLogs(id) {
  if (!id) {
    const list = [...BG.values()].filter((j) => j.code == null);
    return list.length ? "Laufende Hintergrundprozesse:\n" + list.map((j) => "- " + j.id + ": " + j.cmd + (j.url ? " → " + j.url : "") + " (seit " + Math.round((Date.now() - j.t0) / 1000) + " s)").join("\n") : "Keine Hintergrundprozesse.";
  }
  const j = BG.get(String(id));
  if (!j) return "FEHLER: Kein Hintergrundprozess mit id " + id + ". " + bgLogs("");
  return (j.code == null ? "läuft" : "beendet (Exit " + j.code + ")") + " · " + j.cmd + (j.url ? " · " + j.url : "") + "\n" + (tailText(j.out, 6000) || "(keine Ausgabe)");
}
function bgStop(id) {
  const list = id === "all" || !id ? [...BG.values()] : [BG.get(String(id))].filter(Boolean);
  if (!list.length) return "FEHLER: Kein Hintergrundprozess mit id " + id + ".";
  list.forEach((j) => { killProc(j.p); BG.delete(j.id); });
  return "Beendet: " + list.map((j) => j.id + " (" + j.cmd + ")").join(", ");
}
function stopAllBackground() {
  for (const j of BG.values()) killProc(j.p);
  BG.clear();
  for (const s of SERVERS.values()) try { s.server.close(); } catch { /* egal */ }
  SERVERS.clear();
}
process.on("exit", stopAllBackground);

// ---------- Eingebauter Webserver (für statische Seiten) ----------
const MIME = { html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8",
  json: "application/json; charset=utf-8", map: "application/json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif",
  ico: "image/x-icon", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", mp4: "video/mp4", webm: "video/webm",
  txt: "text/plain; charset=utf-8", xml: "application/xml", pdf: "application/pdf", wasm: "application/wasm", webmanifest: "application/manifest+json" };
const SERVERS = new Map();
/** Braucht diese index.html einen Build-Schritt (TS/JSX/Vite)? */
const needsBundler = (html) => /<script[^>]+src=["'][^"']*\.(?:tsx?|jsx|vue|svelte)["']/i.test(html);
function listenFree(server, port) {
  return new Promise((res, rej) => {
    const tryPort = (p) => {
      server.once("error", (e) => (e.code === "EADDRINUSE" && p < port + 30 ? tryPort(p + 1) : rej(e)));
      server.listen(p, "127.0.0.1", () => res(server.address().port));
    };
    tryPort(port);
  });
}
async function serveDir(root, rel) {
  let target = path.resolve(root, rel || ".");
  if (!fs.existsSync(target)) return { result: "FEHLER: Nicht gefunden: " + (rel || ".") };
  let page = "";
  if (fs.statSync(target).isFile()) { page = path.basename(target); target = path.dirname(target); }
  if (!page && !fs.existsSync(path.join(target, "index.html"))) {
    const sub = ["dist", "build", "public", "out", "www", "site", "docs"].find((d) => fs.existsSync(path.join(target, d, "index.html")));
    const pkg = readText(path.join(target, "package.json")) || "";
    if (!sub) return { result: "FEHLER: In „" + (rel || ".") + "“ gibt es keine index.html – darum zeigt ein Server dort „Cannot GET /“. Lege eine index.html an" + (pkg ? " oder starte das Projekt mit start (z. B. npm run dev)" : "") + "." };
    if (/"(?:vite|react-scripts|next|@vue\/cli-service|parcel)"/.test(pkg) && sub === "public") return { result: "FEHLER: Das ist ein Projekt mit Build-Schritt. Starte es mit start \"npm run dev\" oder baue es (npm run build) und nutze dann serve \"dist\"." };
    target = path.join(target, sub);
  }
  const indexHtml = readText(path.join(target, page || "index.html")) || "";
  if (needsBundler(indexHtml)) return { result: "FEHLER: " + (page || "index.html") + " lädt TypeScript/JSX direkt (z. B. /src/main.tsx). Das kann ein Browser nicht ausführen → weiße Seite. Nutze start \"npm run dev\" (Vite) oder npm run build und dann serve \"dist\"." };
  const dir = target;
  let srv = SERVERS.get(dir);
  if (!srv) {
    const server = http.createServer((req, res) => {
      let p; try { p = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { p = "/"; }
      let f = path.join(dir, p);
      if (path.relative(dir, f).startsWith("..")) { res.writeHead(403); res.end("Verboten"); return; }
      try { if (fs.statSync(f).isDirectory()) f = path.join(f, "index.html"); } catch { /* gibt es nicht */ }
      // Einzelseiten-Apps: unbekannte Pfade ohne Dateiendung → index.html.
      if (!fs.existsSync(f) && !path.extname(p) && fs.existsSync(path.join(dir, "index.html"))) f = path.join(dir, "index.html");
      fs.readFile(f, (err, data) => {
        if (err) { res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); res.end("404 – Datei nicht gefunden: " + p); return; }
        res.writeHead(200, { "content-type": MIME[path.extname(f).slice(1).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
        res.end(data);
      });
    });
    let port;
    try { port = await listenFree(server, 5500); } catch (e) { return { result: "FEHLER: Webserver konnte nicht starten: " + e.message }; }
    srv = { server, url: "http://127.0.0.1:" + port + "/" };
    SERVERS.set(dir, srv);
  }
  const url = srv.url + (page && page !== "index.html" ? encodeURI(page) : "");
  return { url, result: "✓ Webserver läuft: " + url + " (Ordner: " + (path.relative(root, dir) || ".") + ", Dateien werden bei jedem Aufruf frisch gelesen)\nAls Nächstes: Seite mit check prüfen." };
}

// ---------- Seite prüfen (HTTP + alle Skripte/CSS) ----------
async function getLocal(url, ms, method, accept) {
  const tries = [url];
  if (/\/\/localhost\b/i.test(url)) tries.push(url.replace(/\/\/localhost\b/i, "//127.0.0.1"), url.replace(/\/\/localhost\b/i, "//[::1]"));
  let last; const rank = (e) => /REFUSED/.test((e.cause && e.cause.code) || "") ? 1 : 0;
  for (const u of tries) {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), ms || 15000);
    try {
      const r = await fetch(u, { method: method || "GET", redirect: "follow", signal: ctl.signal, headers: { "user-agent": WEB_UA, accept: accept || "text/html,*/*" } });
      const text = method === "HEAD" ? "" : Buffer.from(await r.arrayBuffer()).subarray(0, 3e6).toString("utf8");
      return { ok: r.ok, status: r.status, type: r.headers.get("content-type") || "", text, url: r.url || u };
    } catch (e) { if (!last || rank(e) >= rank(last)) last = e; } finally { clearTimeout(to); }
  }
  throw last;
}
/** HTTP-Prüfung einer Seite. → { lines, fail, warn, url, html, reachable } */
async function httpPageCheck(url) {
  const lines = []; let fail = 0, warn = 0;
  let r;
  try { r = await getLocal(url, 20000); }
  catch (e) {
    const why = e.name === "AbortError" ? "Zeitüberschreitung" : (e.cause && e.cause.code) || e.message;
    return { reachable: false, fail: 1, warn: 0, url, html: "", lines: ["✗ " + (/REFUSED/.test(why) ? "Unter dieser Adresse läuft nichts" : "Nicht erreichbar (" + why + ")") + ". Läuft der Server? Mit start/serve starten und die Adresse aus der Ausgabe nehmen (logs zeigt sie)."] };
  }
  const isHtml = /html/i.test(r.type) || /^\s*<(?:!doctype|html)/i.test(r.text);
  lines.push((r.ok ? "✓" : "✗") + " HTTP " + r.status + " · " + (r.type.split(";")[0] || "?") + " · " + (r.text.length / 1024).toFixed(1).replace(".", ",") + " KB" + (r.url.replace(/\/$/, "") !== url.replace(/\/$/, "") ? " · nach Weiterleitung: " + r.url : ""));
  if (!r.ok) {
    fail++;
    if (/Cannot (?:GET|POST) \//i.test(r.text)) lines.push("✗ „" + (r.text.match(/Cannot \w+ \/[^\s<]*/) || ["Cannot GET /"])[0] + "“: Der Server (meist Express) hat für diese Adresse keine Route und liefert keine index.html aus. Lösung: app.use(express.static(path.join(__dirname, \"public\"))) mit public/index.html, oder app.get(\"/\", …) – für eine reine Webseite ohne Backend einfach das serve-Werkzeug nutzen.");
    else lines.push("Antwort: " + htmlToText(r.text).slice(0, 400));
    return { reachable: true, status: r.status, fail, warn, url: r.url, html: r.text, lines };
  }
  if (!isHtml) return { reachable: true, status: r.status, fail, warn, url: r.url, html: "", lines: lines.concat(["ℹ Keine HTML-Seite – Inhalt: " + r.text.slice(0, 300)]) };
  const html = r.text;
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
  if (title) lines.push("Titel: „" + decodeEntities(title.trim()).slice(0, 80) + "“");
  if (/file:\/\/|(?:src|href)=["'][a-z]:\\/i.test(html)) { fail++; lines.push("✗ Die Seite verweist auf lokale Dateipfade (file:// oder C:\\…) – im Browser über http lädt das nicht. Relative Pfade nutzen (./style.css)."); }
  if (needsBundler(html) && !/@vite\/client|\/@react-refresh/.test(html)) { fail++; lines.push("✗ index.html lädt TypeScript/JSX direkt (.tsx/.ts/.jsx) ohne Dev-Server → weiße Seite. Mit start \"npm run dev\" (Vite) starten oder bauen und dist ausliefern."); }
  // Alle eingebundenen Skripte und Stylesheets laden.
  const refs = [];
  html.replace(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi, (_m, s) => refs.push(["Skript", s]));
  html.replace(/<link\b[^>]*>/gi, (tag) => { if (/rel=["'](?:stylesheet|modulepreload)["']/i.test(tag)) { const h = tag.match(/href=["']([^"']+)["']/i); if (h) refs.push([/stylesheet/i.test(tag) ? "CSS" : "Modul", h[1]]); } });
  const base = new URL(r.url);
  let okRefs = 0;
  for (const [kind, ref] of refs.slice(0, 30)) {
    let u; try { u = new URL(ref, base); } catch { continue; }
    if (u.host !== base.host) continue;
    try {
      const a = await getLocal(u.href, 15000, "GET", kind === "CSS" ? "text/css,*/*;q=0.1" : "*/*");
      const isJs = kind !== "CSS";
      if (!a.ok) { fail++; lines.push("✗ " + kind + " " + u.pathname + " → HTTP " + a.status + " (Datei fehlt oder Pfad falsch)"); }
      else if (/html/i.test(a.type) && !/html/i.test(u.pathname)) { fail++; lines.push("✗ " + kind + " " + u.pathname + " → liefert HTML statt " + (isJs ? "JavaScript" : "CSS") + " (Datei fehlt, Server schickt index.html)"); }
      else okRefs++;
    } catch (e) { fail++; lines.push("✗ " + kind + " " + u.pathname + " → " + e.message); }
  }
  if (refs.length) lines.push((okRefs === refs.length ? "✓ " : "") + okRefs + "/" + refs.length + " eingebundene Skripte/CSS laden");
  const bodyText = htmlToText((html.match(/<body[^>]*>([\s\S]*)<\/body>/i) || [, html])[1]);
  if (bodyText.length < 3) {
    const hasScripts = /<script\b/i.test(html);
    if (!hasScripts) { fail++; lines.push("✗ Die Seite ist leer: kein sichtbarer Text und keine Skripte."); }
    else { warn++; lines.push("ℹ Der Inhalt entsteht erst per JavaScript (leeres <body>/#root) – ob er wirklich erscheint, zeigt nur der Browser-Test."); }
  } else lines.push("✓ Sichtbarer Text im HTML: " + bodyText.length + " Zeichen – „" + bodyText.replace(/\s+/g, " ").slice(0, 120) + "“");
  return { reachable: true, status: r.status, fail, warn, url: r.url, html, lines };
}

/** Projekt automatisch prüfen: fehlende Pakete installieren, Typecheck, Lint, Build, Tests. */
function runCapture(cmd, cwd, opts) {
  opts = opts || {};
  return new Promise((res) => {
    let out = "";
    const p = spawn(cmd, { cwd, shell: true, windowsHide: true, env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1", BROWSER: "none", ...(opts.env || {}) } });
    if (opts.track) opts.track(p);
    const on = (dec) => (d) => { const s = dec(d); out += s; if (out.length > 200000) out = out.slice(-100000); if (opts.onChunk) opts.onChunk(s); };
    p.stdout.on("data", on(outputDecoder())); p.stderr.on("data", on(outputDecoder()));
    const to = setTimeout(() => { out += "\n[Zeitüberschreitung – abgebrochen]"; killProc(p); }, opts.timeout || 600000);
    p.on("error", (e) => { out += "\nFEHLER: " + e.message; });
    p.on("close", (code) => { clearTimeout(to); res({ code: code == null ? 1 : code, out }); });
  });
}
function detectChecks(root) {
  const has = (f) => fs.existsSync(path.join(root, f));
  const checks = [];
  let pkg = null; try { pkg = JSON.parse(readText(path.join(root, "package.json")) || "null"); } catch { pkg = null; }
  if (pkg) {
    const pm = has("pnpm-lock.yaml") ? "pnpm" : has("yarn.lock") ? "yarn" : has("bun.lockb") || has("bun.lock") ? "bun" : "npm";
    const run = (s) => (pm === "npm" ? "npm run " + s : pm + " run " + s);
    const sc = pkg.scripts || {};
    const deps = Object.keys(Object.assign({}, pkg.dependencies, pkg.devDependencies));
    if (deps.length && !has("node_modules")) checks.push({ label: "Pakete installieren", cmd: pm + " install", fatal: true });
    const tc = ["typecheck", "type-check", "tsc", "check-types"].find((s) => sc[s]);
    if (tc) checks.push({ label: "Typecheck", cmd: run(tc) });
    else if (has("tsconfig.json") && !/\btsc\b/.test(sc.build || "") && (deps.includes("typescript") || has("node_modules/typescript"))) {
      const ts = readText(path.join(root, "tsconfig.json")) || "";
      checks.push({ label: "Typecheck", cmd: /"references"\s*:/.test(ts) ? "npx tsc -b" : "npx tsc --noEmit" });
    }
    if (sc.lint) checks.push({ label: "Lint", cmd: run("lint"), soft: true });
    if (sc.build) checks.push({ label: "Build", cmd: run("build") });
    if (sc.test && !/no test specified/i.test(sc.test)) checks.push({ label: "Tests", cmd: pm === "npm" ? "npm test" : pm + " test", env: { CI: "1" } });
    if (!sc.build && !sc.test) {
      const main = [pkg.main, "index.js", "server.js", "app.js"].find((f) => f && has(f) && /\.c?js$/.test(f));
      if (main) checks.push({ label: "Syntax " + main, cmd: "node --check " + JSON.stringify(main) });
    }
  }
  const py = has("requirements.txt") || has("pyproject.toml") || has("setup.py") || (!pkg && fs.readdirSync(root).some((f) => /\.py$/.test(f)));
  if (py) {
    const pyc = process.platform === "win32" ? "python" : "python3";
    checks.push({ label: "Python-Syntax", cmd: pyc + " -m compileall -q -x \"(node_modules|venv|\\.venv|__pycache__)\" ." });
    if (has("pytest.ini") || has("conftest.py") || has("tests")) checks.push({ label: "Tests", cmd: pyc + " -m pytest -q" });
  }
  if (has("Cargo.toml")) checks.push({ label: "Build", cmd: "cargo build" }, { label: "Tests", cmd: "cargo test" });
  if (has("go.mod")) checks.push({ label: "Build", cmd: "go build ./..." }, { label: "Tests", cmd: "go test ./..." });
  if (has("pom.xml")) checks.push({ label: "Build", cmd: "mvn -q -DskipTests package" });
  return { checks, pkg };
}
/** Statische Seiten: verlinkte lokale Dateien müssen existieren. */
function staticRefCheck(root) {
  const pages = [];
  const walk = (dir, depth) => {
    let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth < 3 && !SKIP_DIRS.has(e.name) && !e.name.startsWith(".")) walk(full, depth + 1); }
      else if (/\.html?$/i.test(e.name) && pages.length < 40) pages.push(full);
    }
  };
  walk(root, 0);
  const missing = [];
  for (const f of pages) {
    const html = readText(f) || "";
    html.replace(/<(?:script|img|source|link|iframe)\b[^>]*\b(?:src|href)=["']([^"'#?]+)/gi, (_m, ref) => {
      if (/^(?:[a-z]+:|\/\/|data:|\$|\{)/i.test(ref)) return;
      const tgt = ref.startsWith("/") ? path.join(root, ref) : path.join(path.dirname(f), ref);
      if (!fs.existsSync(tgt) && !/\/src\/main\.\w+$/.test(ref)) missing.push(path.relative(root, f).split(path.sep).join("/") + " → " + ref);
    });
  }
  return { pages: pages.length, missing };
}
// ---------- Veröffentlichen: Webprojekt zu EINER HTML-Datei bündeln (CSS, Skripte, ES-Module, Bilder eingebettet) ----------
const BUNDLE_MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".mp4": "video/mp4", ".webm": "video/webm", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".json": "application/json", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json" };
function bundleSite(root, rel) {
  rel = String(rel || ".");
  if (!insideRoot(root, rel)) return { error: "FEHLER: path liegt außerhalb des Arbeitsordners." };
  const target = path.resolve(root, rel);
  let file = "";
  try {
    if (fs.statSync(target).isDirectory()) {
      let pkg = null; try { pkg = JSON.parse(fs.readFileSync(path.join(target, "package.json"), "utf8")); } catch { pkg = null; }
      const order = pkg && pkg.scripts && pkg.scripts.build ? ["dist/index.html", "build/index.html", "out/index.html"] : ["index.html", "public/index.html", "dist/index.html", "build/index.html"];
      file = order.map((f) => path.join(target, f)).find((f) => fs.existsSync(f)) || "";
      if (!file && pkg && pkg.scripts && pkg.scripts.build) return { error: "FEHLER: Das ist ein Projekt mit Build-Schritt, aber es gibt noch keinen fertigen Build (dist/build). Führe erst den Build aus (z. B. npm run build) und veröffentliche dann den Ordner erneut." };
    } else file = target;
  } catch { return { error: "FEHLER: " + rel + " gibt es nicht." }; }
  if (!file || !/\.html?$/i.test(file)) return { error: "FEHLER: Keine index.html gefunden in " + rel + "." };
  const dir = path.dirname(file), notes = [];
  const local = (ref) => !!ref && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|data:|blob:)/i.test(ref) && !/\{\{|\$\{/.test(ref);
  const res = (ref, base) => path.resolve(ref.startsWith("/") ? dir : base, decodeURIComponent(ref.replace(/^\/+/, "").split(/[?#]/)[0]));
  const dataUrl = (f) => "data:" + (BUNDLE_MIME[path.extname(f).toLowerCase()] || "application/octet-stream") + ";base64," + fs.readFileSync(f).toString("base64");
  const modules = new Map();
  const IMPORT_RE = /(\bimport\s*(?:[\w$*{}\s,]+?\s*from\s*)?|\bexport\s*[\w$*{}\s,]*?\s*from\s*|\bimport\s*\(\s*)(["'])(\.{1,2}\/[^"']+|\/[^"'/][^"']*)\2/g;
  const moduleUrl = (f, stack) => {
    if (modules.has(f)) return modules.get(f);
    if ((stack || []).includes(f)) { notes.push("Zirkulärer Import bei " + path.basename(f) + " – bitte prüfen"); return ""; }
    let code = readText(f) || "";
    code = code.replace(IMPORT_RE, (m, pre, q, spec) => { const t = res(spec, path.dirname(f)); if (!fs.existsSync(t)) { notes.push("Import fehlt: " + spec); return m; } const u = moduleUrl(t, (stack || []).concat(f)); return u ? pre + q + u + q : m; });
    code = code.replace(/(["'`])(\.{1,2}\/[^"'`\s]+\.(?:png|jpe?g|gif|webp|svg|mp3|wav|ogg|glb|gltf|json))\1/gi, (m, q, spec) => { const t = res(spec, path.dirname(f)); return fs.existsSync(t) && fs.statSync(t).size < 6e6 ? q + dataUrl(t) + q : m; });
    const u = "data:text/javascript;base64," + Buffer.from(code).toString("base64");
    modules.set(f, u); return u;
  };
  let html = readText(file) || "";
  html = html.replace(/<link\b[^>]*>/gi, (tag) => {
    const href = (tag.match(/\bhref=["']([^"']+)/i) || [])[1];
    if (!local(href)) return tag;
    const f = res(href, dir);
    if (!fs.existsSync(f)) { notes.push("Datei fehlt: " + href); return tag; }
    if (/rel=["']?stylesheet/i.test(tag)) {
      let css = readText(f) || "";
      css = css.replace(/url\(\s*["']?([^"')]+)["']?\s*\)/g, (m, u) => { if (!local(u)) return m; const af = res(u, path.dirname(f)); return fs.existsSync(af) && fs.statSync(af).size < 4e6 ? 'url("' + dataUrl(af) + '")' : m; });
      return "<style>\n" + css + "\n</style>";
    }
    if (/rel=["']?(?:icon|shortcut icon|apple-touch-icon|manifest)/i.test(tag)) return /manifest/i.test(tag) ? "" : tag.replace(href, dataUrl(f));
    return tag;
  });
  html = html.replace(/<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (tag, a, src, b) => {
    if (!local(src)) return tag;
    const f = res(src, dir);
    if (!fs.existsSync(f)) { notes.push("Skript fehlt: " + src); return tag; }
    const attrs = (a + " " + b).replace(/\s+/g, " ").trim();
    if (/type=["']?module/i.test(attrs)) { const u = moduleUrl(f); return u ? '<script type="module" src="' + u + '"></script>' : tag; }
    return "<script" + (attrs ? " " + attrs : "") + ">\n" + (readText(f) || "").replace(/<\/script/gi, "<\\/script") + "\n</script>";
  });
  html = html.replace(/<script\b([^>]*type=["']?module["']?[^>]*)>([\s\S]*?)<\/script>/gi, (tag, attrs, code) => /\bsrc=/.test(attrs) ? tag
    : "<script" + attrs + ">" + code.replace(IMPORT_RE, (m, pre, q, spec) => { const t = res(spec, dir); if (!fs.existsSync(t)) { notes.push("Import fehlt: " + spec); return m; } const u = moduleUrl(t); return u ? pre + q + u + q : m; }) + "</script>");
  html = html.replace(/(<(?:img|source|video|audio|input)\b[^>]*?\b(?:src|poster)=["'])([^"']+)(["'])/gi, (m, a, src, b) => {
    if (!local(src)) return m;
    const f = res(src, dir);
    if (!fs.existsSync(f)) { notes.push("Datei fehlt: " + src); return m; }
    if (fs.statSync(f).size > 8e6) { notes.push("Zu groß zum Einbetten (über 8 MB): " + src); return m; }
    return a + dataUrl(f) + b;
  });
  if (/\bfetch\(\s*["'](?:\.{0,2}\/)?[\w./-]+\.json/i.test(html)) notes.push("Die Seite lädt per fetch lokale Dateien nach – die funktionieren online nicht. Daten besser direkt ins Skript schreiben.");
  return { html, file: path.relative(root, file) || path.basename(file), notes, size: Buffer.byteLength(html) };
}

/** Ordner, in dem keine Projekt-Prüfung laufen darf: Laufwerk, Benutzer-Ordner, Desktop/Downloads/Dokumente. */
function broadFolder(dir) {
  const d = path.resolve(String(dir || "")).replace(/[\\/]+$/, "");
  if (!d || /^[a-z]:$/i.test(d) || d === "" || d === "/") return true;
  let home = ""; try { home = (typeof os !== "undefined" ? os : require("os")).homedir().replace(/[\\/]+$/, ""); } catch { /* egal */ }
  const low = d.toLowerCase();
  if (home && (low === home.toLowerCase() || [home + path.sep + "Desktop", home + path.sep + "Downloads", home + path.sep + "Documents", home + path.sep + "Dokumente", home + path.sep + "OneDrive"].some((x) => x.toLowerCase() === low))) return true;
  return /^(?:[a-z]:)?[\\/](?:users|home)$/i.test(d) || /^[a-z]:[\\/](?:program files|windows)/i.test(d);
}
async function verifyProject(root, opts) {
  opts = opts || {};
  const { checks, pkg } = detectChecks(root);
  const lines = []; let fail = 0;
  for (const c of checks) {
    if (opts.onChunk) opts.onChunk("\n▶ " + c.label + ": " + c.cmd + "\n");
    const r = await runCapture(c.cmd, root, { onChunk: opts.onChunk, track: opts.track, env: c.env, timeout: 900000 });
    if (r.code === 0) lines.push("✓ " + c.label + " (" + c.cmd + ")");
    else {
      if (!c.soft) fail++;
      lines.push((c.soft ? "⚠ " : "✗ ") + c.label + " (" + c.cmd + ") – Exit " + r.code + (c.soft ? " (Lint-Hinweise; beheben, wenn sie deine Änderungen betreffen)" : "") + ":\n" + tailText(r.out, c.soft ? 1500 : 3500).split("\n").map((l) => "    " + l).join("\n"));
      if (c.fatal) break;
    }
  }
  const st = staticRefCheck(root);
  if (st.missing.length) { fail++; lines.push("✗ Fehlende Dateien in HTML-Seiten:\n" + st.missing.slice(0, 20).map((m) => "    " + m).join("\n")); }
  else if (st.pages && !pkg) lines.push("✓ " + st.pages + " HTML-Seite(n): alle verlinkten lokalen Dateien vorhanden");
  if (!lines.length) return { result: "Keine automatischen Prüfungen erkannt (kein package.json-Skript, keine Tests, keine HTML-Seiten). Prüfe selbst mit run (z. B. das Programm einmal ausführen)." };
  const web = st.pages || (pkg && /"(?:vite|react|react-dom|vue|svelte|next|express|astro)"/.test(JSON.stringify(Object.assign({}, pkg.dependencies, pkg.devDependencies))));
  return { fail, result: "Prüfbericht:\n" + lines.join("\n") + "\n\n" + (fail ? "ERGEBNIS: ✗ " + fail + " Prüfung(en) fehlgeschlagen – Ursache beheben und verify erneut ausführen." : "ERGEBNIS: ✓ alle Prüfungen bestanden.") +
    (web ? "\nDas ist ein Web-Projekt: starte es (serve bzw. start) und prüfe die Seite mit check." : "") };
}

// ---------- Werkzeuge start/logs/stop/serve/verify/check (gemeinsamer Teil) ----------
// ---------- GitHub: klonen, hier arbeiten, hochladen ----------
// Der Token des Nutzers geht nur an den git-Prozess (als Umgebungswert, nur für github.com) und an api.github.com.
// Er steht nie in der Remote-Adresse, in .git/config, in Befehlszeilen oder in einer Ausgabe, die das Modell sieht.
const GH_ADDR = /^(?:https?:\/\/(?:www\.)?github\.com\/|git@github\.com:)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/tree\/([^?#]+?))?\/?$/i;
const GH_SECRET = /(?:^|\/)(?:\.env(?!\.(?:example|sample|template|dist)$)[^/]*|id_(?:rsa|ed25519|ecdsa)|[^/]+\.(?:pem|p12|pfx|keystore|jks|mobileprovision)|credentials\.json|\.npmrc|\.netrc)$/i;
const ghHide = (s, token) => { let t = String(s || ""); if (token) t = t.split(token).join("***").split(Buffer.from("x-access-token:" + token).toString("base64")).join("***"); return t.replace(/(?:github_pat_|gh[pousr]_)\w{16,}/g, "***"); };
function ghGit(args, cwd, token, ms) {
  return new Promise((res) => {
    const env = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never", LC_ALL: "C" };
    if (token) Object.assign(env, { GIT_CONFIG_COUNT: "3", GIT_CONFIG_KEY_0: "http.https://github.com/.extraHeader", GIT_CONFIG_VALUE_0: "Authorization: Basic " + Buffer.from("x-access-token:" + token).toString("base64"),
      GIT_CONFIG_KEY_1: "http.sslVerify", GIT_CONFIG_VALUE_1: "true", GIT_CONFIG_KEY_2: "core.hooksPath", GIT_CONFIG_VALUE_2: path.join(cwd, ".git", "mythos-keine-hooks") });
    let out = "", p; const done = (code) => { clearTimeout(to); res({ ok: code === 0, code, out: ghHide(out, token).trim() }); };
    const to = setTimeout(() => { try { p.kill(); } catch { /* schon zu Ende */ } out += "\nZeitüberschreitung"; }, ms || 60000);
    try { p = spawn("git", args, { cwd, env, windowsHide: true }); } catch (e) { out = e.message; return done(1); }
    p.stdout.on("data", (d) => { out += d; }); p.stderr.on("data", (d) => { out += d; });
    p.on("error", (e) => { out += e.code === "ENOENT" ? "Git ist nicht installiert (https://git-scm.com)." : e.message; done(127); }); p.on("close", done);
  });
}
async function ghApi(route, token, method, json) {
  const r = await fetch("https://api.github.com" + route, { method: method || "GET", headers: Object.assign({ accept: "application/vnd.github+json", "user-agent": "Mythos-Code", "x-github-api-version": "2022-11-28" }, token ? { authorization: "Bearer " + token } : {}, json ? { "content-type": "application/json" } : {}), body: json ? JSON.stringify(json) : undefined, signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => null);
  if (!r.ok) { const e = new Error("GitHub " + r.status + ": " + ghHide((j && j.message) || "Fehler", token) + (r.status === 401 ? " – der Token ist ungültig oder abgelaufen." : r.status === 403 || r.status === 404 ? " – kein Zugriff: Dem Token fehlt dieses Repo oder das Recht „Contents“ bzw. „Pull requests: Read and write“." : "")); e.status = r.status; throw e; }
  return j;
}
/** Mehrere Fassungen einer Datei neben die echte legen, dieselben Prüffälle laufen lassen, wieder aufräumen. → JSON-Liste der Ausgaben */
async function tryVersions(root, t) {
  const real = insideRoot(root, t.module), test = insideRoot(root, t.test); if (!real || !test || !fs.existsSync(test)) return { result: "FEHLER: Prüfprogramm fehlt." };
  const ext = path.extname(real), base = path.dirname(path.dirname(path.dirname(test))), py = ext === ".py", made = [];
  const one = (text, i) => new Promise((done) => {
    const file = real.slice(0, -ext.length) + (py ? "_mythos_v" : ".mythos-v") + (i + 1) + ext; let out = ""; made.push(file); fs.writeFileSync(file, String(text));
    const p = spawn(py ? (process.platform === "win32" ? "python" : "python3") : "node", [test, path.relative(base, file).replace(/\\/g, "/")], { cwd: base, stdio: ["ignore", "pipe", "pipe"] });
    const to = setTimeout(() => { out += "\n✗ hängt in einer Endlosschleife\n"; try { p.kill("SIGKILL"); } catch { /* schon weg */ } }, 20000), on = (d) => { if (out.length < 60000) out += d; };
    p.stdout.on("data", on); p.stderr.on("data", on); p.on("error", (e) => { clearTimeout(to); done("✗ " + e.message); }); p.on("close", () => { clearTimeout(to); done(out); });
  });
  try { return { result: JSON.stringify(await Promise.all((t.versions || []).slice(0, 6).map(one))) }; }
  finally { for (const f of made) try { fs.unlinkSync(f); } catch { /* schon weg */ } }
}
/** Kurzes Programm ausführen und die Ausgabe zurückgeben (Zeitgrenze, abbrechbar). */
function ghAsk(cmd, args, input, env, ms, signal) {
  return new Promise((res) => {
    let out = "", p; const stop = () => { try { p.kill(); } catch { /* schon zu Ende */ } }, to = setTimeout(stop, ms);
    const done = (code) => { clearTimeout(to); if (signal) signal.removeEventListener("abort", stop); res({ ok: code === 0, out }); };
    try { p = spawn(cmd, args, { env: { ...process.env, ...env }, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] }); } catch { return done(1); }
    p.on("error", () => done(1)); p.on("close", done); p.stdout.on("data", (d) => { out += d; }); p.stdin.on("error", () => {}); p.stdin.end(input || "");
    if (signal) signal.addEventListener("abort", stop);
  });
}
/** Bei GitHub anmelden, ohne einen Token zu kopieren. say({ text, code, url }) zeigt den Stand, open(url) öffnet den Browser.
 *  Mit eigener GitHub-App (kit.GITHUB_APP) per Kurz-Code; sonst über die Anmeldung, die GitHub CLI oder Git für Windows mitbringen. */
async function ghLogin({ app: appId, server, say = () => {}, open = () => {}, signal } = {}) {
  // Die öffentliche Kennung kommt vom Mythos-Server: so braucht eine neue Kennung keine neue Version.
  if (!appId && server) appId = await Promise.race([new Promise((r) => { const t = setTimeout(() => r(""), 8000); if (t.unref) t.unref(); }), fetch(server + "/firebase-login").then((r) => r.json()).then((j) => { const c = (j.firebase || {}).githubClientId; return typeof c === "string" ? c : ""; }).catch(() => "")]);
  const off = () => !!(signal && signal.aborted);
  const rest = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (signal) signal.addEventListener("abort", () => { clearTimeout(t); r(); }, { once: true }); });
  const check = async (token) => { try { return { token, login: (await ghApi("/user", token)).login }; } catch (e) { return { error: e.message }; } };
  if (appId) {
    const post = async (url, body) => { const r = await fetch(url, { method: "POST", headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify({ client_id: appId, ...body }), signal }); return r.json().catch(() => ({ error: "HTTP " + r.status })); };
    try {
      const d = await post("https://github.com/login/device/code", { scope: "repo workflow" });
      if (!d.device_code) throw new Error(d.error_description || d.error || "GitHub antwortet nicht");
      say({ text: "Gib bei GitHub diesen Code ein und bestätige:", code: d.user_code, url: d.verification_uri }); open(d.verification_uri);
      let gap = (d.interval || 5) * 1000; const end = Date.now() + (d.expires_in || 900) * 1000;
      while (Date.now() < end && !off()) {
        await rest(gap); if (off()) break;
        const t = await post("https://github.com/login/oauth/access_token", { device_code: d.device_code, grant_type: "urn:ietf:params:oauth:grant-type:device_code" }).catch(() => ({ error: "authorization_pending" }));
        if (t.access_token) return check(t.access_token);
        if (t.error === "slow_down") gap += 5000; else if (t.error !== "authorization_pending") return { error: t.error === "access_denied" ? "Du hast die Anmeldung bei GitHub abgelehnt." : "Der Code ist abgelaufen. Versuch es noch einmal." };
      }
      return { error: off() ? "Abgebrochen." : "Der Code ist abgelaufen. Versuch es noch einmal." };
    } catch (e) { if (off()) return { error: "Abgebrochen." }; say({ text: "Der Kurz-Code ging nicht (" + e.message + "). Mythos versucht es über Git …" }); }
  }
  const own = (await ghAsk("gh", ["auth", "token", "--hostname", "github.com"], "", {}, 8000, signal)).out.trim();
  if (/^\S{20,}$/.test(own)) { const r = await check(own); if (r.login) return r; }
  if (!off() && (await ghAsk("git", ["credential-manager", "--version"], "", {}, 15000, signal)).ok) {
    say({ text: "Gleich öffnet sich die GitHub-Anmeldung. Wähle dort „Sign in with your browser“." });
    const r = await ghAsk("git", ["-c", "credential.helper=", "-c", "credential.helper=manager", "credential", "fill"], "protocol=https\nhost=github.com\n\n", { GCM_INTERACTIVE: "always", GIT_TERMINAL_PROMPT: "0", GCM_PROVIDER: "github" }, 300000, signal);
    const token = (/^password=(.+)$/m.exec(r.out) || [])[1];
    return token ? check(token.trim()) : { error: off() ? "Abgebrochen." : "Die Anmeldung wurde nicht abgeschlossen." };
  }
  return { error: off() ? "Abgebrochen." : "Für die Anmeldung im Browser braucht Mythos Git für Windows (git-scm.com). Bis dahin geht ein Token.", need: "git" };
}
const GH_NEED = "Es ist noch kein GitHub-Zugang hinterlegt. Sag dem Nutzer: „Gib /github ein und melde dich dort im Browser an.“ Lass dir nie einen Token in den Chat schreiben.";
/** t = { do: "clone"|"push"|"pull"|"pr"|"ci"|"repos"|"status", repo, branch, path, message, title, body, direct } */
async function githubTool(t, root, token) {
  const act = String(t.do || t.action || (t.repo && !t.message ? "clone" : "status")).toLowerCase();
  const fail = (m) => ({ result: "FEHLER: " + ghHide(m, token) });
  try {
    if (act === "repos") {
      if (!token) return fail(GH_NEED);
      const l = await ghApi("/user/repos?sort=pushed&per_page=50&affiliation=owner,collaborator,organization_member", token);
      return { result: l.map((r) => "- " + r.full_name + (r.private ? " (privat)" : "") + (r.description ? ": " + String(r.description).slice(0, 90) : "")).join("\n") || "Keine Repos sichtbar." };
    }
    if (act === "clone") {
      const m = GH_ADDR.exec(String(t.repo || "").trim()); if (!m) return fail("„repo“ fehlt oder ist keine GitHub-Adresse (name/repo).");
      const full = m[1] + "/" + m[2], sub = String(t.path || m[2]).replace(/[\\/]+$/, "");
      if (!insideRoot(root, sub) || path.resolve(root, sub) === path.resolve(root)) return fail("path muss ein neuer Unterordner im Arbeitsordner sein.");
      const dir = path.resolve(root, sub), url = "https://github.com/" + full + ".git", want = t.branch || m[3] || "";
      if (fs.existsSync(dir) && fs.readdirSync(dir).length) {
        const o = await ghGit(["config", "--get", "remote.origin.url"], dir); const have = GH_ADDR.exec(o.out);
        if (!o.ok || !have || (have[1] + "/" + have[2]).toLowerCase() !== full.toLowerCase()) return fail("Der Ordner „" + sub + "“ existiert schon und gehört nicht zu " + full + ". Nimm mit path einen anderen Namen.");
        const p = await ghGit(["fetch", "--prune", "origin"], dir, token, 300000);
        return { result: full + " liegt schon in „" + sub + "“" + (p.ok ? ", neuester Stand geholt." : ". Abgleich ging nicht: " + p.out.slice(0, 400)) + "\n" + (await ghGit(["status", "-sb"], dir)).out.slice(0, 1500), dir: sub };
      }
      const c = await ghGit(["clone", "--depth", "50", "--no-single-branch"].concat(want ? ["--branch", want] : [], [url, dir]), root, token, 900000);
      if (!c.ok) return fail(/not found|Authentication failed|could not read Username|403/i.test(c.out) ? (token ? "Kein Zugriff auf " + full + ". Gibt es das Repo, und ist es im Token des Nutzers freigegeben?" : full + " ist nicht öffentlich. " + GH_NEED) : c.out.slice(-800));
      // Eigener Name für Commits nur, wenn auf dem PC noch keiner eingestellt ist.
      if (!(await ghGit(["config", "user.email"], dir)).out) {
        const me = token ? await ghApi("/user", token).catch(() => null) : null;
        await ghGit(["config", "user.name", me ? me.name || me.login : "Mythos"], dir); await ghGit(["config", "user.email", me ? me.id + "+" + me.login + "@users.noreply.github.com" : "mythos@users.noreply.github.com"], dir);
      }
      const files = (await ghGit(["ls-files"], dir)).out.split("\n").filter(Boolean), log = (await ghGit(["log", "--oneline", "-5"], dir)).out, br = (await ghGit(["rev-parse", "--abbrev-ref", "HEAD"], dir)).out;
      const top = [...new Set(files.map((f) => (f.includes("/") ? f.split("/")[0] + "/" : f)))].slice(0, 60).join("  ");
      return { result: "Geklont: " + full + " → „" + sub + "“ (Branch " + br + ", " + files.length + " Dateien)\n" + top + "\nLetzte Commits:\n" + log + "\n\nAlle Pfade beginnen ab jetzt mit „" + sub + "/“. Lies zuerst README, AGENTS.md/CLAUDE.md und die betroffenen Dateien. Wenn alles geprüft ist: github push.", dir: sub };
    }
    // Ab hier: im geklonten Projekt
    let dir = root;
    if (t.path) { if (!insideRoot(root, String(t.path))) return fail("path liegt außerhalb des Arbeitsordners."); dir = path.resolve(root, String(t.path)); }
    const top = await ghGit(["rev-parse", "--show-toplevel"], dir); if (!top.ok) return fail("„" + (t.path || ".") + "“ ist kein Git-Projekt. Gib mit path den geklonten Ordner an.");
    dir = path.resolve(top.out); if (!insideRoot(root, path.relative(root, dir) || ".")) return fail("Das Git-Projekt liegt außerhalb des Arbeitsordners.");
    const origin = GH_ADDR.exec((await ghGit(["config", "--get", "remote.origin.url"], dir)).out); if (!origin) return fail("„origin“ zeigt nicht auf GitHub.");
    const full = origin[1] + "/" + origin[2], url = "https://github.com/" + full + ".git";
    let branch = (await ghGit(["rev-parse", "--abbrev-ref", "HEAD"], dir)).out;
    const main = (await ghGit(["symbolic-ref", "--short", "refs/remotes/origin/HEAD"], dir)).out.replace(/^origin\//, "").split("\n")[0] || "main";
    if (act === "status") return { result: full + " · Branch " + branch + "\n" + ((await ghGit(["status", "-s"], dir)).out.slice(0, 3000) || "Keine offenen Änderungen.") + "\n" + (await ghGit(["diff", "--stat", "HEAD"], dir)).out.slice(-1500) };
    if (act === "pull") { const p = await ghGit(["pull", "--no-rebase", "--no-edit", url, t.branch || branch], dir, token, 300000); return p.ok ? { result: "Neuester Stand geholt.\n" + p.out.slice(-1200) } : fail(p.out.slice(-1500)); }
    if (act === "ci") { const j = await ghApi("/repos/" + full + "/actions/runs?per_page=6&branch=" + encodeURIComponent(t.branch || branch), token); return { result: (j.workflow_runs || []).map((r) => "- " + r.name + ": " + (r.conclusion || r.status) + " · " + String(r.head_sha).slice(0, 7) + " · " + r.html_url).join("\n") || "Keine Läufe auf " + (t.branch || branch) + "." }; }
    if (act === "pr") {
      if (!token) return fail(GH_NEED); if (branch === main) return fail("Du bist auf " + main + ". Lade zuerst mit github push hoch, das legt einen eigenen Branch an.");
      const j = await ghApi("/repos/" + full + "/pulls", token, "POST", { title: String(t.title || "Änderungen von Mythos").slice(0, 200), body: String(t.body || ""), head: branch, base: t.base || main });
      return { result: "Pull Request #" + j.number + " geöffnet: " + j.html_url };
    }
    if (act !== "push") return fail("„do“ kennt nur clone, push, pull, pr, ci, repos, status.");
    if ((await ghGit(["diff", "--name-only", "--diff-filter=U"], dir)).out) return fail("Es sind noch Konflikte offen. Löse die <<<<<<<-Stellen, dann erneut push.");
    if (branch === main && !t.direct || branch === "HEAD") {
      const name = String(t.branch && t.branch !== main ? t.branch : "mythos/" + new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-")).replace(/[^\w./-]+/g, "-");
      const co = await ghGit(["checkout", "-b", name], dir); if (!co.ok) return fail(co.out); branch = name;
    }
    await ghGit(["add", "-A", "--", ".", ":!.mythos/pruefung"], dir);
    const staged = (await ghGit(["diff", "--cached", "--name-only"], dir)).out.split("\n").filter(Boolean), secret = staged.filter((f) => GH_SECRET.test(f) || /(?:^|\/)node_modules\//.test(f));
    if (secret.length) await ghGit(["reset", "-q", "--"].concat(secret.slice(0, 400)), dir);
    const leak = (await ghGit(["diff", "--cached", "-U0"], dir)).out; if (/\*\*\*/.test(leak) && token && staged.some((f) => { try { return fs.readFileSync(path.join(dir, f), "utf8").includes(token); } catch { return false; } })) return fail("In den Dateien steht der GitHub-Token des Nutzers. Nimm ihn heraus, vorher wird nichts hochgeladen.");
    let note = secret.length ? "\nNicht hochgeladen (geheim oder überflüssig, gehört in .gitignore): " + secret.slice(0, 8).join(", ") : "";
    if ((await ghGit(["diff", "--cached", "--name-only"], dir)).out) { const cm = await ghGit(["commit", "-m", String(t.message || "Änderungen von Mythos").slice(0, 2000)], dir, null, 180000); if (!cm.ok) return fail("Commit ging nicht:\n" + cm.out.slice(-2000)); }
    let p = await ghGit(["push", url, "HEAD:refs/heads/" + branch], dir, token, 600000);
    if (!p.ok && /rejected|fetch first|non-fast-forward/i.test(p.out)) {
      const mg = await ghGit(["pull", "--no-rebase", "--no-edit", url, branch], dir, token, 300000);
      if (!mg.ok) return fail("Auf GitHub gibt es neuere Änderungen, die sich überschneiden:\n" + mg.out.slice(-1500) + "\nLöse die Konflikte in den Dateien (beide Seiten behalten, was gebraucht wird), prüfe und lade erneut hoch.");
      note += "\nNeuere Änderungen von GitHub wurden vorher zusammengeführt."; p = await ghGit(["push", url, "HEAD:refs/heads/" + branch], dir, token, 600000);
    }
    if (!p.ok) return fail(/403|denied|Authentication|could not read Username/i.test(p.out) ? (token ? "Der Token darf in " + full + " nicht schreiben. Nötig ist „Contents: Read and write“ für dieses Repo." : GH_NEED) : p.out.slice(-1500));
    const sha = (await ghGit(["rev-parse", "--short", "HEAD"], dir)).out;
    return { result: "Hochgeladen: " + full + " · Branch " + branch + " · Commit " + sha + "\n" + (await ghGit(["show", "--stat", "--format=%s", "HEAD"], dir)).out.slice(0, 1500) + (branch !== main ? "\nAnsehen/Pull Request: https://github.com/" + full + "/compare/" + main + "..." + branch : "\nhttps://github.com/" + full + "/commit/" + sha) + note };
  } catch (e) { return fail(e.message || String(e)); }
}
const DEV_TOOLS = ["start", "logs", "stop", "serve", "verify", "check", "github", "versuche"]; // „versuche“ ruft nur der Wettbewerb auf, das Modell kennt es nicht
const isDevTool = (t) => DEV_TOOLS.includes(t.name);
/** Ziel für check: Adresse, Datei/Ordner (→ eingebauter Webserver) oder zuletzt gestarteter Server. */
async function checkTarget(t, root) {
  let url = String(t.url || t.path || "").trim();
  if (!url) {
    const job = [...BG.values()].reverse().find((j) => j.url && j.code == null);
    const srv = [...SERVERS.values()].pop();
    url = (job && job.url) || (srv && srv.url) || "";
    if (!url) return { error: "FEHLER: Keine Adresse angegeben und kein laufender Server. Erst serve/start, dann check mit \"url\"." };
  }
  if (!/^https?:\/\//i.test(url)) {
    if (/^(?:localhost|127\.0\.0\.1)(?::\d+)?/i.test(url)) url = "http://" + url;
    else { const s = await serveDir(root, url.replace(/^file:\/\/\/?/i, "")); if (!s.url) return { error: s.result }; url = s.url; }
  }
  return { url };
}
/** Prüfbericht aus HTTP-Prüfung h und (optional) Browser-Test rv = renderVerdict(…). */
function checkReport(url, h, rv, note) {
  const lines = h.lines.concat(rv ? ["", "Browser-Test (echt gerendert):"].concat(rv.lines) : note ? [note] : []);
  const fail = h.fail + (rv ? rv.fail : 0);
  return "Seitenprüfung " + url + "\n" + lines.join("\n") + "\n\n" + (fail
    ? "ERGEBNIS: ✗ Probleme gefunden – Ursache beheben und erneut prüfen."
    : rv ? "ERGEBNIS: ✓ Seite lädt ohne Fehler und zeigt Inhalt." : "ERGEBNIS: ✓ Seite antwortet, alle Dateien laden.");
}
/** Muss die Seite noch im Browser gerendert werden? (erreichbar und HTML) */
const wantsRender = (r) => !!(r && r.http && r.http.reachable && r.http.html && r.http.status < 400);
/** opts: { onChunk, track } – Live-Ausgabe und Abbrechen der Oberfläche. */
async function devTool(t, root, opts) {
  opts = opts || {};
  try {
    if (t.name === "start") {
      if (!t.cmd) return { result: 'FEHLER: "cmd" fehlt.' };
      return await bgStart(String(t.cmd), root, { onChunk: opts.onChunk, wait: t.wait });
    }
    if (t.name === "versuche") return await tryVersions(root, t);
    if (t.name === "github") return await githubTool(t, root, opts.github || "");
    if (t.name === "logs") return { result: bgLogs(t.id) };
    if (t.name === "stop") return { result: bgStop(t.id) };
    if (t.name === "serve") return await serveDir(root, t.path);
    if (t.name === "verify") {
      // Nur das Projekt prüfen – nie die ganze Festplatte (Arbeitsordner kann z. B. C:\ sein).
      let dir = root;
      if (t.path) { if (!insideRoot(root, String(t.path))) return { result: "FEHLER: path liegt außerhalb des Arbeitsordners." }; dir = path.resolve(root, String(t.path)); }
      if (broadFolder(dir)) return { result: "FEHLER: verify braucht den Projektordner. Der Arbeitsordner " + dir + " ist zu groß (ganze Festplatte bzw. Benutzer-Ordner) – eine Prüfung würde fremde Programme durchsuchen. Rufe verify mit \"path\" auf, z. B. {\"name\":\"verify\",\"path\":\"MeinSpiel\"}." };
      const r = await verifyProject(dir, opts);
      return dir !== root ? Object.assign(r, { result: "Geprüfter Ordner: " + path.relative(root, dir) + "\n" + r.result }) : r;
    }
    if (t.name === "check") {
      const tg = await checkTarget(t, root);
      if (tg.error) return { result: tg.error };
      const h = await httpPageCheck(tg.url);
      return { url: tg.url, http: h, result: checkReport(tg.url, h) };
    }
  } catch (e) { return { result: "FEHLER: " + e.message }; }
  return { result: "Unbekanntes Werkzeug: " + t.name };
}

// ---------- Browser-Test ohne Fenster (CLI): installiertes Chrome/Edge/Chromium headless ----------
function findChrome() {
  const env = process.env.MYTHOS_CHROME || process.env.CHROME_PATH;
  const pf = [process.env["PROGRAMFILES"], process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean);
  const list = (env ? [env] : []).concat(process.platform === "win32"
    ? pf.flatMap((b) => [b + "\\Google\\Chrome\\Application\\chrome.exe", b + "\\Microsoft\\Edge\\Application\\msedge.exe", b + "\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"])
    : process.platform === "darwin"
      ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Chromium.app/Contents/MacOS/Chromium"]
      : ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge", "/snap/bin/chromium"]);
  return list.find((f) => { try { return fs.statSync(f).isFile(); } catch { return false; } }) || "";
}
function chromeRun(bin, args, ms) {
  return new Promise((res) => {
    let out = "", err = "";
    const p = spawn(bin, args, { windowsHide: true });
    const to = setTimeout(() => killProc(p), ms);
    p.stdout.on("data", (d) => { out += d; }); p.stderr.on("data", (d) => { err += d; if (err.length > 400000) err = err.slice(-200000); });
    p.on("error", (e) => { clearTimeout(to); res({ out, err: err + e.message, code: 1 }); });
    p.on("close", (code) => { clearTimeout(to); res({ out, err, code }); });
  });
}
/** Seite in echtem Chrome rendern: sichtbarer Text, Konsolenfehler, Screenshot. null = kein Browser gefunden. */
async function headlessRender(url) {
  const bin = findChrome();
  if (!bin) return null;
  const tmp = path.join(process.env.TEMP || process.env.TMPDIR || "/tmp", "mythos-check-" + process.pid);
  try { fs.mkdirSync(tmp, { recursive: true }); } catch { /* egal */ }
  const shot = path.join(tmp, "shot.png");
  const base = ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--user-data-dir=" + path.join(tmp, "profil"),
    "--enable-logging=stderr", "--v=0", "--virtual-time-budget=5000", "--window-size=1280,800"];
  if (process.platform === "linux" && process.getuid && process.getuid() === 0) base.push("--no-sandbox");
  const dom = await chromeRun(bin, base.concat(["--dump-dom", url]), 45000);
  try { fs.rmSync(shot, { force: true }); } catch { /* egal */ }
  await chromeRun(bin, base.concat(["--screenshot=" + shot, url]), 45000);
  const errors = [];
  for (const m of dom.err.matchAll(/CONSOLE[:(]\d+\)?\]\s*"([^\n]*?)",\s*source:\s*(\S*)\s*\((\d+)\)/g)) {
    const msg = m[1] + (m[2] ? " (" + m[2].split("/").pop() + ":" + m[3] + ")" : "");
    if (!/favicon\.ico/.test(msg) && !errors.includes(msg) && /error|uncaught|failed|refused|not defined|cannot|unexpected|typeerror|syntaxerror|404|500/i.test(msg)) errors.push(msg);
  }
  const html = dom.out || "";
  const body = (html.match(/<body[^>]*>([\s\S]*)<\/body>/i) || [, html])[1];
  const text = htmlToText(body);
  const vis = (body.match(/<(?:img|svg|canvas|video|button|input|iframe)\b/gi) || []).length;
  let image = null;
  try { const b = fs.readFileSync(shot); if (b.length > 2000) image = { media_type: "image/png", data: b.toString("base64") }; } catch { /* kein Screenshot */ }
  return { ok: !!html, browser: path.basename(bin), title: (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "", text: text.length, sample: text.replace(/\s+/g, " ").slice(0, 200), vis, errors, image, shot: image ? shot : "" };
}
// ---------- Spiel-/Bedien-Test: wie ein Mensch klicken, Tasten halten, Maus bewegen – über das Chrome DevTools Protocol ----------
// cdp(method, params) → Promise. App: webContents.debugger, CLI: Chrome mit --remote-debugging-port. Echte (vertrauenswürdige)
// Eingaben, damit auch Pointer-Lock-/Klick-zum-Starten-Spiele reagieren. Prüft nicht nur den Startbildschirm, sondern das Spiel selbst.
const PAGE_INFO_JS = `(() => {
  const b = document.body; if (!b) return { text: 0, vis: 0, sample: "", overlay: "" };
  const t = (b.innerText || "").trim();
  let vis = 0, canvas = 0;
  for (const el of b.querySelectorAll("img,svg,canvas,video,button,input,textarea,select,iframe")) { const r = el.getBoundingClientRect(); if (r.width > 4 && r.height > 4) { vis++; if (el.tagName === "CANVAS" && r.width > 120 && r.height > 80) canvas++; } }
  const ov = document.querySelector("vite-error-overlay");
  const overlay = ov ? ((ov.shadowRoot && ov.shadowRoot.textContent) || "Vite-Fehler").replace(/\\s+/g, " ").trim() : (document.querySelector("nextjs-portal") ? "Next.js-Fehleranzeige" : "");
  const game = canvas > 0 || /\\b(spiel|game|score|punkte|level|leben|lives|highscore)\\b/i.test(t + " " + document.title);
  const fields = [...document.querySelectorAll("input:not([type=hidden]):not([type=button]):not([type=submit]),textarea")].filter((e) => e.getBoundingClientRect().width > 4).length;
  return { text: t.length, vis, canvas, game, fields, sample: t.replace(/\\s+/g, " ").slice(0, 200), overlay, title: document.title };
})()`;
const PLAY_KEYS = { right: ["ArrowRight", "ArrowRight", 39], left: ["ArrowLeft", "ArrowLeft", 37], up: ["ArrowUp", "ArrowUp", 38], down: ["ArrowDown", "ArrowDown", 40],
  space: [" ", "Space", 32], enter: ["Enter", "Enter", 13], escape: ["Escape", "Escape", 27], esc: ["Escape", "Escape", 27], shift: ["Shift", "ShiftLeft", 16], ctrl: ["Control", "ControlLeft", 17], tab: ["Tab", "Tab", 9] };
function playKey(spec) {
  const [raw, ms] = String(spec).toLowerCase().replace(/^arrow/, "").split(":");
  const name = raw.replace(/^key/, "");
  let k = PLAY_KEYS[name];
  if (!k && /^[a-z0-9]$/.test(name)) k = [name, /\d/.test(name) ? "Digit" + name : "Key" + name.toUpperCase(), name.toUpperCase().charCodeAt(0)];
  return k ? { key: k[0], code: k[1], vk: k[2], ms: Math.max(50, Math.min(4000, Number(ms) || 300)), label: name } : null;
}
const START_RE = "^\\s*[▶►]?\\s*(spiel(en)?(\\s*starten)?|start(en)?|play(\\s*now|\\s*game)?|los(\\s*geht'?s)?|jetzt spielen|neues spiel|new game|beginnen|begin|weiter|continue|ok|enter|klick(e)?\\s*(zum|um zu)\\s*(starten|spielen)|click\\s*to\\s*(start|play)|press\\s*(any key|enter|space)|drücke?\\s*(eine taste|enter|leertaste))";
const FIND_JS = (label) => `(() => {
  const want = ${label ? JSON.stringify(String(label).toLowerCase()) : "null"}, re = new RegExp(${JSON.stringify(START_RE)}, "i");
  let best = null;
  for (const el of document.querySelectorAll("button,a,[role=button],input[type=button],input[type=submit],[onclick],div,span,p,h1,h2,h3,li,label")) {
    const r = el.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const st = getComputedStyle(el); if (st.visibility === "hidden" || st.display === "none" || Number(st.opacity) === 0 || st.pointerEvents === "none") continue;
    const t = (el.innerText || el.value || "").trim().toLowerCase(); if (!t || t.length > 60) continue;
    if (want ? !t.includes(want) : !re.test(t)) continue;
    const clickable = /^(BUTTON|A|INPUT)$/.test(el.tagName) || el.getAttribute("role") === "button" || el.hasAttribute("onclick") || st.cursor === "pointer";
    const score = (clickable ? 0 : 10) + t.length / 60;
    if (!best || score < best.score) best = { score, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), text: t.slice(0, 40) };
  }
  return best;
})()`;
// Eingabefeld suchen: nach Selektor, Beschriftung, Platzhalter – ohne Angabe das erste sichtbare.
const FIELD_JS = (want) => `(() => {
  const w = ${want ? JSON.stringify(String(want)) : "null"}, all = [...document.querySelectorAll("input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && !e.disabled; });
  const name = (e) => (e.labels && e.labels[0] && e.labels[0].innerText || e.getAttribute("aria-label") || e.placeholder || e.name || e.id || "Eingabefeld").trim().slice(0, 40);
  let e = null; if (w) { try { e = document.querySelector(w); } catch (x) {} const l = w.toLowerCase(); if (!e || !all.includes(e)) e = all.find((x) => name(x).toLowerCase().includes(l) || (x.id + " " + x.name + " " + x.placeholder).toLowerCase().includes(l)); } else e = all[0];
  if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + Math.min(r.width / 2, 60)), y: Math.round(r.top + r.height / 2), name: name(e) };
})()`;
const SEE_JS = (text) => `(() => { const n = (x) => String(x).toLowerCase().replace(/\\s+/g, " "); const t = [document.body.innerText].concat([...document.querySelectorAll("input,textarea,select")].map((e) => e.value)).join(" "); return n(t).includes(n(${JSON.stringify(String(text))})); })()`;
// Bildstatistik im Browser selbst ausrechnen (kein Bild-Decoder nötig): dominante Farbe, Anteil, Unterschied zu einem zweiten Bild.
const STATS_JS = (a, b) => `(async () => {
  const load = (d) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("Bild")); i.src = d; });
  const px = async (d) => { const i = await load(d); const c = document.createElement("canvas"); c.width = 160; c.height = 100; const g = c.getContext("2d"); g.drawImage(i, 0, 0, 160, 100); return g.getImageData(0, 0, 160, 100).data; };
  const A = await px(${JSON.stringify(a)}), B = ${b ? "await px(" + JSON.stringify(b) + ")" : "null"};
  const h = new Map(); let lum = 0;
  for (let i = 0; i < A.length; i += 4) { const k = ((A[i] >> 4) << 8) | ((A[i + 1] >> 4) << 4) | (A[i + 2] >> 4); h.set(k, (h.get(k) || 0) + 1); lum += A[i] * 0.3 + A[i + 1] * 0.59 + A[i + 2] * 0.11; }
  let top = 0, key = 0; for (const [k, n] of h) if (n > top) { top = n; key = k; }
  const n = A.length / 4; let diff = 0;
  if (B) { for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 40) diff++; diff /= n; }
  return { uniform: top / n, color: "#" + [key >> 8, (key >> 4) & 15, key & 15].map((x) => (x * 17).toString(16).padStart(2, "0")).join(""), lum: Math.round(lum / n), diff, colors: h.size };
})()`;
async function cdpEval(cdp, expr) {
  const r = await cdp("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r && r.exceptionDetails) throw new Error(((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || "Fehler").split("\n")[0]);
  return r && r.result ? r.result.value : undefined;
}
/** o: { capture(small) → {media_type,data}, steps?, keys?, size? } → { shots, log, input, started, evals } */
async function playTest(cdp, o) {
  const W = (o.size && o.size[0]) || 1280, H = (o.size && o.size[1]) || 800;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const log = [], shots = [], evals = [];
  const url = (im) => (im ? "data:" + im.media_type + ";base64," + im.data : "");
  const stats = async (a, b) => { try { return await cdpEval(cdp, STATS_JS(url(a), b ? url(b) : "")); } catch { return null; } };
  const small = () => o.capture(true).catch(() => null);
  const shot = async (label) => { const big = await o.capture(false).catch(() => null), sm = await small(); if (!big) return null; const s = { label, image: big, small: sm, stats: sm ? await stats(sm) : null }; shots.push(s); return s; };
  const mouse = (type, x, y, extra) => cdp("Input.dispatchMouseEvent", Object.assign({ type, x, y, button: "none", buttons: 0 }, extra || {}));
  let mx = W / 2, my = H / 2;
  const click = async (x, y) => { mx = x; my = y; await mouse("mouseMoved", x, y); await mouse("mousePressed", x, y, { button: "left", buttons: 1, clickCount: 1 }); await wait(60); await mouse("mouseReleased", x, y, { button: "left", buttons: 0, clickCount: 1 }); };
  const move = async (dx, dy) => { for (let i = 1; i <= 12; i++) { await mouse("mouseMoved", Math.round(mx + (dx * i) / 12), Math.round(my + (dy * i) / 12)); await wait(25); } mx += dx; my += dy; mx = Math.max(1, Math.min(W - 1, mx)); my = Math.max(1, Math.min(H - 1, my)); };
  const key = async (k) => {
    const base = { key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk };
    await cdp("Input.dispatchKeyEvent", Object.assign({ type: k.key.length === 1 ? "keyDown" : "rawKeyDown" }, base, k.key.length === 1 ? { text: k.key } : {}));
    const t0 = Date.now(); while (Date.now() - t0 < k.ms - 90) { await wait(Math.min(90, k.ms)); await cdp("Input.dispatchKeyEvent", Object.assign({ type: k.key.length === 1 ? "keyDown" : "rawKeyDown", autoRepeat: true }, base)).catch(() => {}); }
    await wait(Math.min(90, k.ms)); await cdp("Input.dispatchKeyEvent", Object.assign({ type: "keyUp" }, base));
  };
  const clickText = async (label) => {
    const hit = await cdpEval(cdp, FIND_JS(label)).catch(() => null);
    if (hit) { await click(hit.x, hit.y); log.push("Klick auf „" + hit.text + "“"); return true; }
    return false;
  };
  const steps = Array.isArray(o.steps) && o.steps.length ? o.steps.slice(0, 25) : null;
  let input = null, started = null;
  if (steps) {
    for (const s of steps) {
      if (!s || typeof s !== "object") continue;
      if (s.click != null) {
        if (Array.isArray(s.click)) { await click(Number(s.click[0]) || W / 2, Number(s.click[1]) || H / 2); log.push("Klick bei " + s.click.join(",")); }
        else if (!(await clickText(String(s.click)))) log.push("✗ Kein sichtbares Element mit Text „" + s.click + "“ gefunden");
        await wait(400);
      } else if (s.fill != null || s.type != null) {
        const v = String(s.fill != null ? s.fill : s.type), at = await cdpEval(cdp, FIELD_JS(s.in != null ? s.in : s.field)).catch(() => null);
        if (!at) log.push("✗ Kein Eingabefeld" + (s.in ? " „" + s.in + "“" : "") + " gefunden");
        else {
          await click(at.x, at.y); await cdpEval(cdp, "(()=>{const e=document.activeElement;if(e&&e.select)e.select();else document.execCommand('selectAll')})()").catch(() => {});
          await key(playKey("Backspace") || { key: "Backspace", code: "Backspace", vk: 8, ms: 40 }); await cdp("Input.insertText", { text: v }); await wait(300);
          log.push("„" + v.slice(0, 60) + "“ in „" + at.name + "“ getippt");
        }
      } else if (s.see != null || s.nosee != null) {
        const w = String(s.see != null ? s.see : s.nosee); let has = false;
        for (let i = 0; i < 6; i++) { has = !!(await cdpEval(cdp, SEE_JS(w)).catch(() => false)); if (has === (s.see != null)) break; await wait(250); }
        log.push(has === (s.see != null) ? "✓ " + (s.see != null ? "sieht „" : "nicht zu sehen: „") + w + "“" : "✗ Erwartet, aber " + (s.see != null ? "nicht zu sehen: „" : "noch zu sehen: „") + w + "“");
      } else if (s.reload) { await cdp("Page.reload", {}); await wait(1200); log.push("Seite neu geladen"); }
      else if (s.key || s.keys) {
        const list = [].concat(s.key || s.keys).map(playKey).filter(Boolean);
        const before = await small();
        for (const k of list) await key(k);
        await wait(250);
        const after = await small(), st = before && after ? await stats(before, after) : null;
        log.push("Tasten " + list.map((k) => k.label + " " + k.ms + " ms").join(", ") + (st ? " → " + (Math.round(st.diff * 1000) / 10).toLocaleString("de-DE") + " % des Bildes verändert" : ""));
        input = { idle: 0, moved: st ? st.diff : 0, keys: list.map((k) => k.label + " " + k.ms + " ms").join(", ") };
      } else if (s.mouse) { await move(Number(s.mouse[0]) || 0, Number(s.mouse[1]) || 0); log.push("Maus bewegt " + s.mouse.join(",")); }
      else if (s.wait) { await wait(Math.max(50, Math.min(8000, Number(s.wait) || 500))); }
      else if (s.eval) { const v = await cdpEval(cdp, String(s.eval)).catch((e) => "FEHLER: " + e.message); evals.push(String(s.eval).slice(0, 80) + " → " + JSON.stringify(v === undefined ? null : v).slice(0, 300)); }
      else if (s.shot != null) { if (shots.length < 5) await shot(String(s.shot || "Schritt " + (shots.length + 1))); }
    }
    if (!shots.length) await shot("Ende");
  } else {
    // Automatisch: Start-Knopf/-Bildschirm überwinden, dann wirklich spielen und das Spiel selbst ansehen.
    if (await clickText(null)) started = log[log.length - 1];
    else { await click(W / 2, H / 2); await key(playKey("enter:120")); started = "Klick in die Mitte + Enter (kein Start-Knopf gefunden)"; log.push(started); }
    await wait(1800);
    const g0 = await small(); await wait(700); const g1 = await small();
    const idle = g0 && g1 ? ((await stats(g0, g1)) || {}).diff || 0 : 0;
    await shot("Im Spiel (nach dem Start)");
    const list = (Array.isArray(o.keys) && o.keys.length ? o.keys : ["w:900", "d:500", "space:150", "a:500", "right:700", "up:200", "left:400", "s:300"]).map(playKey).filter(Boolean);
    const b0 = await small();
    for (const k of list) await key(k);
    await move(260, -40); await click(mx, my);
    await wait(300);
    const b1 = await small();
    const moved = b0 && b1 ? ((await stats(b0, b1)) || {}).diff || 0 : 0;
    input = { idle, moved, keys: list.map((k) => k.label + " " + k.ms + " ms").join(", ") + ", Maus + Klick" };
    await shot("Nach Tasten, Maus und Klick");
  }
  return { shots: shots.map((s) => ({ label: s.label, image: s.image, stats: s.stats })), log, input, started, evals };
}
/** Seite in Chrome per DevTools-Protokoll prüfen (CLI) – mit echtem Durchspielen. null = nicht möglich (kein Chrome / altes Node). */
async function cdpRender(url, opts) {
  opts = opts || {};
  if (typeof WebSocket !== "function" || typeof fetch !== "function") return null;
  const bin = findChrome();
  if (!bin) return null;
  const dir = path.join(process.env.TEMP || process.env.TMPDIR || "/tmp", "mythos-cdp-" + process.pid + "-" + Date.now());
  try { fs.mkdirSync(dir, { recursive: true }); } catch { /* egal */ }
  const args = ["--headless=new", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--mute-audio", "--user-data-dir=" + dir, "--remote-debugging-port=0",
    "--window-size=1280,800", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required", "about:blank"];
  if (process.platform === "linux" && process.getuid && process.getuid() === 0) args.push("--no-sandbox");
  const proc = spawn(bin, args, { windowsHide: true, stdio: "ignore" });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let ws = null;
  try {
    let port = 0;
    for (let i = 0; i < 150 && !port; i++) { await wait(100); try { port = Number(fs.readFileSync(path.join(dir, "DevToolsActivePort"), "utf8").split("\n")[0]) || 0; } catch { /* noch nicht da */ } }
    if (!port) return null;
    const targets = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
    const page = targets.find((t) => t.type === "page");
    if (!page) return null;
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("DevTools-Verbindung fehlgeschlagen")); });
    let seq = 0; const pending = new Map(), errors = [], failed = [], reqs = new Map(); let loaded = false;
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(typeof ev.data === "string" ? ev.data : String(ev.data)); } catch { return; }
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.no(new Error(m.error.message)); else p.ok(m.result); return; }
      const P = m.params || {};
      if (m.method === "Page.loadEventFired") loaded = true;
      else if (m.method === "Runtime.exceptionThrown" && errors.length < 30) { const d = P.exceptionDetails || {}; errors.push(((d.exception && d.exception.description) || d.text || "Fehler").split("\n")[0] + (d.url ? " (" + d.url.split("/").pop() + ":" + (d.lineNumber + 1) + ")" : "")); }
      else if (m.method === "Runtime.consoleAPICalled" && P.type === "error" && errors.length < 30) errors.push((P.args || []).map((a) => (a.value != null ? String(a.value) : a.description || "")).join(" ").slice(0, 400));
      else if (m.method === "Log.entryAdded" && P.entry && P.entry.level === "error" && !/favicon/.test(P.entry.url || "") && errors.length < 30) errors.push(P.entry.text + (P.entry.url ? " (" + P.entry.url.split("/").pop() + ")" : ""));
      else if (m.method === "Network.requestWillBeSent") reqs.set(P.requestId, P.request && P.request.url);
      else if (m.method === "Network.responseReceived" && P.response && P.response.status >= 400 && !/favicon/.test(P.response.url)) failed.push("HTTP " + P.response.status + " " + P.response.url);
      else if (m.method === "Network.loadingFailed" && !/ERR_ABORTED/.test(P.errorText || "") && !/favicon/.test(reqs.get(P.requestId) || "")) failed.push(P.errorText + " " + (reqs.get(P.requestId) || ""));
    };
    const cdp = (method, params) => new Promise((ok, no) => {
      const id = ++seq; pending.set(id, { ok, no }); ws.send(JSON.stringify({ id, method, params: params || {} }));
      setTimeout(() => { if (pending.delete(id)) no(new Error("Zeitüberschreitung: " + method)); }, 25000);
    });
    await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("Log.enable").catch(() => {}); await cdp("Network.enable");
    await cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp("Page.navigate", { url });
    for (let i = 0; i < 200 && !loaded; i++) await wait(100);
    await wait(2500);
    let info = { text: 0, vis: 0, sample: "", overlay: "" };
    try { info = await cdpEval(cdp, PAGE_INFO_JS); } catch (e) { errors.push("Seite konnte nicht ausgewertet werden: " + e.message); }
    const capture = async (sm) => {
      const r = await cdp("Page.captureScreenshot", sm ? { format: "png", clip: { x: 0, y: 0, width: 1280, height: 800, scale: 0.125 } } : { format: "jpeg", quality: 70 });
      return r && r.data ? { media_type: sm ? "image/png" : "image/jpeg", data: r.data } : null;
    };
    const image = await capture(false).catch(() => null);
    let play = null;
    if ((Array.isArray(opts.steps) && opts.steps.length) || (opts.keys !== false && (info.game || (Array.isArray(opts.keys) && opts.keys.length)))) {
      play = await playTest(cdp, { capture, steps: opts.steps, keys: opts.keys }).catch((e) => ({ error: e.message || String(e) }));
    }
    return Object.assign({ ok: true, browser: path.basename(bin), errors: [...new Set(errors)], failed: [...new Set(failed)], image, play }, info);
  } catch {
    return null;
  } finally {
    try { if (ws) ws.close(); } catch { /* egal */ }
    killProc(proc);
    setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* egal */ } }, 1500);
  }
}
/** Browser-Ergebnis in Prüfzeilen übersetzen. r = { text, vis, errors, failed?, overlay?, sample } */
function renderVerdict(r) {
  const lines = []; let fail = 0;
  const blank = r.text < 3 && r.vis < 1;
  if (r.overlay) { fail++; lines.push("✗ Fehler-Overlay des Dev-Servers sichtbar: " + r.overlay.slice(0, 800)); }
  if (blank) { fail++; lines.push("✗ WEISSE SEITE: Im Browser erscheint kein Inhalt (kein Text, keine Bilder/Elemente)." + (r.errors.length ? " Ursache steht wahrscheinlich in den Konsolenfehlern unten." : " Prüfe, ob das Skript den Inhalt wirklich ins richtige Element (#root/#app) rendert und ob alle Dateien laden.")); }
  else lines.push("✓ Im Browser sichtbar: " + r.text + " Zeichen Text" + (r.vis ? ", " + r.vis + " Bilder/Bedienelemente" : "") + (r.sample ? " – „" + r.sample.slice(0, 140) + "“" : ""));
  if (r.fields && !r.game && !r.play) lines.push("⚠ " + r.fields + (r.fields === 1 ? " Eingabefeld wurde" : " Eingabefelder wurden") + " noch nicht ausprobiert. Bediene die Seite wie ein Nutzer: check mit \"steps\", z. B. [{\"fill\":\"…\"},{\"key\":\"enter\"},{\"see\":\"erwarteter Text\"}].");
  const errs = [...new Set(r.errors)];
  if (errs.length) { fail++; lines.push("✗ Konsolenfehler (" + errs.length + "):\n" + errs.slice(0, 12).map((e) => "    " + e.slice(0, 400)).join("\n")); }
  else lines.push("✓ Keine Konsolenfehler");
  if (r.failed && r.failed.length) { fail++; lines.push("✗ Nicht geladene Dateien:\n" + r.failed.slice(0, 12).map((e) => "    " + e).join("\n")); }
  // Durchgespielt (Start-Knopf, Tasten, Maus): sieht das Spiel selbst richtig aus – nicht nur der Startbildschirm?
  const play = r.play;
  if (play && play.error) lines.push("ℹ Spiel-Test nicht möglich: " + play.error);
  if (play && !play.error) {
    if (play.log && play.log.length) lines.push("ℹ Ablauf-Test: " + play.log.join(" → "));
    // Ein Schritt aus "steps" lief ins Leere: Dann ist auch nichts getestet, egal wie die Bilder aussehen.
    const missed = (play.log || []).filter((x) => /^✗/.test(x));
    if (!missed.length && !r.game && play.log.some((x) => /getippt/.test(x)) && !play.log.some((x) => /zu sehen/.test(x))) { fail++; lines.push("✗ Du hast getippt, aber nicht geprüft, was herauskommt. Häng nach jeder Eingabe {\"see\":\"erwartetes Ergebnis\"} an und rechne es vorher selbst aus."); }
    if (missed.length) { fail++; lines.push("✗ Dein Ablauf hat nicht funktioniert (" + [...new Set(missed)].map((x) => x.slice(2)).join("; ") + "). " + (missed.some((x) => /Erwartet/.test(x)) ? "Beim Bedienen kam nicht heraus, was du erwartet hast: Stimmt die Seite nicht, behebe sie; war die Erwartung falsch, korrigiere den Ablauf." : "Die Bilder danach zeigen deshalb nicht, was du testen wolltest. Nimm die sichtbare Beschriftung des Knopfes oder Koordinaten und prüfe erneut.")); }
    (play.shots || []).forEach((s, i) => {
      const st = s.stats;
      if (!st) return;
      const dark = st.lum < 18, light = st.lum > 240;
      if (st.uniform >= 0.93 && !r.game) lines.push("ℹ Bild " + (i + 2) + " „" + s.label + "“ besteht zu " + Math.round(st.uniform * 100) + " % aus einer Farbe. Bei einer schlichten Seite ist das in Ordnung – sieh nach, ob sie gestaltet ist oder nur nacktes HTML.");
      else if (st.uniform >= 0.93) { fail++; lines.push("✗ Bild " + (i + 2) + " „" + s.label + "“ ist fast komplett einfarbig (" + Math.round(st.uniform * 100) + " % " + (dark ? "schwarz" : light ? "weiß" : st.color) + "). Dort wird nichts gezeichnet – Welt, Kamera, Licht, Render-Schleife oder Spielstart prüfen. Ein Spiel ist erst fertig, wenn man im Spiel wirklich etwas sieht."); }
      else if (st.colors < 6) lines.push("⚠ Bild " + (i + 2) + " „" + s.label + "“ zeigt kaum etwas (" + st.colors + " Farben) – sieh dir den Screenshot genau an.");
      else lines.push("✓ Bild " + (i + 2) + " „" + s.label + "“ zeigt Inhalt (" + st.colors + " Farbtöne, " + Math.round(st.uniform * 100) + " % Hauptfarbe).");
    });
    if (play.evals && play.evals.length) lines.push("ℹ Werte aus dem Spiel:\n" + play.evals.map((e) => "    " + e).join("\n"));
    if (play.input && !r.input) r.input = play.input;
    lines.push("ℹ Screenshots anbei: 1) Seite nach dem Laden" + (play.shots || []).map((s, i) => ", " + (i + 2) + ") " + s.label).join("") + ". Prüfe JEDEN: Ist alles da, was der Nutzer verlangt hat?");
  }
  // Tastatur-Test (Spiele/Canvas): ändert sich das Bild durch Eingaben wirklich?
  if (r.input) {
    const pct = (x) => (Math.round(x * 1000) / 10).toLocaleString("de-DE") + " %";
    const keys = r.input.keys || "Pfeiltasten + Leertaste";
    if (r.input.error) lines.push("ℹ Tastatur-Test nicht möglich: " + r.input.error);
    else if (r.input.moved >= 0.004 && r.input.moved > r.input.idle * 1.5 + 0.002) lines.push("✓ Tastatur-Test (" + keys + "): Das Bild reagiert – " + pct(r.input.moved) + " der Pixel haben sich durch die Eingaben verändert (ohne Eingabe " + pct(r.input.idle) + ").");
    else if (r.input.idle >= 0.02) lines.push("⚠ Tastatur-Test (" + keys + "): Das Bild bewegt sich auch OHNE Eingaben (" + pct(r.input.idle) + ") – ob die Steuerung wirkt, ist so nicht sicher zu sagen. Sieh dir den Screenshot nach den Eingaben genau an.");
    else if (!r.game) lines.push("ℹ Tasten (" + keys + "): Das Bild blieb fast gleich (" + pct(r.input.moved) + "). Ob etwas passiert ist, zeigt {\"see\":\"…\"}.");
    else { fail++; lines.push("✗ Tastatur-Test (" + keys + "): Das Bild hat sich durch die Eingaben NICHT verändert (" + pct(r.input.moved) + "). Die Steuerung funktioniert vermutlich nicht – prüfe die Tasten-Abfrage (keydown/keyup auf window), ob die Spiel-Schleife läuft und ob der Spieler gezeichnet wird." + (r.input.needsClick ? " (Es gibt einen Start-Knopf/-Bildschirm – der Test hat einmal in die Mitte geklickt.)" : "")); }
    if (!play) lines.push("ℹ Der Screenshot zeigt den Stand NACH dem Tastatur-Test.");
  }
  return { lines, fail };
}

