// Skills: Fachanleitungen, die Mythos nur lädt, wenn eine Aufgabe sie braucht. So bleibt die Grundanleitung kurz
// und jeder Schritt schneller. Eine Quelle für alle Clients:
// - Mythos Code und CLI bekommen die Liste beim Paketieren (tools.js, Platzhalter SKILLS) und laden sie lokal.
// - Website und iPhone: die Server-Funktion chat wählt passende Pakete aus craftKnowledge.ts und meldet sie als Schritt.
// Neuer Skill: hier (Arbeiten am PC) oder als Paket in craftKnowledge.ts (Fachwissen für alle) ergänzen.
import { CRAFT_PACKS } from "./craftKnowledge.ts";

export type Skill = {
  id: string; name: string;
  /** Ein Halbsatz für die Liste, die das Modell immer sieht. */
  when: string;
  test: RegExp;
  /** Gewicht beim automatischen Auswählen: speziell hoch, allgemein niedrig. */
  weight: number;
  /** Fachwissen, das auch der Server kennt. */
  text: string;
  /** Zusatz nur für Mythos Code und CLI (Werkzeuge am PC). */
  pc?: string;
};

const COMPUTER = `## Skill: Computer bedienen (Programme öffnen, Dateien finden)
ÖFFNEN/STARTEN ≠ BAUEN: „öffne/starte/mach auf <Programm/Spiel/Datei>“ heißt: das VORHANDENE Programm finden und starten – nie Code schreiben oder ein Projekt umbauen.
Programm finden (Windows, mit einem Teil des Namens, in dieser Reihenfolge, beim ersten Treffer aufhören):
1. Startmenü-Apps: powershell -NoProfile -Command "Get-StartApps | Where-Object Name -like '*name*'" – starten mit Start-Process ('shell:AppsFolder\\' + AppID).
2. Verknüpfungen: dir /s /b "%APPDATA%\\Microsoft\\Windows\\Start Menu\\*name*.lnk", dann "%PROGRAMDATA%\\Microsoft\\Windows\\Start Menu", dann Desktop.
3. Programme: where /r "%LOCALAPPDATA%\\Programs" *name*.exe, dann "%PROGRAMFILES%".
Starten mit start "" "<voller Pfad>" und kurz melden („✓ Mythos Launcher gestartet“). Nichts gefunden: sagen, wo du gesucht hast, und nach dem Ort fragen.
Dateien auf dem PC finden, ohne minutenlang zu warten:
- Vom Wahrscheinlichen zum Seltenen: Desktop, Downloads, Dokumente, Bilder, OneDrive – erst danach weitere Ordner. Nie zuerst das ganze Laufwerk C:\\ rekursiv.
- Schneller Überblick: powershell -NoProfile -Command "Get-ChildItem -LiteralPath 'C:\\' -Directory -Force | Select-Object Name,LastWriteTime".
- Suche mit Muster und Grenze: Get-ChildItem -Path $HOME -Filter '*rechnung*.pdf' -Recurse -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 20 FullName,LastWriteTime,Length.
- AppData, node_modules, Windows und Program Files auslassen, außer es geht genau darum.
- Speicherfresser: Größen je Unterordner summieren und die größten 15 zeigen.
Aufräumen, Verschieben, Umbenennen: erst die Liste zeigen, was passieren soll. Löschen nur auf ausdrücklichen Wunsch und dann in den Papierkorb.`;

const WEBSITES = `## Skill: Webseiten starten (gegen weiße Seiten und „Cannot GET /“)
- Ohne Framework: index.html direkt im Projektordner, CSS/JS daneben mit relativen Pfaden (./style.css, ./script.js), normales <script src> ohne import von npm-Paketen. Starten mit serve. Kein Express, kein Build.
- React/Vue/Svelte/TypeScript: als Vite-Projekt (package.json mit vite, index.html im Projektroot mit <script type="module" src="/src/main.tsx">, <div id="root">), dann run "npm install", dann start "npm run dev". Eine index.html, die .tsx/.ts/.jsx lädt, NIE direkt öffnen oder mit serve ausliefern – das ergibt eine weiße Seite. Fertiger Build: run "npm run build", dann serve "dist".
- Eigener Node-Server (Express o. Ä.): MUSS „/“ beantworten – app.use(express.static(path.join(__dirname, "public"))) mit public/index.html, oder app.get("/", …). Port = process.env.PORT || 3000, beim Start die volle Adresse ausgeben.
- Weiße Seite heißt fast immer: JavaScript-Fehler, eine Datei lädt nicht (404) oder falscher Pfad. check zeigt Konsolenfehler und fehlende Dateien – behebe die Ursache.`;

