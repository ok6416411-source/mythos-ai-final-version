// Arbeitsschritte überall gleich zeigen: Symbol, verständlicher Satz und Detail – plus das einfarbige Mythos-Logo.
// Gemeinsame Quelle für Mythos Code (Skript-Tag) und die Website (src/lib/steps.ts). Symbole: Lucide (ISC-Lizenz).
(function (root) {
  const ICONS = {
    pointer: '<path d="M5 3v15l4-3.6L11.7 21l3-1.3-2.6-5.9H18z"/>',
    terminal: '<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>',
    play: '<path d="M6 3v18l14-9z"/>',
    stop: '<rect width="14" height="14" x="5" y="5" rx="2"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
    flask: '<path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>',
    folder: '<path d="M10.7 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v4.1"/><path d="m21 21-1.9-1.9"/><circle cx="17" cy="17" r="3"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    list: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
    film: '<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 4"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 20h16"/>',
    upload: '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M4 20h16"/>',
    rocket: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    plug: '<path d="M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  };
  // Farbton je Art: Lesen blau, Schreiben gelb, Befehle grün, Prüfen violett, Netz türkis, Medien rosa.
  const TONE = { pointer: "amber", terminal: "green", play: "green", stop: "red", globe: "teal", link: "teal", cloud: "teal", rocket: "teal", sun: "amber", eye: "violet", flask: "violet", folder: "blue", file: "blue", book: "violet", search: "blue", pencil: "amber", film: "rose", image: "rose", music: "rose" };
  const VERBS = {
    search: "gesucht", find: "gesucht", query: "abgefragt", fetch: "gelesen", get: "gelesen", read: "gelesen", retrieve: "gelesen", view: "angesehen", list: "aufgelistet",
    create: "erstellt", generate: "erstellt", new: "erstellt", design: "gestaltet", add: "hinzugefügt", insert: "eingefügt", update: "geändert", edit: "bearbeitet", patch: "geändert", set: "gesetzt",
    delete: "gelöscht", remove: "entfernt", send: "gesendet", post: "veröffentlicht", publish: "veröffentlicht", run: "ausgeführt", execute: "ausgeführt", upload: "hochgeladen", download: "heruntergeladen",
    export: "exportiert", import: "importiert", move: "verschoben", copy: "kopiert", resize: "angepasst", comment: "kommentiert", merge: "zusammengeführt", transcribe: "abgeschrieben", speak: "vertont",
  };
  /** „Fish Audio“ + „search_voices“ → „In Fish Audio gesucht“ mit Detail „search voices“ (wie in der iPhone-App). */
  function connector(server, tool) {
    const words = String(tool || "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[_\-. ]+/).filter(Boolean);
    const verb = words.map((w) => (Object.prototype.hasOwnProperty.call(VERBS, w) ? VERBS[w] : "")).find(Boolean) || "genutzt";
    return { icon: "plug", tone: "", title: "In " + server + " " + verb, detail: words.join(" "), server: server, tool: String(tool || "") };
  }
  // Bezeichnungen aus toolLabel (auch in alten Chats gespeichert) → [Muster, Symbol, Satz].
  const RULES = [
    [/^run\s+([\s\S]+)$/, "terminal", "Befehl ausgeführt"],
    [/^startet im Hintergrund:\s*([\s\S]*)$/, "play", "Im Hintergrund gestartet"],
    [/^Webserver für\s*(.*)$/, "globe", "Webserver gestartet"],
    [/^prüft Seite\s*(.*)$/, "eye", "Seite angesehen"],
    [/^prüft Projekt\s*(.*)$/, "flask", "Projekt geprüft"],
    [/^Tests:\s*(.*)$/, "flask", "Tests ausgeführt"],
    [/^Logs\s*(.*)$/, "file", "Protokoll gelesen"],
    [/^stoppt\s*(.*)$/, "stop", "Gestoppt"],
    [/^Dateien finden:\s*(.*)$/, "folder", "Dateien gesucht"],
    [/^liest (\d+) Dateien:\s*(.*)$/, "file", "$1 Dateien gelesen"],
    [/^read\s+(.*)$/, "file", "Gelesen"],
    [/^ls\s*(.*)$/, "folder", "Ordner angesehen"],
    [/^search\s+([\s\S]*)$/, "search", "Im Code gesucht"],
    [/^edit\s+(.*)$/, "pencil", "Geändert"],
    [/^write\s+(.*)$/, "pencil", "Geschrieben"],
    [/^websearch\s+(.*)$/, "globe", "Im Internet gesucht"],
    [/^fetch\s+(.*)$/, "link", "Webseite gelesen"],
    [/^PC öffnet\s*(.*)$/, "play", "Programm geöffnet"], [/^PC klickt\s*(.*)$/, "pointer", "Geklickt"], [/^PC schreibt\s*(.*)$/, "pencil", "Eingegeben"], [/^PC\s*(.*)$/, "pointer", "Am PC gearbeitet"],
    [/^browser\s*(.*)$/, "globe", "Im Browser gearbeitet"],
    [/^publish\s*(.*)$/, "rocket", "Veröffentlicht"],
    [/^github clone\s*(.*)$/, "download", "Repo geklont"], [/^github push\s*(.*)$/, "upload", "Auf GitHub hochgeladen"], [/^github pr\s*(.*)$/, "upload", "Pull Request geöffnet"], [/^github \w+\s*(.*)$/, "search", "Auf GitHub nachgesehen"],
    [/^team\s*(.*)$/, "users", "Helfer gestartet"],
    [/^Aufgabenliste\s*(.*)$/, "list", "Aufgabenliste aktualisiert"],
    [/^Mythos Cloud verbinden:\s*(.*)$/, "cloud", "Mythos Cloud verbunden"],
    [/^Bild:\s*([\s\S]*)$/, "image", "Bild erstellt"],
    [/^Skill\s+(.+)$/, "book", "Skill gelesen"],
  ];
  // Freie Schritt-Texte (Server der Website): nur das passende Symbol, der Text bleibt.
  const GUESS = [
    [/wetter|regen|temperatur/i, "sun"], [/video|film/i, "film"], [/bild|foto|grafik|image/i, "image"], [/musik|song|audio|stimme/i, "music"],
    [/agent|helfer|team/i, "users"], [/prüf|test|kontroll/i, "flask"], [/internet|web|aktuell|news/i, "globe"], [/such|find/i, "search"],
    [/lies|lese|datei|dokument|zusammen/i, "file"], [/schreib|ändert|bearbeit/i, "pencil"], [/befehl|terminal|code/i, "terminal"], [/plan|aufgabe|schritt|anforderung/i, "list"], [/cloud|server/i, "cloud"],
  ];
  function describe(text) {
    const s = String(text == null ? "" : text).replace(/^[^\p{L}\p{N}/]+/u, "").trim();
    const plain = s.replace(/^\d{1,2}\s+/, ""); // Schritt eines Helfers: „2 run npm test“
    for (const [re, icon, title] of RULES) {
      const m = s.match(re) || plain.match(re);
      if (m) return { icon: icon, tone: TONE[icon] || "", title: title.replace("$1", m[1] || ""), detail: (m[m.length - 1] || "").trim() };
    }
    const c = s.match(/^([^/\n]{1,40}) \/ ([\w.-]+)$/) || s.match(/^([\w.-]+?)__([\w.-]+)$/);
    if (c) return connector(c[1], c[2]);
    const g = GUESS.find(([re]) => re.test(s)), icon = g ? g[1] : "wrench";
    return { icon: icon, tone: TONE[icon] || "", title: s, detail: "" };
  }
  // Mehrere Schritte als ein Satz („7 Dateien bearbeitet, 4 Befehle ausgeführt“): [Einzahl, Mehrzahl, läuft gerade].
  const COUNT = {
    pencil: ["Datei bearbeitet", "Dateien bearbeitet", "Bearbeitet"], file: ["Datei gelesen", "Dateien gelesen", "Liest"],
    terminal: ["Befehl ausgeführt", "Befehle ausgeführt", "Führt aus:"], book: ["Skill gelesen", "Skills gelesen", "Liest Skill:"],
  };
  const NOW = {
    play: "Startet im Hintergrund:", stop: "Stoppt", globe: "Sucht im Internet:", link: "Liest", eye: "Sieht sich die Seite an:", flask: "Prüft das Projekt", folder: "Sucht Dateien:",
    search: "Sucht im Code:", users: "Helfer arbeiten", list: "Aktualisiert die Aufgabenliste", cloud: "Verbindet Mythos Cloud", image: "Erstellt ein Bild:", rocket: "Veröffentlicht",
  };
  /** Zusammenfassung mehrerer Schritte in der Reihenfolge ihres ersten Auftretens. */
  function summarize(texts) {
    const infos = texts.map(describe), kinds = new Map();
    if (new Set(texts).size === 1) return { title: infos[0].title + (texts.length > 1 ? " " + texts.length + "×" : ""), detail: infos[0].server ? "" : infos[0].detail };
    infos.forEach((s) => {
      const key = COUNT[s.icon] ? s.icon : s.title, k = kinds.get(key) || { n: 0, seen: new Set(), title: s.title, icon: s.icon };
      const many = /^(\d+) Dateien gelesen$/.exec(s.title);
      if (many) k.n += +many[1];
      else if (key === "terminal" || !COUNT[key] || !k.seen.has(s.detail)) k.n++;
      k.seen.add(s.detail); kinds.set(key, k);
    });
    const parts = [...kinds].map(([key, k]) => (COUNT[key] ? k.n + " " + COUNT[key][k.n === 1 ? 0 : 1] : k.title.replace(/^I(?=[mn] )/, "i") + (k.n > 1 ? " " + k.n + "×" : "")));
    const more = parts.length - 4, title = parts.slice(0, 4).join(", ") + (more > 0 ? " und " + more + " weitere" : "");
    return { title: title.replace(/^i(?=[mn] )/, "I"), detail: "" };
  }
  /** Derselbe Schritt, solange er läuft: „Führt aus: npm run build“. */
  function running(text) {
    const s = describe(text);
    if (s.server) return { title: "Arbeitet in " + s.server + " …", detail: "" };
    const now = COUNT[s.icon] ? COUNT[s.icon][2] : NOW[s.icon];
    return now && s.title !== text ? { title: s.detail ? now : now.replace(/:$/, ""), detail: s.detail } : { title: s.title, detail: s.detail };
  }
  const iconSvg = (name) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.wrench) + "</svg>";
  /** Mythos-Logo einfarbig, aus zwölf Blättern (hintere = .b). Farbe und Bewegung kommen aus dem CSS (.mlogo). */
  const LOGO = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path class="p b" style="--i:0" d="M12 0.57C11.66 1.82 11.04 2.67 10.64 3.24 10.19 3.86 9.96 4.37 10.1 4.83 10.36 5.11 11.66 5.62 11.72 7.15 11.77 8.57 11.89 9.7 12 11.01 12.11 9.7 12.23 8.57 12.28 7.15 12.34 5.62 13.64 5.11 13.9 4.83 14.04 4.37 13.81 3.86 13.36 3.24 12.96 2.67 12.34 1.82 12 0.57z"/><path class="p" style="--i:1" d="M15.91 4.09C15.23 4.37 14.55 4.83 13.81 5.28 13.08 5.73 12.65 6.41 12.62 7.26 12.57 8.57 12.4 10.1 12.06 11.57 13.13 10.38 14.27 9.25 15.35 8.17 15.97 7.55 16.31 6.87 16.31 6.02 16.31 5.28 16.14 4.71 15.91 4.09z"/><path class="p" style="--i:2" d="M19.91 8.09C19.63 8.77 19.17 9.45 18.72 10.19 18.27 10.92 17.59 11.35 16.74 11.38 15.43 11.43 13.9 11.6 12.43 11.94 13.62 10.87 14.75 9.73 15.83 8.65 16.45 8.03 17.13 7.69 17.98 7.69 18.72 7.69 19.29 7.86 19.91 8.09z"/><path class="p b" style="--i:3" d="M23.43 12C22.18 11.66 21.33 11.04 20.76 10.64 20.14 10.19 19.63 9.96 19.17 10.1 18.89 10.36 18.38 11.66 16.85 11.72 15.43 11.77 14.3 11.89 12.99 12 14.3 12.11 15.43 12.23 16.85 12.28 18.38 12.34 18.89 13.64 19.17 13.9 19.63 14.04 20.14 13.81 20.76 13.36 21.33 12.96 22.18 12.34 23.43 12z"/><path class="p" style="--i:4" d="M19.91 15.91C19.63 15.23 19.17 14.55 18.72 13.81 18.27 13.08 17.59 12.65 16.74 12.62 15.43 12.57 13.9 12.4 12.43 12.06 13.62 13.13 14.75 14.27 15.83 15.35 16.45 15.97 17.13 16.31 17.98 16.31 18.72 16.31 19.29 16.14 19.91 15.91z"/><path class="p" style="--i:5" d="M15.91 19.91C15.23 19.63 14.55 19.17 13.81 18.72 13.08 18.27 12.65 17.59 12.62 16.74 12.57 15.43 12.4 13.9 12.06 12.43 13.13 13.62 14.27 14.75 15.35 15.83 15.97 16.45 16.31 17.13 16.31 17.98 16.31 18.72 16.14 19.29 15.91 19.91z"/><path class="p b" style="--i:6" d="M12 23.43C12.34 22.18 12.96 21.33 13.36 20.76 13.81 20.14 14.04 19.63 13.9 19.17 13.64 18.89 12.34 18.38 12.28 16.85 12.23 15.43 12.11 14.3 12 12.99 11.89 14.3 11.77 15.43 11.72 16.85 11.66 18.38 10.36 18.89 10.1 19.17 9.96 19.63 10.19 20.14 10.64 20.76 11.04 21.33 11.66 22.18 12 23.43z"/><path class="p" style="--i:7" d="M8.09 19.91C8.77 19.63 9.45 19.17 10.19 18.72 10.92 18.27 11.35 17.59 11.38 16.74 11.43 15.43 11.6 13.9 11.94 12.43 10.87 13.62 9.73 14.75 8.65 15.83 8.03 16.45 7.69 17.13 7.69 17.98 7.69 18.72 7.86 19.29 8.09 19.91z"/><path class="p" style="--i:8" d="M4.09 15.91C4.37 15.23 4.83 14.55 5.28 13.81 5.73 13.08 6.41 12.65 7.26 12.62 8.57 12.57 10.1 12.4 11.57 12.06 10.38 13.13 9.25 14.27 8.17 15.35 7.55 15.97 6.87 16.31 6.02 16.31 5.28 16.31 4.71 16.14 4.09 15.91z"/><path class="p b" style="--i:9" d="M0.57 12C1.82 12.34 2.67 12.96 3.24 13.36 3.86 13.81 4.37 14.04 4.83 13.9 5.11 13.64 5.62 12.34 7.15 12.28 8.57 12.23 9.7 12.11 11.01 12 9.7 11.89 8.57 11.77 7.15 11.72 5.62 11.66 5.11 10.36 4.83 10.1 4.37 9.96 3.86 10.19 3.24 10.64 2.67 11.04 1.82 11.66 0.57 12z"/><path class="p" style="--i:10" d="M4.09 8.09C4.37 8.77 4.83 9.45 5.28 10.19 5.73 10.92 6.41 11.35 7.26 11.38 8.57 11.43 10.1 11.6 11.57 11.94 10.38 10.87 9.25 9.73 8.17 8.65 7.55 8.03 6.87 7.69 6.02 7.69 5.28 7.69 4.71 7.86 4.09 8.09z"/><path class="p" style="--i:11" d="M8.09 4.09C8.77 4.37 9.45 4.83 10.19 5.28 10.92 5.73 11.35 6.41 11.38 7.26 11.43 8.57 11.6 10.1 11.94 11.57 10.87 10.38 9.73 9.25 8.65 8.17 8.03 7.55 7.69 6.87 7.69 6.02 7.69 5.28 7.86 4.71 8.09 4.09z"/></svg>';
  // ---------- Die Blüte verwandelt sich, solange gearbeitet wird ----------
  /** Formen: Länge und Breite der vier hinteren Blätter, Länge und Breite der acht vorderen, Drall. Dieselbe Tabelle steht in Steps.swift. */
  const FORMS = [[1, 1, 1, 1, 0], [0.6, 1.7, 0.72, 1.35, 0.55], [0.96, 1.3, 1.04, 1.1, 1.2], [1.1, 0.6, 0.6, 0.85, 0], [0.82, 2.1, 0.94, 1.55, -0.4], [1, 0.85, 0.92, 0.95, -1.35]];
  const FORM_S = 1.15, TURN_S = 16, LEAN = 0.459;
  /** Haltung eines Blatts zum Zeitpunkt t: Die Verwandlung läuft einmal um die Blüte herum. */
  function pose(t, i) {
    const n = FORMS.length, k = (((t - i * 0.028) / FORM_S) % n + n) % n, a = FORMS[Math.floor(k)], b = FORMS[(Math.floor(k) + 1) % n];
    const q = Math.min(1, Math.max(0, (k % 1 - 0.12) / 0.88)), e = q * q * q * (q * (6 * q - 15) + 10), f = a.map((x, j) => x + (b[j] - x) * e), back = i % 3 === 0;
    return { long: back ? f[0] : f[2], wide: back ? f[1] : f[3], curl: f[4] };
  }
  /** Punkte eines Blatts (0–24, Mitte 12) in der Haltung p. */
  function bend(points, i, p) {
    const axis = Math.floor(i / 3) * Math.PI / 2 + [0, LEAN, Math.PI / 2 - LEAN][i % 3], ax = Math.sin(axis), ay = -Math.cos(axis), px = Math.cos(axis), py = Math.sin(axis), out = [];
    for (let j = 0; j < points.length; j += 2) { const x = (points[j] - 12) / 11.4, y = (points[j + 1] - 12) / 11.4, u = (x * ax + y * ay) * p.long, v = (x * px + y * py) * p.wide, r = Math.hypot(u, v), w = Math.atan2(v, u) + p.curl * r; out.push(12 + 11.4 * r * (ax * Math.cos(w) + px * Math.sin(w)), 12 + 11.4 * r * (ay * Math.cos(w) + py * Math.sin(w))); }
    return out;
  }
  const dOf = (q) => { let d = "M" + q[0].toFixed(2) + " " + q[1].toFixed(2) + "C"; for (let j = 2; j < q.length; j++) d += (j > 2 ? " " : "") + q[j].toFixed(2); return d + "z"; };
  if (typeof document !== "undefined" && typeof requestAnimationFrame === "function") {
    const live = document.getElementsByClassName("mlogo live"), base = new WeakMap(), moved = new Set(), calm = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false }; let last = 0;
    const rest = (svg) => { const b = base.get(svg); if (b) b.forEach((x) => x.el.setAttribute("d", x.d)); svg.style.transform = ""; moved.delete(svg); };
    const step = (now) => {
      if (now - last > 30) {
        last = now; const t = now / 1000, seen = new Set();
        if (!calm.matches) for (const m of live) {
          const svg = m.querySelector("svg"); if (!svg) continue; seen.add(svg); moved.add(svg);
          let b = base.get(svg); if (!b) base.set(svg, b = [...svg.querySelectorAll(".p")].map((el) => { const d = el.getAttribute("d"); return { el, d, pts: (d.match(/-?\d*\.?\d+/g) || []).map(Number) }; }));
          b.forEach((x, i) => x.el.setAttribute("d", dOf(bend(x.pts, i, pose(t, i))))); svg.style.transform = "rotate(" + (t / TURN_S * 360 % 360).toFixed(1) + "deg)";
        }
        for (const svg of moved) if (!seen.has(svg)) rest(svg);
      }
      if (live.length || moved.size) requestAnimationFrame(step); else setTimeout(() => requestAnimationFrame(step), 250);
    };
    requestAnimationFrame(step);
  }

  root.MythosSteps = { describe, summarize, running, connector, iconSvg, LOGO, FORMS, pose, bend };
})(typeof window !== "undefined" ? window : globalThis);