const EXE = `## Skill: EXE und Installer bauen
Du baust die Datei selbst und lieferst sie mit vollem Pfad – keine Anleitung. Fehlt ein Programm, installiere es.
- Python: run "pip install pyinstaller", dann run "pyinstaller --onefile --noconfirm main.py" → dist\\main.exe. Mit Fenster zusätzlich --windowed, mit Symbol --icon icon.ico, Dateien mit --add-data "ordner;ordner".
- Node-Skript: run "npx --yes @yao-pkg/pkg . --targets node18-win-x64 --output dist/app.exe".
- Electron: run "npx --yes electron-builder --win portable" (Installer: --win nsis).
- C#: run "dotnet publish -c Release -r win-x64 --self-contained -p:PublishSingleFile=true".
Danach prüfen: Die Datei existiert (ls), startet und zeigt keine Fehlermeldung. Hinweis für den Nutzer: Windows warnt bei unsignierten EXE-Dateien („Weitere Informationen“ → „Trotzdem ausführen“).`;

const PUBLISH = `## Skill: Online stellen
Werkzeug: <tool>{"name":"publish","path":"MeinSpiel","slug":"mein-spiel","title":"Mein Spiel"}</tool> bündelt den Ordner (index.html + CSS/JS/Bilder) und veröffentlicht ihn unter <Website>/build/<slug>.
- „Veröffentlichen/publishen/online stellen“ heißt immer dieses Werkzeug, nie nur eine ZIP-Datei. Gleicher slug = Update.
- Vorher: check „ERGEBNIS: ✓“, alle Pfade relativ. Vite-Projekte erst bauen und den Ordner dist veröffentlichen.
- Speichert die App Daten oder nutzt sie KI, vorher das Werkzeug cloud verbinden.
- Der echte Link steht im Ergebnis. Ohne Link ist nichts online – dann ehrlich sagen, woran es liegt.`;

const GIT = `## Skill: Git und GitHub
- Erst ansehen: git status, git diff --stat, git log --oneline -5. Fremde, nicht gespeicherte Änderungen nie überschreiben (kein reset --hard, clean -fd oder push --force ohne ausdrücklichen Wunsch).
- Commit: nur zusammengehörige Dateien, Nachricht im Stil des Projekts (was und warum). Keine Schlüssel, .env oder node_modules.
- Branch: auf main/master erst einen Branch anlegen, außer der Nutzer will direkt darauf arbeiten.
- Konflikte: beide Seiten lesen und verstehen, zusammenführen, danach Build und Tests.
- Repo des Nutzers auf GitHub: Werkzeug github. do clone (repo „name/repo“) legt es als Unterordner an, dort arbeiten, prüfen, dann do push (path, message), auf Wunsch do pr (title). Den Zugang verwaltet Mythos (/github); frag nie nach dem Token und schreib ihn nirgends hin.
- Pull Request: mit gh pr create, falls gh da ist, sonst den Link aus der push-Ausgabe nennen.
- Push abgelehnt: git fetch, die fremden Commits ansehen, dann zusammenführen – nicht erzwingen.`;

const DEBUG = `## Skill: Fehler finden
1. Nachstellen: genau den Befehl oder Klick ausführen, der den Fehler zeigt, und die vollständige Meldung lesen (Datei + Zeile).
2. Eingrenzen: Stelle mit read ansehen, Aufrufer mit search finden, letzte Änderungen mit git diff/log. Halbieren statt raten.
3. EINE Vermutung aufschreiben und mit einem kleinen Versuch prüfen (Ausgabe, Mini-Skript, Test).
4. Ursache beheben, nicht das Symptom. Kein leeres catch, keine abgeschwächten Tests.
5. Denselben Befehl erneut ausführen, dann verwandte Fälle prüfen. Hilfsausgaben wieder entfernen.
Zweimal derselbe Ansatz ohne Erfolg: Annahme verwerfen, Fehlermeldung per websearch suchen, anderen Weg nehmen.
Dem Nutzer in 2 Sätzen sagen: Was war die Ursache, was ist jetzt anders.`;

const INSTALL = `## Skill: Programme und Werkzeuge installieren
- Erst prüfen, ob es da ist: where <name>, <name> --version.
- Windows: winget install --id <Id> -e --accept-package-agreements --accept-source-agreements (Id mit winget search). Pakete: npm install, pip install (besser: python -m venv .venv).
- Neuer Pfad gilt erst in neuen Fenstern: danach mit vollem Pfad aufrufen, z. B. "%PROGRAMFILES%\\nodejs\\node.exe".
- Nur offizielle Quellen (winget, npm, PyPI, Herstellerseite). Braucht die Installation Administratorrechte, vorher sagen, dass gleich eine Windows-Abfrage kommt.
- Zum Schluss mit --version oder einem Start beweisen, dass es läuft.`;

const DOCS = `## Skill: Word, Excel, PowerPoint und PDF
Erzeuge echte Dateien mit Python und prüfe sie, statt nur Text zu liefern.
- Word (.docx): python-docx – Formatvorlagen (Heading 1/2, List Bullet) statt fetter Absätze, Ränder 2,5 cm, eine Schrift, Seitenzahlen, Tabellen mit Kopfzeile.
- Excel (.xlsx): openpyxl – echte Formeln (=SUMME als =SUM), Zahlen- und Datumsformate, fixierte Kopfzeile, Spaltenbreiten, bei Bedarf Diagramm. Bestehende Dateien laden und ändern, nicht neu bauen.
- PowerPoint (.pptx): python-pptx, 16:9 – eine Aussage je Folie als Titel, höchstens 4 Punkte, große Schrift, Bilder oder Diagramme statt Textwänden, Quellen am Ende.
- PDF: aus HTML mit Chrome/Edge (msedge --headless --print-to-pdf=datei.pdf seite.html) oder reportlab. Lesen mit pypdf, Zusammenfügen und Teilen ebenso.
- Schulreferat: Titel, Gliederung, 5–8 Inhaltsfolien, Fazit, Quellen; dazu Stichpunkte zum Vortragen. Fakten vorher mit websearch prüfen.
Prüfen: Datei wieder öffnen, Absätze/Folien/Blätter zählen, nichts abgeschnitten. Vollen Pfad nennen.`;

const MAKE_SKILL = `## Skill: Eigene Skills anlegen
Ein Skill ist ein Ordner mit SKILL.md: im Projekt .mythos/skills/<name>/SKILL.md, für alle Projekte im Benutzerordner unter .mythos/skills/<name>/SKILL.md. Skills aus .claude/skills, .codex/skills und .agents/skills werden auch gelesen.
Aufbau:
---
name: Kurzer Name
description: Wann dieser Skill gebraucht wird – mit den Wörtern, die der Nutzer benutzt.
---
Danach die Anleitung: Ziel, Schritte mit genauen Befehlen und Pfaden, Regeln, wie man das Ergebnis prüft. Höchstens etwa 150 Zeilen; Vorlagen als eigene Dateien daneben und im Text nennen.
Schreib nur hinein, was sich in der Arbeit bewährt hat, keine Passwörter oder Schlüssel. Der Skill ist ab der nächsten Nachricht da (/skills zeigt alle).`;

const GAME_PC = `SPIELE AM PC: Leg die HTML-Datei mit write an (nicht in den Chat schreiben) und binde <script src="mythos-spiel.js"></script> ein – Mythos Code legt die Engine von selbst daneben, du schreibst sie nie. Danach check: Es drückt Start und spielt. Fertig ist es erst, wenn man es IM SPIEL sieht und alles drin ist, was der Nutzer genannt hat. Nur wenn er ausdrücklich etwas anderes will (Python, Unity, eigenes Projekt mit anderer Technik) oder das Projekt schon eine andere Engine nutzt, arbeitest du ohne sie.`;

const FILM_PC = `FILME AM PC: Leg die HTML-Datei mit write an (nicht in den Chat schreiben) und binde <script src="mythos-film.js"></script> ein – Mythos Code legt die Engine von selbst daneben, du schreibst sie nie. Danach check und die Bilder ansehen. Sag am Ende: Datei öffnen, Knopf „Als Video“ speichert sie als MP4.`;

const SITE_PC = `WEBSITES AM PC: Leg index.html mit write an (nicht in den Chat schreiben) und binde <script src="mythos-web.js"></script> ein – Mythos Code legt den Baukasten von selbst daneben, du schreibst ihn nie. Danach check: Es meldet leere Blöcke, tote Links und Fehler. Gibt es im Ordner schon ein Projekt mit eigener Technik (package.json, React, PHP …) oder will der Nutzer ausdrücklich eine andere, arbeitest du damit und ohne Baukasten.
Backend: publish stellt die Seite online, Bestellungen, Termine und Anfragen landen dann privat unter „Verwaltung“. Die Schritte mit Supabase oder Stripe gelten nur, wenn dieser Connector unter CONNECTOREN als verbunden steht. Wäre er für die Seite nützlich (Login, Daten auf mehreren Geräten, echte Zahlungen) und ist nicht verbunden: am Ende ein Satz, dass der Nutzer ihn mit /connectoren verbinden kann und du ihn dann einrichtest.`;

const THREE_PC = `3D: Ein 3D-Wunsch ist NIE ein einzelner Würfel. Three.js mit importmap (three@0.169.0), 25–60 Teile in Gruppen, passende Materialien, Umgebungslicht, Schatten, Nebel und Bewegung. Danach mit check ansehen.`;

/** Angaben zu den Wissenspaketen aus craftKnowledge.ts: wann, wie wichtig, Zusatz für den PC. */
const CRAFT_META: Record<string, { name: string; when: string; weight: number; pc?: string }> = {
  saas: { name: "SaaS-Animationen", when: "Werbe-, Produkt- und TikTok-Animationen", weight: 3 },
  game2d: { name: "2D-Spiele", when: "Jump’n’Run, Plattformer, Arcade", weight: 3, pc: GAME_PC },
  game: { name: "Spiele", when: "jedes Spiel: Steuerung, Level, Game Feel", weight: 2.5, pc: GAME_PC },
  design: { name: "Design", when: "Oberflächen, die nicht nach KI aussehen", weight: 1.2 },
  "3d": { name: "3D", when: "Three.js, 3D-Szenen, Fahrzeuge, Welten", weight: 2, pc: THREE_PC },
  bbmodel: { name: "Blockbench", when: ".bbmodel, Minecraft-3D-Modelle", weight: 3 },
  skin: { name: "Minecraft-Skins", when: "Skins und Figuren-Animationen", weight: 2 },
  graphics: { name: "Grafiken", when: "Logos, Icons, SVG, Texturen", weight: 1.2 },
  web: { name: "Webseiten bauen", when: "HTML/CSS/JS-Seiten", weight: 0.6 },
  packs: { name: "Resource Packs", when: "Datapacks, Texturen, Shader", weight: 3 },
  app: { name: "Apps", when: "kleine Web-Apps: Rechner, Planer, Quiz", weight: 1 },
  plugin: { name: "Minecraft-Plugins", when: "Paper/Spigot-Plugins, Fabric/Forge-Mods", weight: 2 },
  fullstack: { name: "Backend", when: "Server, Datenbank, Login, APIs", weight: 1.2 },
  pydata: { name: "Python und Daten", when: "Skripte, CSV/Excel-Auswertung, Automatisierung", weight: 1.2 },
  clitool: { name: "Bots", when: "Discord-/Telegram-Bots, CLI-Tools, Webhooks", weight: 1.5 },
  code: { name: "Programmieren", when: "sauberer Code in jeder Sprache", weight: 0.5 },
};

/** Skills für Arbeiten am PC (nur Mythos Code und CLI). */
const BLENDER = `## Skill: Blender (Connector „Blender“)
Steht „Blender“ unter DEINE CONNECTOREN als verbunden, arbeitest du LIVE im offenen Blender des Nutzers – keine .py-Datei schreiben, die er selbst ausführen soll. Ist Blender zu, öffnet Mythos es beim ersten Werkzeug von selbst.
Nicht verbunden? Sag genau: Unter „+“ → „Connector hinzufügen“ → Blender → „Verbinden“ (Kommandozeile: /connectoren blender). Mythos richtet alles ein, danach muss Blender nur laufen.
Ablauf:
1. get_scene_info – was ist schon da? Fremde Objekte nie löschen, ohne zu fragen; der Standard-Würfel darf weg, wenn nur Würfel, Kamera und Licht da sind.
2. execute_blender_code mit bpy, in kleinen Schritten: ein Bauteil pro Aufruf, jedes Objekt sinnvoll benannt, am Ende print() mit dem Ergebnis. So bleibt ein Fehler klein.
3. look nach jedem größeren Schritt: args {"mode":"angles","shading":"material"} zeigt mehrere Seiten; {"mode":"camera"} zeigt das fertige Bild. Sieh das Bild wirklich an: Schwebt etwas? Fehlt etwas? Stimmen die Größen? Dann beheben.
4. Fertig heißt: Materialien, Licht, Kamera, saubere Proportionen in echten Metern, weiche Kanten (Bevel-Modifier + weiches Schattieren). Nicht nur graue Grundformen.
Sicherheitsmodus: Skripte dürfen nur bpy, bmesh, mathutils und reine Python-Module (math, random …) nutzen. Verboten sind os, subprocess, open(), Internet, lambda, class, dir(), Treiber und Handler. Eigene Funktionen mit def sind erlaubt, aber nie eine Funktion als Parameter, in einer Variablen oder einem Dict weitergeben: bpy.ops.… immer direkt aufrufen. Meldet das Werkzeug „Rejected by safe mode“, wurde NICHTS ausgeführt – Skript umschreiben und neu senden. Speichern, Rendern und Export über bpy.ops gehen (bpy.ops.wm.save_as_mainfile, export_scene.gltf, render.render mit write_still=True), immer mit vollem Pfad.
Vor großen Umbauten einer bestehenden Datei: zuerst unter neuem Namen speichern.
search_assets/import_asset holen fertige Modelle und Texturen (polyhaven ist frei). generate_3d, generate_image, generate_video und render_cloud können Geld kosten: nur nutzen, wenn der Nutzer es ausdrücklich will.
Damit Skripte auf jedem Blender laufen (auch auf Deutsch):
- Nodes nach type suchen, nie nach Namen – die sind übersetzt: next(n for n in nodes if n.type == "BSDF_PRINCIPLED").
- Eevee heißt BLENDER_EEVEE, nur in 4.2 bis 4.x BLENDER_EEVEE_NEXT. Bei Principled BSDF: „Emission Color“, „Specular IOR Level“, „Transmission Weight“.
- Lieber bpy.data und Objekt-Eigenschaften als bpy.ops; Animationen mit obj.keyframe_insert. Nach Edit-Modus immer zurück in OBJECT.
- Bei einem Attribut-Fehler die echten Namen ausgeben lassen, statt zu raten: print([p.identifier for p in obj.bl_rna.properties]), bei Nodes print([s.name for s in n.inputs]).`;

/** Dasselbe für Chat und App: alles in einer HTML-Datei, Training im Browser. */
const OWN_AI_WEB = `EIGENE KI (ohne PC-Zugriff): eine HTML-Datei, die im Browser wirklich trainiert – keine Wortliste, keine fremde KI-API. Daten: mindestens 80 abwechslungsreiche Beispiele je Klasse, dazu 15 frei geschriebene Testsätze je Klasse, die nie im Training vorkommen. Text: Wort- und Zeichen-n-Gramme (3–5) mit TF-IDF und Softmax-Regression (Gradientenabstieg, L2) in reinem JavaScript. Training beim Laden mit Fortschritt, danach Testgenauigkeit und Verwechslungstabelle anzeigen, ausgerechnet, nie hingeschrieben. Ergebnis mit Balken je Klasse; bei unbekannten Wörtern oder knappem Ergebnis „unsicher“. Sag ehrlich, dass mehr Daten sie besser machen und dass Mythos Code am PC größere Modelle trainieren kann.`;

/** Eigene kleine KI: Klassifikator, Bilderkennung, Vorhersage, Mini-Sprachmodell. */
const OWN_AI = `## Skill: Eigene KI bauen und trainieren
Gemeint ist ein Modell, das wirklich aus Daten lernt. Wortlisten, if-Regeln oder eine fremde KI-API sind keine selbst trainierte KI.
1. Klären, was rein- und rausgeht: Text → Klasse, Bild → Klasse, Zahlen → Zahl, Text → Text.
2. Daten sind das Wichtigste. Ein Dutzend Beispiele reicht nie: Text mindestens 200 verschiedene Sätze je Klasse, Bilder mindestens 500 je Klasse (oder ein freier Datensatz). Selbst geschriebene Daten abwechslungsreich machen: lange und kurze Sätze, Alltag, Umgangssprache, Verneinung („nicht schlecht“, „gar nicht gut“), Mischfälle, viele Themen je Klasse. Satzbausteine kombinieren ist erlaubt, aber nur fürs Training. Daten in eine eigene Datei, doppelte Sätze entfernen.
3. Ehrlich messen: Der Testsatz besteht aus frei geschriebenen Beispielen (mindestens 30 je Klasse), die weder wörtlich noch als Baustein im Training vorkommen. Er wird VOR dem Training festgelegt und nie zum Verbessern benutzt; dafür gibt es einen Validierungsteil. Jede Zahl wird vom Skript berechnet, nie hingeschrieben: Das Skript lädt den Testsatz, rechnet und druckt. Sätze kopieren („* 40“) sind keine Daten. Ausgeben: Genauigkeit im Training und im Test, Verwechslungstabelle, Vergleich mit Raten, 10 falsch erkannte Beispiele.
4. Modell, klein anfangen: Text → Wort- und Zeichen-n-Gramme (Zeichen 3–5 verkraften unbekannte und gebeugte Wörter) mit TF-IDF und logistischer Regression. Bilder → kleines CNN. Zahlen → Gradient Boosting. Python mit scikit-learn/PyTorch, wenn vorhanden oder installierbar; sonst numpy oder reines JavaScript (Softmax-Regression sind 40 Zeilen).
5. Ist der Test schlecht, ansehen WAS falsch ist, passende Trainingsdaten ergänzen, neu trainieren, mit neuen Testbeispielen messen. Liegt Training bei 99 % und Test weit darunter, hat es auswendig gelernt: mehr Vielfalt, mehr Regularisierung.
6. In die Webseite: Gewichte und Wortschatz als modell.json (gerundet, unwichtige Merkmale weglassen, unter 3 MB) speichern und im Browser mit GENAU derselben Zerlegung rechnen. Beweisen: dieselben 20 Sätze in Python und im Browser müssen dieselbe Klasse und fast dieselbe Wahrscheinlichkeit ergeben. Lokal über serve, nicht per Doppelklick.
7. Sicherheit anzeigen: Softmax-Wahrscheinlichkeit je Klasse als Balken. Kennt das Modell fast nichts aus der Eingabe oder liegt alles dicht beieinander, „unsicher“ sagen statt zu raten.
8. Chat-KI „wie ChatGPT“: Ein eigenes Mini-GPT (ein paar Millionen Parameter, PyTorch) lernt Stil und Wortfolgen, aber kein Weltwissen. Sag das vorher ehrlich. Für einen brauchbaren Assistenten ein offenes Modell feinabstimmen (LoRA, braucht eine Grafikkarte) oder die KI der Mythos Cloud mit eigenem Wissen verbinden.
Liefern: Trainingsskript, Daten, Modell, Webseite, README mit der gemessenen Genauigkeit. In der Antwort die Testzahl nennen, nicht die Trainingszahl.`;

const PC_SKILLS: Skill[] = [
  { id: "ki", name: "Eigene KI", when: "eigenes Modell trainieren: Text, Bilder, Vorhersagen", weight: 5, text: OWN_AI_WEB, pc: OWN_AI,
    test: /(?<!\p{L})(?:eigene|selbst ?trainierte|selbstlernende|kleine)[rsn]?\s+(?:\p{L}+\s+){0,2}ki(?!\p{L}|-gegner)|(?<!\p{L})(?:ki|modell|netz|klassifikator)\p{L}*\s.{0,40}(?:trainier|anlern)|(?:trainier|anlern)\p{L}*\s.{0,40}(?<!\p{L})(?:ki|modell|netz)|neuronal\p{L}* netz|(?<!\p{L})trainier\p{L}*\s+(?:mir\s+)?(?:ein\p{L}*|das|mein\p{L}*|die)\s+(?:\p{L}+\s+){0,2}(?:modell|ki|netz)|machine ?learning|maschinelles lernen|deep ?learning|mini-?gpt|(?<!\p{L})(?:bau|programmier|entwickl|erstell|mach)\p{L}*\s+(?:mir\s+)?(?:eine|ne)\s+ki(?!\p{L}|-)|train (?:a|my|your) (?:own )?(?:model|ai|neural)/iu },
  { id: "blender", name: "Blender", when: "3D direkt im offenen Blender bauen, rendern, exportieren", weight: 4, text: "", pc: BLENDER, test: /blender|(?<!\p{L})bpy(?!\p{L})/iu },
  { id: "site", name: "Websites und Web-Apps", when: "neue Website, Shop, Buchung, Verwaltung, Planer, Dashboard", weight: 4, text: "", pc: SITE_PC, test: /mythos-web\.js/iu },
  { id: "film", name: "Filme und Animationen", when: "Video, Animation, Countdown, Videogruß als MP4", weight: 4, text: "", pc: FILM_PC, test: /mythos-film\.js/iu },
  { id: "computer", name: "Computer", when: "Programme öffnen, Dateien auf dem PC finden, aufräumen", weight: 3, text: "", pc: COMPUTER,
    test: /(?<!\p{L})(?:öffne|starte|mach (?:mal )?.{0,40} auf(?!\p{L})|führ .{0,40} aus(?!\p{L}))|wo (?:ist|liegt|finde ich)|festplatte|laufwerk|speicherplatz|(?<!\p{L})(?:c|d):\\|downloads|papierkorb|aufräum|desktop|auf meinem (?:pc|rechner|computer)/iu },
  { id: "webstart", name: "Webseiten starten", when: "Seite lokal starten, weiße Seite, „Cannot GET /“, Vite", weight: 1.5, text: "", pc: WEBSITES,
    test: /webseite|website|homepage|landing|html|vite|react|vue|svelte|express|weiße seite|cannot get|localhost|dev-?server|web-?app|browser-?spiel/iu },
  { id: "exe", name: "EXE bauen", when: "Programm, EXE oder Installer ausliefern", weight: 3, text: "", pc: EXE,
    test: /(?<!\p{L})\.?exe(?!\p{L})|installer|pyinstaller|electron|setup-?datei|ausführbar|desktop-?(?:app|programm)/iu },
  { id: "veroeffentlichen", name: "Online stellen", when: "Projekt veröffentlichen, Link bekommen", weight: 3, text: "", pc: PUBLISH,
    test: /veröffentlich|publish|online stell|stell .{0,40} online|deploy|hosten|ins internet|link zum teilen/iu },
  { id: "git", name: "Git", when: "Commit, Branch, Konflikte, Pull Request", weight: 2.5, text: "", pc: GIT, test: /(?<!\p{L})git(?:hub)?(?!\p{L})|commit|branch|pull ?request|(?<!\p{L})pr(?!\p{L})|merge|(?<!\p{L})push/iu },
  { id: "fehler", name: "Fehler finden", when: "Fehlermeldung, Absturz, „geht nicht“", weight: 2, text: "", pc: DEBUG,
    test: /fehler|bug|(?<!\p{L})error|exception|traceback|absturz|stürzt|crash|geht nicht|klappt nicht|funktioniert nicht|kaputt|behebe?|reparier|debug/iu },
  { id: "installieren", name: "Installieren", when: "Programme und Pakete einrichten", weight: 2.5, text: "", pc: INSTALL, test: /installier|einricht|winget|(?<!\p{L})setup(?!\p{L})|treiber/iu },
  { id: "dokumente", name: "Dokumente", when: "Word, Excel, PowerPoint, PDF, Referat", weight: 3, text: "", pc: DOCS,
    test: /(?<!\p{L})word(?!\p{L})|docx|excel|xlsx|powerpoint|pptx|präsentation|(?<!\p{L})pdf|referat|bewerbung|lebenslauf|handout/iu },
  { id: "skill-bauen", name: "Skills anlegen", when: "eigenen Skill schreiben oder ändern", weight: 3, text: "", pc: MAKE_SKILL, test: /(?<!\p{L})skills?(?!\p{L})/iu },
];

export const SKILLS: Skill[] = [
  ...PC_SKILLS,
  ...CRAFT_PACKS.map((p) => ({ id: p.id, test: p.test, text: p.text, ...(CRAFT_META[p.id] ?? { name: p.title, when: p.title, weight: 1 }) })),
];

/** Als JSON für Mythos Code und CLI (RegExp als Text). */
export const skillsJson = () => JSON.stringify(SKILLS.map(({ test, ...s }) => ({ ...s, re: test.source, flags: test.flags })));

/** Kurzer Name eines Wissenspakets für die Schritt-Anzeige („Skill gelesen: 3D“). */
export const skillName = (id: string, title: string) => CRAFT_META[id]?.name ?? title;
