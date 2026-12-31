const noEmoji = (s) => MythosKit.noEmoji(s);
// @@FX_ENGINE@@
const CFG = { site: "__SITE__", fn: "__FN__" };
const $ = (id) => document.getElementById(id);
let cfg = {}, chat = null, attach = [], editing = null, gitInfo = null, searchQ = "", mcpStatus = [], browserStatus = { running: false, paired: false, connected: false };
// Fernsteuerung vom Handy: siehe /koppeln (relay*)
let prompts = { nudge: "", summary: "", memoryFile: "MYTHOS.md", models: [] };
// Laufende Aufgaben je Chat – mehrere Chats können gleichzeitig arbeiten.
const runs = new Map();

// @@TOOL_PARSE@@
/** Was gerade wirklich verfügbar ist (für toolProblem). */
const toolExtra = () => ({ mcp: mcpStatus.filter((s) => s.status === "connected").map((s) => ({ server: s.name, tools: s.tools.map((t) => t.name) })), browser: !!(browserStatus.connected || browserStatus.paired), pc: window.mythos.pc && window.mythos.pc.on });
const EMPTY = $("empty").cloneNode(true);
const fmt = (ms) => { const s = Math.floor(ms / 1000); return (s >= 60 ? Math.floor(s / 60) + "m " : "") + (s % 60) + "s"; };
const fmtTok = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + " Mio." : n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(n));
const post = (fn, body, h) => fetch(CFG.fn + "/" + fn, { method: "POST", headers: Object.assign({ "content-type": "application/json" }, h || {}), body: JSON.stringify(body) });
const el = (tag, cls, text) => { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; };
const base = (p) => p.split(/[\\/]/).filter(Boolean).pop() || p;
const openLink = (u) => window.mythos.open(u);
window.mythosFolder = () => (chat && chat.folder) || cfg.folder || "";
const md = (box, text) => window.renderMarkdown(box, text, openLink);
// Buttons in der intelligenten Oberfläche (```mythos-ui) schicken ihren Text wie eine getippte Nachricht.
window.mythosSendPrompt = (t) => { $("inp").value = t; send(); };
// Native Dialoge über das Hauptfenster (sonst lässt sich das Eingabefeld danach unter Windows nicht mehr anklicken).
if (window.mythos && window.mythos.confirmSync) {
  window.confirm = (m) => window.mythos.confirmSync(String(m == null ? "" : m));
  window.alert = (m) => { window.mythos.alertSync(String(m == null ? "" : m)); };
}
// Freies Scrollen: Mythos scrollt nur mit, solange du unten bist. Scrollst du hoch (Mausrad, Leiste,
// Tastatur, Touchpad), bleibt die Ansicht stehen; der Knopf „↓“ springt wieder ans Ende.
let follow = true, progUntil = 0;
const nearBottom = () => follow;
const atBottom = () => { const l = $("log"); return l.scrollHeight - l.scrollTop - l.clientHeight < 60; };
const jumpBtn = () => {
  let b = document.getElementById("jumpDown");
  if (!b) {
    b = document.createElement("button"); b.id = "jumpDown"; b.type = "button"; b.title = "Zum Ende"; b.textContent = "↓";
    b.style.cssText = "position:absolute;right:22px;bottom:12px;z-index:5;width:34px;height:34px;border-radius:50%;border:1px solid var(--line2,rgba(255,255,255,.15));background:var(--panel,#151515);color:inherit;font-size:16px;cursor:pointer;display:none;box-shadow:0 6px 20px rgba(0,0,0,.35)";
    b.onclick = () => scrollDown(true);
    const l = $("log"); (l.parentElement || document.body).style.position ||= "relative"; (l.parentElement || document.body).appendChild(b);
  }
  return b;
};
const showJump = () => { const b = jumpBtn(); b.style.display = follow ? "none" : ""; };
setTimeout(() => { const l = $("log"); if (!l) return;
  l.addEventListener("wheel", (e) => { if (e.deltaY < 0) { follow = false; showJump(); } }, { passive: true });
  l.addEventListener("scroll", () => {
    if (performance.now() < progUntil && atBottom()) return; // eigenes Mitscrollen ignorieren
    follow = atBottom(); showJump();
  }, { passive: true });
  l.addEventListener("keydown", (e) => { if (e.key === "PageUp" || e.key === "ArrowUp" || e.key === "Home") { follow = false; showJump(); } });
}, 0);
const scrollDown = (force) => {
  if (force) follow = true;
  if (!follow) return;
  const l = $("log");
  if (l.scrollHeight - l.scrollTop - l.clientHeight > 1) { progUntil = performance.now() + 120; l.scrollTop = 1e9; }
  showJump();
};
const stripAnsi = (s) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
const isBusy = (c) => !!(c && runs.has(c.id));
const runOf = (c) => (c ? runs.get(c.id) : null);

// ---------- Chat-Ansicht ----------
function diffBox(it) {
  const d = el("details", "diff"); d.open = it.d.lines.length <= 40;
  const s = el("summary"); s.append(tile("pencil", "amber"), el("span", "dpath", it.path), el("span", "plus", "+" + it.d.added), el("span", "minus", " −" + it.d.removed));
  const pre = el("pre");
  it.d.lines.forEach(([op, l]) => pre.appendChild(el("span", op === "+" ? "ln add" : op === "-" ? "ln del" : op === "@" ? "ln gap" : "ln", (op === "@" ? "" : op + " ") + l)));
  d.append(s, pre); return d;
}
// Sichere Arbeitszusammenfassung statt privater interner Gedankengänge.
function thinkBox(think) {
  const d = el("details", "think"); const sm = el("summary", "", "Arbeitsschritte ansehen");
  const b = el("div", "body"); b.style.whiteSpace = "pre-wrap"; b.textContent = think;
  d.append(sm, b); return d;
}
function activityPush(run, icon, text, tool) { icon = "•"; text = noEmoji(text); if (!run || !text) return; const last = run.activity && run.activity[run.activity.length - 1]; if (last && last.text === text) return; (run.activity = run.activity || []).push({ icon, text, at: Date.now(), tool: !!tool }); run.activity = run.activity.slice(-80); schedulePaint(run); }
// ---------- Arbeitsschritte: Symbol-Kachel, Satz, Detail (Texte und Symbole aus steps.js) ----------
const stepEls = new WeakMap();
function tile(icon, tone) { const x = el("span", "sic" + (tone ? " k-" + tone : "")); x.innerHTML = window.MythosSteps.iconSvg(icon); return x; }
$("brandmark").innerHTML = window.MythosSteps.LOGO; // Logo in der Kopfzeile, einfarbig wie überall
function markEl(live) { const x = el("span", "mlogo" + (live ? " live" : "")); x.innerHTML = window.MythosSteps.LOGO; return x; }
function stepRow(text) {
  const s = window.MythosSteps.describe(text), d = el("div", "t tool st");
  let ic = null;
  if (s.server) {
    const st = mcpStatus.find((m) => m.name === s.server), entry = (st && connEntryFor(st.url || st.local)) || CONNECTORS.find((c) => c.name.toLowerCase() === s.server.toLowerCase());
    if (entry) { ic = connLogo(entry, true); ic.classList.add("sic", "logo"); }
  }
  d.append(ic || tile(s.icon, s.tone), el("span", "stt", s.title));
  if (s.detail) { const t = el("code", "std", s.detail); t.title = s.detail; d.appendChild(t); }
  return d;
}
// Alle Schritte zwischen zwei Texten stehen als eine ruhige Zeile im Chat („7 Dateien bearbeitet, 4 Befehle ausgeführt +77 −5 ›“), aufklappbar zu den Einzelheiten.
const GROUPED = new Set(["tool", "out", "diff", "check"]);
function stepGroup() {
  const col = $("col"), run = col.querySelector(":scope > .runbox"), prev = run ? run.previousElementSibling : col.lastElementChild;
  if (prev && prev.classList.contains("sgroup")) return prev;
  const g = el("details", "sgroup"), sm = el("summary"), live = el("button", "glive", "Live-Ausgabe anzeigen"), chev = el("span", "gchev");
  chev.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
  live.type = "button"; live.style.display = "none";
  live.onclick = (e) => { e.preventDefault(); const r = runOf(chat); if (r) { r.showOut = !r.showOut; paintRun(r); } };
  sm.append(el("span", "gt"), el("code", "std"), el("span", "plus"), el("span", "minus"), el("span", "gbad"), live, chev);
  g.append(sm, el("div", "gbody"));
  if (run) col.insertBefore(g, run); else col.appendChild(g);
  return g;
}
function paintGroup(g, run) {
  const rows = [...g.lastChild.children].filter((x) => x.classList.contains("tool")), texts = rows.flatMap((x) => Array(+x.dataset.n || 1).fill(x.dataset.k)), S = window.MythosSteps;
  const s = run ? S.running(texts[texts.length - 1] || "") : texts.length ? S.summarize(texts) : { title: "Ergebnis ansehen", detail: "" };
  const [title, detail, plus, minus, bad, live] = g.firstChild.children;
  const set = (node, text) => { if (node.textContent !== text) node.textContent = text; node.style.display = text ? "" : "none"; };
  let added = 0, removed = 0, fails = rows.filter((x) => x.classList.contains("bad")).length;
  for (const x of g.lastChild.children) { added += +x.dataset.plus || 0; removed += +x.dataset.minus || 0; if (x.dataset.problem) fails++; }
  set(title, s.title); set(detail, s.detail); set(plus, added ? "+" + added : ""); set(minus, removed ? "−" + removed : ""); set(bad, fails && !run ? fails + " mit Fehler" : "");
  g.classList.toggle("now", !!run); live.style.display = run && run.out ? "" : "none";
  set(live, live.style.display ? live.textContent : run.showOut ? "Live-Ausgabe ausblenden" : "Live-Ausgabe anzeigen"); if (!(run && run.out)) live.style.display = "none";
  rows.forEach((x, i) => x.classList.toggle("now", !!run && i === rows.length - 1));
}
/** Text weich wechseln, statt ihn springen zu lassen. */
function swapText(node, text) {
  if (node.textContent === text) return;
  node.textContent = text;
  if (node.animate && !matchMedia("(prefers-reduced-motion:reduce)").matches) node.animate([{ opacity: 0, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.2,.8,.2,1)" });
}
function draw(it, i) {
  let d;
  if (it.cls === "sum") {
    // Zusammenfassung nach /goal: eingeklappt, damit der Chat übersichtlich bleibt.
    d = el("details", "sum glass"); const sm = el("summary");
    const first = (it.text.split("\n").find((l) => l.trim()) || "Zusammenfassung").replace(/[#*_`>]/g, "").trim().slice(0, 90);
    sm.append(el("span", "sumhead", "📋 Zusammenfassung"), el("span", "sumline", first));
    const b = el("div", "body"); if (it.think) b.appendChild(thinkBox(it.think)); md(b, it.text);
    const sp = el("button", "speak", "🔊"); sp.title = "Vorlesen";
    sp.onclick = (e) => { e.preventDefault(); const S = window.MythosVoice.speaker; S.setVoice(cfg.voice || window.MythosVoice.VOICES[0].id); S.prepare(); S.speak(it.text); };
    sm.appendChild(sp); d.append(sm, b);
  } else if (it.cls === "a") {
    d = el("div", "m a"); const img = el("img"); img.src = "icon.png";
    const b = el("div", "body"); if (it.think) b.appendChild(thinkBox(it.think)); if (it.weather) b.appendChild(weatherCard(it.weather)); md(b, it.text);
    const sp = el("button", "speak", "🔊"); sp.title = "Vorlesen";
    sp.onclick = () => { const S = window.MythosVoice.speaker; S.setVoice(cfg.voice || window.MythosVoice.VOICES[0].id); S.prepare(); S.speak(it.text); };
    b.appendChild(feedbackBar(it)); d.append(img, b, sp);
  } else if (it.cls === "u") {
    d = el("div", "m u glass"); d.appendChild(document.createTextNode(it.text));
    const imgs = (it.att || []).filter((a) => a.image);
    if (imgs.length) { const box = el("div", "imgs"); imgs.forEach((a) => { const im = el("img"); im.src = "data:" + a.image.media_type + ";base64," + a.image.data; im.title = a.name; box.appendChild(im); }); d.appendChild(box); }
    const b = el("button", "edit", "✎"); b.title = "Nachricht bearbeiten"; b.onclick = () => startEdit(i); d.appendChild(b);
  } else if (it.cls === "diff") d = diffBox(it);
  else if (it.cls === "agents") { d = el("div", "agents"); renderAgents(d, it); agentEls.set(it, d); }
  else if (it.cls === "todo") { d = el("div", "todo"); renderTodo(d, it); todoEls.set(it, d); }
  else if (it.cls === "song") { // Player aus musikui.js; ein neuer Song startet von selbst, ältere erst beim Antippen
    d = el("div", "m a"); const b = el("div", "body"); d.appendChild(b); const fresh = !!it.fresh; delete it.fresh;
    MythosMusikUI.mount(b, { spec: it.spec, fresh, lazy: !fresh, onSpec: (s) => { it.spec = s; const c = chat; if (c && c.view.includes(it)) saveChat(c); } });
  }
  else if (it.cls === "gimg") {
    // Beschreibung als Text, darunter das Bild als Karte.
    d = el("div", "m a gimg"); const b = el("div", "body"); if (it.text) b.appendChild(el("p", "", it.text));
    const card = el("div", "imgcard"), im = el("img"); im.src = it.src; im.alt = it.text; im.title = "Größer anzeigen"; im.onclick = () => { card.classList.toggle("big"); };
    const sv = el("button", "chip", "Speichern"); sv.onclick = () => { const a = document.createElement("a"); a.href = it.src; a.download = "mythos-bild.jpg"; a.click(); };
    card.append(im, sv); b.appendChild(card); d.appendChild(b);
  }
  else if (it.cls === "link") {
    // Gut sichtbare Adresse, sobald etwas läuft (Server/Webseite) – mit Öffnen-Knöpfen.
    d = el("div", "linkcard"); const dot = el("span", "ldot"); const t = el("div", "ltxt");
    t.append(el("div", "lname", it.text.replace(/^https?:\/\//, "")), el("div", "lsub", "Läuft – klicken zum Öffnen"));
    const o1 = el("button", "chip", "In Mythos ansehen"); o1.onclick = () => inappOpen("preview", "Vorschau", it.text);
    const o2 = el("button", "chip", "Im Browser ↗"); o2.onclick = () => window.mythos.open(it.text);
    t.onclick = () => window.mythos.open(it.text); t.style.cursor = "pointer";
    d.append(dot, t, o1, o2);
  }
  else if (it.cls === "check") {
    // Seitenprüfung: Ergebnis + Screenshot, den Mythos gesehen hat.
    d = el("details", "out check"); d.open = !it.ok;
    const sm = el("summary"); sm.append(tile("eye", it.ok ? "green" : "amber"), el("span", "", it.ok ? "Seite geprüft" : "Seite hat Probleme")); if (it.url) sm.appendChild(el("code", "std", it.url)); d.appendChild(sm);
    const b = el("div", "checkbody");
    if (it.src) { const im = el("img"); im.src = it.src; im.alt = "Screenshot"; b.appendChild(im); }
    b.appendChild(el("pre", "", it.text));
    if (it.url) { const o = el("button", "chip", "🌐 Im Browser öffnen"); o.onclick = () => window.mythos.open(it.url); b.appendChild(o); }
    d.appendChild(b);
  }
  else if (it.cls === "interim") { d = el("div", "m a interim"); const b = el("div", "body"); md(b, it.text); d.appendChild(b); }
  else if (it.cls === "out") { d = el("details", "out"); const sm = el("summary"); sm.append(tile("terminal", ""), el("span", "", "Ausgabe"), el("code", "std", it.cmd || "Befehl")); d.append(sm, el("pre", "", it.text)); }
  else if (it.cls === "tool") {
    // Gleicher Schritt direkt hintereinander: ein Eintrag mit Zähler statt lauter gleicher Zeilen.
    const group = stepGroup(), prev = group.lastChild.lastElementChild;
    if (prev && prev.classList.contains("tool") && prev.dataset.k === it.text) {
      const n = (+prev.dataset.n || 1) + 1; prev.dataset.n = n;
      let b = prev.querySelector(".stn"); if (!b) prev.appendChild(b = el("span", "stn")); b.textContent = n + "×";
      prev.classList.toggle("bad", !!it.bad); stepEls.set(it, prev); paintGroup(group); return group;
    }
    d = stepRow(it.text); d.dataset.k = it.text; if (it.bad) d.classList.add("bad"); stepEls.set(it, d);
  }
  else if (it.cls === "note") { d = el("div", "t note st"); d.append(tile("info", ""), el("span", "stt wrap", it.text.replace(/^[^\p{L}\p{N}„"(]+/u, ""))); }
  else if (it.cls === "done") {
    const halt = /^\W*Gestoppt/.test(it.text); d = el("div", "t done st");
    d.append(halt ? tile("stop", "red") : markEl(false), el("span", "stt", (it.ms ? (halt ? "Gestoppt nach " : "") + workMeta(it.ms, it.tok) : it.text.replace(/^[^\p{L}\p{N}]+/u, ""))));
    const rg = el("button", "regen", "↻"); rg.title = "Antwort neu generieren"; rg.onclick = () => regenerate(i); d.appendChild(rg);
  }
  else d = el("div", "t " + it.cls, it.text);
  if (GROUPED.has(it.cls)) {
    const group = stepGroup();
    if (it.cls === "diff") { d.open = false; d.dataset.plus = it.d.added; d.dataset.minus = it.d.removed; }
    if (it.cls === "check" && !it.ok) d.dataset.problem = "1";
    group.lastChild.appendChild(d); paintGroup(group); scrollDown(); return group;
  }
  const box = $("col").querySelector(":scope > .runbox"); if (box) $("col").insertBefore(d, box); else $("col").appendChild(d); scrollDown(); return d;
}
/* Werbung: Free gelegentlich, Plus seltener, Pro nie, Admin 1x/Tag (erste Antwort) – immer NACH der Antwort. */
const AD_MD = "**📣 Werbung** · ![at](https://ai.mythoscraft.net/at-logo.png)\n\n**at** – dein Feed voller Vibes. Entdecke jetzt: [at-feed-vibes.lovable.app](https://at-feed-vibes.lovable.app/)\n\n_[Buche deine eigene Werbung](https://ai.mythoscraft.net/werbung)_";
let adCache = null;
async function pickAd() {
  try { if (!adCache || Date.now() - adCache.at > 6e5) { const j = await (await post("ad-review", { action: "list" })).json(); adCache = { at: Date.now(), ads: j.ads || [] }; } } catch (e) { adCache = { at: Date.now(), ads: [] }; }
  const pool = [{ house: true, weight: 3 }].concat(adCache.ads); let r = Math.random() * pool.reduce((s, a) => s + Math.max(1, a.weight), 0);
  let ad = pool[0]; for (const a of pool) { r -= Math.max(1, a.weight); if (r <= 0) { ad = a; break; } }
  if (ad.house) return AD_MD;
  const s = (x) => String(x || "").replace(/[\[\]()<>*_`]/g, ""); const link = /^https?:\/\//.test(ad.link) ? ad.link : "https://" + ad.link;
  return "**📣 Werbung**\n\n**" + s(ad.product) + "** – " + s(ad.ad_text) + "\n\n[" + s(link.replace(/^https?:\/\//, "")) + "](" + link + ")\n\n_[Buche deine eigene Werbung](https://ai.mythoscraft.net/werbung)_";
}
function adDue(tier) {
  const today = new Date().toDateString();
  if (tier === "admin") { if (localStorage.getItem("mythos_ad_admin") === today) return false; localStorage.setItem("mythos_ad_admin", today); return true; }
  const every = tier === "free" ? 4 : (tier === "light" || tier === "plus") ? 10 : 0; if (!every) return false;
  const n = (+localStorage.getItem("mythos_ad_n") || 0) + 1; localStorage.setItem("mythos_ad_n", String(n)); return n % every === 0;
}
function addTo(c, cls, text, extra) {
  text = noEmoji(text);
  // Wetterkarte an die nächste Antwort hängen (Daten kommen vom Server mit der Antwort).
  if (cls === "a" && runs.has(c.id) && runs.get(c.id).weather) { extra = Object.assign({}, extra, { weather: runs.get(c.id).weather }); runs.get(c.id).weather = null; }
  c.view.push(Object.assign({ cls: cls, text: text }, extra || {}));
  if ((cls === "a" || cls === "sum") && runs.has(c.id)) runs.get(c.id).lastText = text;
  if (c !== chat) return null;
  const e = $("empty"); if (e) e.remove();
  const d = draw(c.view[c.view.length - 1], c.view.length - 1);
  const r = runOf(c); if (r) paintRun(r);
  return d;
}
const add = (cls, text, extra) => addTo(chat, cls, text, extra);
const noteTo = (c, text) => addTo(c, "note", text);
const note = (text) => noteTo(chat, text);
const flash = (text) => draw({ cls: "note", text: text }, -1); // nur anzeigen, nicht speichern
// ---------- Vorschläge auf der Startseite: jedes Mal andere, passend zu deinen letzten Chats ----------
const SUGG = [
  ["Projekt erklären", "Erkläre mir die Struktur dieses Projekts.", "projekt"],
  ["Fehler finden", "Finde und behebe Fehler in diesem Projekt.", "fehler bug"],
  ["Webseite bauen", "Erstelle eine kleine Webseite mit index.html, style.css und script.js.", "web html css seite"],
  ["Tests schreiben", "Schreib sinnvolle Tests für die wichtigsten Funktionen in diesem Projekt und lass sie laufen.", "test"],
  ["Code aufräumen", "Räum den Code in diesem Projekt auf: doppelten Code zusammenfassen, Namen verbessern, nichts am Verhalten ändern.", "refactor aufräumen"],
  ["README schreiben", "Schreib eine verständliche README.md für dieses Projekt mit Installation und Nutzung.", "doku readme"],
  ["Spiel programmieren", "Programmier ein kleines Browser-Spiel (z. B. Snake) mit HTML, CSS und JavaScript.", "spiel game"],
  ["Design verschönern", "Mach das Design dieses Projekts moderner: Farben, Abstände, Schrift und ein dunkles Design.", "design css ui"],
  ["Sicherheit prüfen", "Prüf dieses Projekt auf Sicherheitslücken (Eingaben, Passwörter, Abhängigkeiten) und behebe, was du findest.", "sicherheit security"],
  ["Schneller machen", "Finde die langsamsten Stellen in diesem Projekt und mach sie schneller.", "performance speed"],
  ["Discord-Bot bauen", "Bau mir einen einfachen Discord-Bot in Node.js mit einem /ping-Befehl.", "discord bot"],
  ["Minecraft-Plugin", "Erstelle ein kleines Minecraft-Plugin (Paper, Java) mit einem eigenen Befehl.", "minecraft plugin java"],
  ["Python-Skript", "Schreib ein Python-Skript, das alle Dateien in einem Ordner nach Typ sortiert.", "python skript"],
  ["API bauen", "Bau eine kleine REST-API mit Node.js und Express mit Beispiel-Endpunkten.", "api server backend node"],
  ["Abhängigkeiten updaten", "Prüf die Abhängigkeiten dieses Projekts, aktualisiere veraltete und stell sicher, dass alles noch läuft.", "npm paket update"],
  ["Kommentare ergänzen", "Ergänze kurze, hilfreiche Kommentare an den schwierigen Stellen in diesem Projekt.", "doku kommentar"],
  ["Neue Idee umsetzen", "Schlag mir drei sinnvolle neue Funktionen für dieses Projekt vor und setz die beste um.", "idee feature"],
  ["Handy-tauglich machen", "Mach dieses Projekt auf dem Handy gut bedienbar (responsive Layout).", "handy mobil responsive web"],
  ["Git-Änderungen prüfen", "Schau dir meine aktuellen Änderungen an (/review) und sag mir, was ich verbessern sollte.", "git review"],
  ["Landingpage", "Bau eine schicke Landingpage für ein Produkt mit Hero-Bereich, Vorteilen und Preisen.", "web seite landing"],
  ["Datenbank anbinden", "Bind eine SQLite-Datenbank an dieses Projekt an und zeig mir ein Beispiel zum Speichern und Laden.", "datenbank sql"],
  ["Rechner-App", "Programmier einen schönen Taschenrechner als Web-App.", "web app"],
  ["TypeScript einführen", "Stell dieses JavaScript-Projekt Schritt für Schritt auf TypeScript um.", "typescript js"],
  ["To-do-App", "Bau eine To-do-App mit Speichern im Browser (localStorage).", "web app"],
];
let suggFor = null, recentTitles = [];
function pickSugg(n) {
  const words = recentTitles.join(" ").toLowerCase();
  // Passend zu deinen letzten Chats zuerst, dann zufällig auffüllen – bei jedem neuen Chat anders.
  const shuffled = SUGG.slice().sort(() => Math.random() - 0.5);
  const hit = shuffled.filter((x) => x[2].split(" ").some((k) => k.length > 2 && words.includes(k)));
  const out = hit.slice(0, 2);
  for (const x of shuffled) { if (out.length >= n) break; if (!out.includes(x)) out.push(x); }
  const t = recentTitles.find((x) => x && x !== "Neuer Chat");
  if (t && Math.random() < 0.7) out[out.length - 1] = ["↪ " + (t.length > 28 ? t.slice(0, 27) + "…" : t), "Mach da weiter, wo wir bei „" + t + "“ aufgehört haben: schau dir den aktuellen Stand im Projekt an und setz den nächsten sinnvollen Schritt um.", ""];
  return out;
}
function fillSugg(box, again) {
  if (!box) return;
  if (again || !suggFor || suggFor.id !== chat.id) suggFor = { id: chat.id, items: pickSugg(4), personal: recentTitles.length > 0 };
  box.textContent = "";
  suggFor.items.forEach(([label, text]) => { const b = el("button", "chip", label); b.title = text; b.onclick = () => { $("inp").value = text; grow(); $("inp").focus(); }; box.appendChild(b); });
  const r = el("button", "chip icon", "↻"); r.title = "Andere Vorschläge"; r.onclick = () => fillSugg(box, true); box.appendChild(r);
}
function renderChat() { follow = true;
  const col = $("col"); col.textContent = "";
  if (!chat.view.length && !isBusy(chat)) {
    const e = EMPTY.cloneNode(true);
    const h = new Date().getHours(), first = String(cfg.name || "").trim().split(/\s+/)[0];
    const hi = h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 17 ? "Hallo" : h < 22 ? "Guten Abend" : "Gute Nacht";
    e.querySelector("h2").textContent = first ? `${hi}, ${first}` : hi;
    e.querySelector(".mlogo").innerHTML = window.MythosSteps.LOGO;
    fillSugg($("startSugg")); col.appendChild(e);
  }
  chat.view.forEach(draw);
  const r = runOf(chat); if (r) { r.els = {}; paintRun(r); }
  renderGoal(); renderResume(); renderQueue(); renderTokens(); setBusyUI();
}

// Laufende Aufgabe im Chat darstellen: gestreamte Antwort, Live-Ausgabe, Timer.
function paintRun(run) {
  if (chat !== run.chat || runs.get(run.chat.id) !== run) return; // ein verspätetes Neuzeichnen darf eine fertige Aufgabe nicht wiederbeleben
  const root = $("col"), e = run.els, stick = nearBottom();
  if (!e.box || !e.box.isConnected) { e.box = el("div", "runbox"); }
  if (root.lastElementChild !== e.box) root.appendChild(e.box);
  const col = { appendChild(x) { const kids = e.box.children; if (kids[col.i] !== x) e.box.insertBefore(x, kids[col.i] || null); col.i++; }, i: 0 };
  const vis = visibleText(run.stream).trim().replace(/^\[(?:F(?:E(?:R(?:T(?:I(?:G\]?)?)?)?)?)?)?$/i, "");
  if (!run.mode && run.stream) run.mode = modusOf(run.stream);
  if (vis) {
    if (!e.stream || !e.stream.isConnected) { e.stream = el("div", "m a streaming"); const img = el("img"); img.src = "icon.png"; e.body = el("div", "body"); e.stream.append(img, e.body); e.drawn = null; }
    if (e.drawn !== vis) { e.body.textContent = ""; md(e.body, vis); e.drawn = vis; }
    col.appendChild(e.stream);
  } else if (e.stream) { e.stream.remove(); e.drawn = null; }
  if (run.out != null && run.showOut) {
    if (!e.out || !e.out.isConnected) e.out = el("pre", "liveout");
    if (e.out.textContent !== run.out) { e.out.textContent = run.out; e.out.scrollTop = 1e9; }
    col.appendChild(e.out);
  } else if (e.out) e.out.remove();
  // Eine einzige Statuszeile, immer ganz unten: Logo, was gerade passiert, Laufzeit.
  if (!e.live || !e.live.isConnected) { e.live = el("div", "liveline"); e.liveText = el("span", "lt"); e.liveTime = el("span", "ltime"); const box = el("span", "lbox"); box.appendChild(e.liveText); e.live.append(markEl(true), box, e.liveTime); }
  const ms = Date.now() - run.t0, status = liveStatus(run, vis), jobs = run.tool ? (run.team && run.tool.name === "team" ? run.team.agents.filter((a) => a.status === "läuft").length : 1) : 0;
  swapText(e.liveText, status); e.live.classList.toggle("quiet", !status);
  e.liveTime.textContent = (ms < 2000 && status ? "" : workMeta(ms, runTokens(run))) + (jobs ? " · " + (jobs === 1 ? "1 Aufgabe läuft" : jobs + " Helfer arbeiten") : "");
  col.appendChild(e.live);
  // Die Zeile mit dem laufenden Schritt zeigt, was gerade passiert; fertige fassen zusammen.
  const groups = root.querySelectorAll(":scope > .sgroup"), lastGroup = groups[groups.length - 1];
  groups.forEach((g) => { const on = g === lastGroup && !!run.tool && run.tool.name !== "todo" && g.nextElementSibling === e.box; if (on || g.classList.contains("now") || g === lastGroup) paintGroup(g, on ? run : null); });
  if (stick) scrollDown();
}
/** Was gerade wirklich passiert – nur sichere Arbeitsschritte, nie private Gedanken. */
function liveStatus(run, vis) {
  if (run.phase) return run.phase;
  if (run.tool) return ""; // steht schon in der Schritt-Zeile darüber
  const act = run.asking && run.out == null ? streamActivity(stripModus(run.stream)) : "";
  if (act) return act;
  if (vis) return "Schreibt …";
  const last = (run.activity || [])[(run.activity || []).length - 1], ms = Date.now() - (last ? last.at : run.t0);
  if (last && !last.tool && ms < 8000) return last.text;
  if (ms >= 40000) return "Arbeitet an einer langen Antwort …";
  if (ms >= 15000) return "Denkt gründlich nach …";
  return last ? "Überlegt den nächsten Schritt …" : run.mode === "gross" ? "Plant die Aufgabe …" : "Denkt nach …";
}
const chatTokens = (c) => { const t = (c && c.tokens) || {}; return (t.in || 0) + (t.out || 0); };
/** Gemessener Verbrauch dieser Aufgabe (vom Anbieter gemeldet, nie geschätzt). */
const runTokens = (run) => Math.max(0, chatTokens(run.chat) - (run.tok0 || 0));
const workMeta = (ms, tok) => fmtLong(ms) + (tok ? " · " + (tok < 1e6 ? tok.toLocaleString("de-DE") : (tok / 1e6).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " Mio.") + " Tokens" : "");
function fmtLong(ms) { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? s + " Sek." : Math.floor(s / 60) + " Min. " + (s % 60) + " Sek."; }
function schedulePaint(run) { if (!run.paintTimer) run.paintTimer = setTimeout(() => { run.paintTimer = 0; paintRun(run); }, 60); }
function clearRunEls(run) { clearTimeout(run.paintTimer); Object.values(run.els).forEach((x) => x && x.remove && x.remove()); run.els = {}; }
setInterval(() => {
  const r = runOf(chat);
  if (r) { paintRun(r); $("timer").textContent = "arbeitet… " + fmt(Date.now() - r.t0); renderTokens(); }
}, 250);

// ---------- Modell ----------
const estTokens = (system, msgs) => {
  let chars = system.length, img = 0;
  msgs.forEach((m) => { if (typeof m.content === "string") chars += m.content.length; else m.content.forEach((b) => (b.type === "image" ? img++ : (chars += (b.text || "").length))); });
  return Math.ceil(chars / 4) + img * 1500;
};
async function systemPrompt(run) {
  return "Du bist Mythos Code, ein autonomer Coding-Agent als Desktop-App (Windows). Arbeitsordner: " + (run.folder || "(keiner)") +
    (run.git ? " · Git-Branch: " + run.git.branch : "") + ". Pfade relativ zum Arbeitsordner.\n" + await window.mythos.systemPrompt(run.folder, run.chat.goal || "") + ownInstructions() +
    "\n\n" + UI_CORE + "\n\n" + MODUS_PROMPT +
    (window.MythosWork ? "\n\n" + window.MythosWork.PROMPT + "\nIn Mythos Code gilt zusätzlich: Solange du Werkzeuge benutzt, arbeitest du ohnehin automatisch weiter. Den Marker brauchst du nur, wenn eine Antwort ohne Werkzeug noch nicht das Ende ist." : "") +
    skillsPrompt(run.skillList, run.chat.skills, { craft: skillsLive, late: (run.steps || 0) > 8 });
}
// ---------- Skills: kurze Grundanleitung, Fachwissen nur bei Bedarf ----------
// Kurzfassung der Oberfläche; die ganze Anleitung mit allen Bausteinen ist der Skill „interaktiv“.
const UI_CORE = "BAUSTEINE IM CHAT: Wenn es wirklich hilft, setzt du nach dem Text einen Codeblock mit der Sprache mythos-ui und gültigem JSON: " +
  '{"type":"question","question":"…","options":["…","…"]} (Rückfrage zum Anklicken) · {"type":"image","image":"Wikipedia-Titel","caption":"…"} (echtes Foto) · {"type":"table","columns":["…"],"rows":[["…"]]}. ' +
  "Vergleiche, Rechner mit Reglern, Diagramme, Karten, Zeitpläne, Quiz und Partyspiele: Skill interaktiv. Deine App-Befehle (/goal, /später, /vorschau …): Skill befehle – erfinde keine.";
/** Skills, deren Text im Fenster steckt. */
const localSkills = () => [
  { id: "interaktiv", name: "Interaktiv", when: "Vergleich, Rechner, Diagramm, Karte, Zeitplan, Quiz, Partyspiel im Chat", weight: 2, always: true, text: "", pc: window.MythosSmartUI ? window.MythosSmartUI.PROMPT : "",
    re: "vergleich|sparrechner|(?<!\\p{L})rechner mit|diagramm|statistik|quiz|lernplan|tagesplan|zeitplan|reiseplan|ausflug|route|imposter|wer bin ich|(?:spiel|zock).{0,12} (?:mit mir|wir)|wie sieht .{1,60} aus|zeig mir .{0,20}(?:bild|foto)", flags: "iu" },
  { id: "team", name: "Team", when: "mehrere Agenten gleichzeitig arbeiten lassen", weight: 3, always: true, text: "", pc: TEAM_PROMPT, re: "agenten|(?<!\\p{L})team(?!\\p{L})|helfer|parallel", flags: "iu" },
  { id: "befehle", name: "App-Befehle", when: "was Mythos Code kann, /Befehle, Einstellungen der App", weight: 2, always: true, text: "", pc: appCommandsPrompt(),
    re: "befehle|slash|was kannst du|in mythos code|mythos.{0,20}(?:einstell|funktion)|einstellungen der app", flags: "iu" },
];
// Kennt der Server Skills? Dann schickt er das Fachwissen nicht noch einmal selbst mit (sonst käme es doppelt).
let skillsLive = false, knownSkills = [];
const skillsProbe = () => fetch(CFG.fn + "/v1-messages?version").then((r) => (r.ok ? r.json() : null)).then((j) => { skillsLive = !!(j && j.version); }).catch(() => {});
setTimeout(skillsProbe, 1500);
async function loadRunSkills(run) {
  if (!skillsLive) skillsProbe();
  const list = await window.mythos.skills.list(run.folder || null).catch(() => null);
  knownSkills = run.skillList = (Array.isArray(list) ? list : []).concat(localSkills());
}
const skillStep = (c, s) => addTo(c, "tool", "📘 Skill " + s.name);
/** Passende Skills sofort laden – ohne dass das Modell erst danach fragen muss. */
function autoSkills(run, c, text) {
  const picked = matchSkills(run.skillList, text, 3).filter((s) => skillText(s, false, skillsLive));
  const { list, added } = addSkills(c.skills, picked, false, text);
  c.skills = list; added.forEach((s) => skillStep(c, s));
}
/** Werkzeug skill: Der Text steht danach in der Anleitung; Helfer (inline) bekommen ihn direkt als Ergebnis. */
function skillTool(run, c, t, inline) {
  const s = findSkill(run.skillList, t.id || t.skill);
  if (!s) return { result: skillMissing(run.skillList, t.id || t.skill) };
  if (inline) return { result: skillText(s, true, true) };
  c.skills = addSkills(c.skills, [s], true, question0(c) || "").list;
  return { result: "✓ Skill „" + s.name + "“ geladen – er steht jetzt unter GELADENE SKILLS. Mach mit der Aufgabe weiter." };
}
// Unsichtbare Einordnung jeder neuen Anfrage: kurz (direkt antworten) oder groß (Plan + jeder Schritt sichtbar).
const MODUS_PROMPT = "MODUS (unsichtbar, die App blendet den Tag aus): Beginne deine ERSTE Antwort auf jede neue Nachricht des Nutzers mit genau einem Tag – " +
  "<modus>kurz</modus> für Fragen, Erklärungen und kleine Änderungen, die du in einem Schritt erledigst; " +
  "<modus>gross</modus> für alles, was mehrere Dateien, Befehle, Installationen oder Prüfungen braucht (Spiele, Apps, Webseiten, Projekte, Builds). " +
  "Bei kurz: direkt und knapp antworten, kein Plan. Bei gross: als Erstes mit todo einen Plan aus konkreten Punkten anlegen, dann Punkt für Punkt mit Werkzeugen abarbeiten, " +
  "jeden fertigen Punkt abhaken, am Ende wirklich prüfen. Danach nie wieder einen Modus-Tag schreiben.";
const MODUS_RE = /^\s*<modus>\s*(kurz|gro(?:ss|ß))\s*<\/modus>\s*/i;
// Halb gestreamter Tag am Anfang („<mo“, „<modus>gr“) noch nicht zeigen.
const stripModus = (t) => String(t || "").replace(MODUS_RE, "").replace(/^\s*<(?:m(?:o(?:d(?:u(?:s(?:>[a-zß]{0,5}(?:<\/?[a-z]{0,5}>?)?)?)?)?)?)?)?$/i, "");
const modusOf = (t) => { const m = MODUS_RE.exec(String(t || "")); return m ? (/^k/i.test(m[1]) ? "kurz" : "gross") : ""; };
// Vor dem Abschluss einer großen Aufgabe: jede Anforderung einzeln gegen den Code prüfen.
const ANFORDERUNGS_CHECK = "Bevor du fertig bist: Geh den ursprünglichen Auftrag Punkt für Punkt durch (jede einzelne Anforderung) und prüfe mit read im Code, ob sie vollständig und funktionierend umgesetzt ist – nicht nur angedeutet. " +
  "Fehlt etwas, setze es jetzt um und prüfe erneut. Entferne Code, der eine Prüfung nur vortäuscht (z. B. console.log(\"erfolgreich\")), und unpassende Inhalte (z. B. Emojis in Level-Karten oder Daten). " +
  "Bei Spielen und Apps zusätzlich: mit check und \"steps\" wirklich durchspielen bzw. durchklicken (Start, Spiel selbst, Steuerung, Gegner/Treffer, Game Over) und JEDEN Screenshot ansehen – ein Startbildschirm oder ein schwarzes Spielbild ist NICHT fertig. " +
  "Hast du dabei noch etwas geändert, schreib danach die Abschlussantwort mit einer kurzen Liste: Anforderung → wo/wie umgesetzt." + FERTIG_HINWEIS;

// Mythos soll seine eigenen Befehle kennen und sie dem Nutzer empfehlen können (statt zu raten).
function appCommandsPrompt() {
  return "DEINE APP-BEFEHLE (der Nutzer tippt sie in die Eingabe; du kannst sie selbst nicht ausführen, aber empfehlen, wenn sie passen. " +
    "Erfinde keine anderen Befehle):\n" + COMMANDS.map((c) => c[0] + (c[1] ? " " + c[1] : "") + " – " + c[2]).join("\n") +
    "\nAuf der Website (" + CFG.site + ") gibt es außerdem den Chat mit Bildern, Musik, Live-Anruf (/voice), Cloud-PC, Räume und Downloads.";
}
const shorten = (s, max) => s.length <= max ? s : s.slice(0, Math.floor(max * 0.7)) + "\n…[gekürzt]…\n" + s.slice(s.length - Math.floor(max * 0.3));
const withImages = (m, content) => m.images && m.images.length
  ? { role: m.role, content: [{ type: "text", text: content }].concat(m.images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.media_type, data: i.data } }))) }
  : { role: m.role, content: content };
function compact(h, level) {
  return compactCodingHistory(h, level).map((m) => withImages(m, m.content));
}
/** Steckt Mythos fest, schaut ein ANDERES Modell auf den Verlauf und gibt einen Rat (wie ein Kollege, der kurz drüberschaut). */
async function secondOpinion(run, hist) {
  try {
    activityPush(run, "🧠", "Zweite Meinung von einem anderen Modell holen");
    const tail = hist.slice(-8).map((m) => (m.role === "user" ? "WERKZEUG/NUTZER: " : "AGENT: ") + String(typeof m.content === "string" ? m.content : "").slice(0, 2500)).join("\n\n");
    run.route = "alt";
    const r = await once(run, [{ role: "user", content: "Ein Coding-Agent steckt fest (mehrere Fehlschläge in Folge). Hier die letzten Schritte:\n\n" + tail + "\n\nAnalysiere als erfahrener Entwickler: 1) Was ist die WAHRE Ursache (zitiere die entscheidende Fehlermeldung)? 2) Welche falsche Annahme macht der Agent? 3) Der konkrete nächste Schritt (welche Datei/Stelle, welche Änderung oder welcher Befehl). Kurz, höchstens 12 Zeilen, keine Werkzeug-Blöcke." }],
      "Du bist ein erfahrener Senior-Entwickler und hilfst einem Kollegen, der feststeckt. Du nutzt keine Werkzeuge, du analysierst nur.", () => {}, () => {});
    const t = String(r.text || "").replace(TOOL_BLOCK_RE, "").trim();
    return t ? "\n\nZWEITE MEINUNG eines anderen Modells (prüfe sie kritisch am Code, dann handle danach):\n" + t.slice(0, 2500) : "";
  } catch (e) { return ""; } finally { run.route = ""; }
}
/** Abnahme durch einen frischen Durchgang (anderes Modell, sieht nur Auftrag, Dateien und echte Ergebnisse). */
async function audit(run, c, tracker, answer, open, proof) {
  try {
    activityPush(run, "☑", "Prüft jeden Punkt deines Auftrags"); run.phase = "Prüft jeden Punkt deines Auftrags"; schedulePaint(run);
    const files = (await Promise.all(tracker.files().map((p) => window.mythos.tool({ name: "read", path: p }, run.folder, run.id).then((r) => ({ path: p, text: String((r && r.result) || r || "") })).catch(() => null)))).filter(Boolean);
    const list = await window.mythos.tool({ name: "glob", pattern: (tracker.projectDir() ? tracker.projectDir() + "/" : "") + "**/*" }, run.folder, run.id).then((r) => String((r && r.result) || r || "").split("\n").slice(0, 120)).catch(() => []);
    const wish = (c.goal ? "ZIEL: " + c.goal + "\n\n" : "") + kit.auditWish(c.history);
    const shot = (sys, text, i) => kit.oneShot(CFG.fn + "/v1-messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": cfg.key, "anthropic-version": "2023-06-01", "x-mythos-client": "app" } }, { model: run.model, effort: "high", route: i % 2 ? "alt" : undefined, task_id: run.taskId, max_tokens: 32000, system: sys, messages: [{ role: "user", content: text }] },
          { wait: 15000, signal: AbortSignal.timeout(240000), usage: (u) => { const k = c.tokens = c.tokens || { in: 0, out: 0 }; k.in += u.input_tokens || 0; k.out += u.output_tokens || 0; } });
    // Erst unabhängige Prüffälle aus dem Auftrag, wirklich ausgeführt – dann das Urteil. Spätere Runden nehmen dieselben Fälle.
    if (!proof.calls) {
      activityPush(run, "☑", "Schreibt zu jeder Regel eigene Prüffälle");
      proof.calls = await kit.proofCalls({ wish, files, list, dir: tracker.projectDir(), ask: shot }).catch(() => []);
    }
    const got = [];
    for (const t of proof.calls) {
      if (run.stopped) return null;
      activityPush(run, "☑", t.name === "write" ? "Schreibt eigene Prüffälle" : t.name === "check" ? "Bedient die Seite wie ein Nutzer" : "Führt die Prüffälle aus");
      const use = (q) => (q.name === "versuche" ? window.mythos.tool(q, run.folder, run.id) : runTool(q, run.folder, run.id)).catch((e) => ({ result: "FEHLER: " + e.message }));
      const r = t.module ? { result: await kit.contest({ call: t, write: proof.calls.find((w) => w.name === "write" && w.path === t.test), wish, files, model: run.model, stopped: () => run.stopped, say: (x) => { addTo(c, "interim", x); if (c === chat) renderChat(); }, tool: async (q) => String(((await use(q)) || {}).result || ""),
        ask: shot }) } : await use(t);
      if (t.name !== "write") got.push("[" + t.name + "] " + (t.cmd || t.url || t.path) + (t.steps ? " " + JSON.stringify(t.steps).slice(0, 500) : "") + "\n" + String((r && r.result) || "").slice(0, 5000));
    }
    proof.text = got.join("\n\n");
    run.route = "alt";
    const r = await once(run, [{ role: "user", content: kit.auditAsk({ list, wish, answer, files, evidence: tracker.evidence(), open, proof: proof.text }) }], kit.AUDIT_SYSTEM, () => {}, () => {});
    return kit.auditRead(r.text);
  } catch (e) { return null; } finally { run.route = ""; run.phase = ""; }
}
async function once(run, messages, system, onText, onThink) {
  // Kommt 90 s kein erstes Wort oder stockt eine laufende Antwort 30 s, geht es an derselben Stelle mit einer neuen Anfrage weiter.
  const c = run.ctl = new AbortController(); let to = 0, out = "", ended = false; const alive = (ms) => { clearTimeout(to); to = setTimeout(() => c.abort(), ms); }; alive(90000);
  const tok = run.chat.tokens = run.chat.tokens || { in: 0, out: 0 };
  try {
    // Kein Wort nach 15 s (im Gespräch 4 s): dieselbe Frage zusätzlich auf dem anderen Weg, die erste mit Text gewinnt.
    const r = await kit.openStream(CFG.fn + "/v1-messages", { method: "POST",
      headers: { "content-type": "application/json", "x-api-key": cfg.key, "anthropic-version": "2023-06-01", "x-mythos-client": "app" } },
      { model: run.model, route: run.route || undefined, skills: skillsLive || undefined, effort: run.voice ? "low" : wireEffort(), task_id: run.taskId, max_tokens: run.voice ? 500 : wireTokens(), system: system, messages: kit.lastTurn(messages, { form3d: form3d() }), stream: true, weather: cfg.weatherPlace ? { place: cfg.weatherPlace } : undefined }, { wait: run.voice ? 4000 : 15000, signal: c.signal, onLight: (on) => { const t = run.id && !run.voice && kit.lightNote(famName(fams().find((x) => x.id === String(run.model).split(":")[0])), on, run.light); run.light = on; if (t) { addTo(run.chat, "interim", t); if (run.chat === chat) renderChat(); } } });
    if (!r.ok) { const j = await r.json().catch(() => ({})); const e = new Error((j.error && j.error.message) || ("HTTP " + r.status)); e.status = r.status; throw e; }
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = "", think = "", measured = null;
    let looped = false;
    while (!looped) { const x = await rd.read(); if (x.done) break; buf += dec.decode(x.value, { stream: true }); let i;
      while ((i = buf.indexOf("\n")) !== -1) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!l.startsWith("data:")) continue; let p; try { p = JSON.parse(l.slice(5)); } catch (e) { continue; }
        if (p.type === "error") { const e = new Error((p.error && p.error.message) || "Überlastet"); e.status = 529; throw e; }
        if (p.type === "mythos_task") run.taskId = p.task_id;
        if (p.type === "mythos_weather" && p.weather) run.weather = p.weather;
        if (p.type === "message_stop") ended = true;
        if (p.type === "message_delta" && p.usage) measured = p.usage;
        // Sichtbare Gedanken: kommen als eigener Block VOR der Antwort.
        
        if (p.delta && p.delta.text) { alive(30000); out += p.delta.text; if (run.guard && out.length < 7000) { const f = kit.rewriteOf(out, messages); if (f && !run.guard.has(f)) { run.guard.add(f); const e = new Error("Schreibt neu"); e.rewrite = f; rd.cancel().catch(() => {}); throw e; } }
          // Das Modell hängt in einer Schleife: sofort aufhören und mit dem brauchbaren Teil weiterarbeiten.
          const good = kit.runaway(out); if (good != null) { out = good; ended = looped = true; rd.cancel().catch(() => {}); break; }
          if (onText) onText(out); } } }
    if (!out.trim()) throw new Error("Leere Antwort");
    if (measured && measured.measured) { tok.in += measured.input_tokens || 0; tok.out += measured.output_tokens || 0; }
    else tok.unknown = (tok.unknown || 0) + 1;
    renderTokens();
    if (!ended || kit.cutOff(out)) { const e = new Error("Antwort unterbrochen"); e.cut = true; throw e; }
    return { text: out, think };
  } catch (e) { if (out.trim() && !e.rewrite) e.partial = out; throw e; }
  finally { clearTimeout(to); }
}
/** Warten, bis die Zeit um ist, der Nutzer stoppt oder das Internet zurückkommt. */
async function pauseRun(run, ms) {
  const off = !navigator.onLine, end = Date.now() + ms;
  while (!run.stopped && Date.now() < end) { if (off && navigator.onLine) break; await new Promise((r) => setTimeout(r, 250)); }
}
async function call(run, h, system, onText, onThink) {
  // Eine Aufgabe gibt nie von selbst auf: Netz weg, Server überlastet, Limit – warten und an derselben Stelle weiterschreiben.
  const tries = run.id ? Infinity : 6; let got = "", joins = 0; const extra = [];
  if (run.id && !run.guard) run.guard = new Set(); // Dateien, bei denen schon einmal „nicht neu schreiben“ gesagt wurde
  for (let a = 0; a < tries; a++) {
    if (run.stopped) throw new Error("Gestoppt");
    try {
      const msgs = compact(h, Math.min(2, Math.floor(a / 2))).concat(extra), r = await once(run, got ? msgs.concat([{ role: "assistant", content: got }, { role: "user", content: kit.CONTINUE }]) : msgs, system, (t) => { if (onText) onText(got ? kit.joinCut(got, t) : t); }, onThink);
      return got ? { text: kit.joinCut(got, r.text), think: r.think } : r;
    } catch (e) {
      if (run.stopped) throw e;
      if (e.rewrite) { extra.push({ role: "assistant", content: "Ich schreibe " + e.rewrite + " neu …" }, { role: "user", content: kit.rewriteFix(e.rewrite) }); got = ""; a = -1; continue; }
      if (e.partial && (e.partial.length > 200 || got)) {
        const next = kit.joinCut(got, e.partial), grew = next.length > got.length + 40; got = next;
        // Schon vollständig (nur das Ende-Zeichen fehlte) oder nach vielen Anläufen: mit dem arbeiten, was da ist.
        if (!kit.cutOff(got) || ++joins > 8) return { text: got, think: "" };
        if (grew) { a = 0; continue; }
      }
      if (e.status === 401) throw new Error("Anmeldung abgelaufen – bitte abmelden und neu anmelden.");
      if (e.status === 403 || /mit Mythos Pro/i.test(e.message)) { const pe = new Error(e.message || "Mythos Code gibt es mit Mythos Pro."); pe.limit = true; throw pe; }
      // Token-Limit: neue Aufgaben klar ablehnen, laufende warten und machen von selbst weiter, sobald wieder etwas frei ist.
      if (/Limit ist erreicht|Daily limit/i.test(e.message)) {
        if (!run.steps && !run.resumed) { const le = new Error(/Daily/i.test(e.message) ? "Tageslimit erreicht – mit Pro unbegrenzt." : "Limit erreicht – " + e.message); le.limit = true; throw le; }
        run.phase = "Limit erreicht – geht von selbst weiter, sobald es wieder frei ist"; schedulePaint(run);
        await pauseRun(run, 300000); run.phase = ""; continue;
      }
      // KI kurz nicht erreichbar (auch „nicht konfiguriert“/Guthaben – oft nur ein Aussetzer):
      // still 20 s warten, im Protokoll „Gerade nicht erreichbar“ zeigen, dann einfach weitermachen.
      const outage = /nicht konfiguriert|nicht erreichbar|Guthaben|überlastet|Überlastet|HTTP 5\d\d|Failed to fetch|NetworkError|aborted/i.test(e.message) || (e.status >= 500);
      const wait = outage ? Math.min(60000, 4000 * (a + 1)) : Math.min(30000, 1500 * (a + 1));
      if ((outage || a >= 2) && run.chat) {
        const until = Date.now() + wait;
        const tick = () => { const s2 = Math.max(0, Math.ceil((until - Date.now()) / 1000)); run.phase = "Gerade nicht erreichbar – neuer Versuch in " + s2 + " s"; schedulePaint && schedulePaint(run); };
        tick(); var phaseTimer = setInterval(tick, 1000);
      }
      await pauseRun(run, wait);
      if (typeof phaseTimer !== "undefined") clearInterval(phaseTimer);
      run.phase = "";
    }
  }
  throw new Error("Mythos ist gerade nicht erreichbar – bitte gleich nochmal versuchen.");
}
// Einzelne Anfrage außerhalb einer Aufgabe (z. B. Commit-Nachricht).
const quickCall = async (content, system) => (await call({ stopped: false, ctl: null, model: normModel(cfg.model), chat: chat }, [{ role: "user", content: content }], system)).text;
let lastUsage = null;
async function usage() { try { const j = await (await post("cli-auth", { action: "usage", api_key: cfg.key })).json();
  lastUsage = j;
  window.__adTier = j.admin ? "admin" : (j.tier || "free");
  try { renderProfile(); } catch { /* egal */ }
  if (j.tokens) { const u = j.tokens.usage, l = j.tokens.limits; const fmtLimit = (k) => fmtTok(u[k]) + " / " + (l[k] == null ? "∞" : fmtTok(l[k]));
    // Kurz in der Kopfzeile (nur die Woche), alles Weitere im Tooltip und per Klick.
    $("usage").textContent = "Woche " + (l.week == null ? fmtTok(u.week) : fmtLimit("week"));
    $("usage").title = "MythosAI-Tokens · Stunde " + fmtLimit("hour") + " · Woche " + fmtLimit("week") + " · Monat " + fmtLimit("month");
  } else $("usage").textContent = "Verbrauch nicht verfügbar"; } catch (e) {} }
// „Nutzung“ wie bei Claude: Klick auf den Verbrauch zeigt Balken pro Zeitfenster.
function showUsage() {
  const j = lastUsage, t = j && j.tokens;
  const bg = document.createElement("div");
  bg.style.cssText = "position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px";
  const box = document.createElement("div");
  box.style.cssText = "max-width:480px;width:100%;background:var(--panel,#141414);border:1px solid var(--line2,rgba(255,255,255,.12));border-radius:18px;padding:22px 24px";
  const h = document.createElement("div"); h.style.cssText = "font-size:18px;font-weight:650"; h.textContent = "Nutzung";
  const sub = document.createElement("div"); sub.style.cssText = "opacity:.6;font-size:13px;margin:2px 0 18px";
  sub.textContent = t ? "Plan: " + ({ free: "Free", plus: "Plus", pro: "Pro", ultra: "Ultra", admin: "Admin" }[t.tier] || t.tier) + " · MythosAI-Tokens über Website, App, CLI und API" : "Verbrauch gerade nicht abrufbar.";
  box.append(h, sub);
  if (t) [["hour", "Aktuelle Stunde", "letzte 60 Minuten"], ["week", "Diese Woche", "letzte 7 Tage"], ["month", "Dieser Monat", "letzte 30 Tage"]].forEach(([k, label, hint]) => {
    const used = Number(t.usage[k] || 0), lim = t.limits[k], pct = lim ? Math.min(100, used / lim * 100) : 0;
    const row = document.createElement("div"); row.style.marginBottom = "18px";
    const top = document.createElement("div"); top.style.cssText = "display:flex;justify-content:space-between;gap:10px;font-size:14px";
    const l = document.createElement("div"); l.innerHTML = "<b style='font-weight:600'></b><div style='opacity:.55;font-size:12px'></div>"; l.firstChild.textContent = label; l.lastChild.textContent = "Rollierend – " + hint;
    const r = document.createElement("div"); r.textContent = lim ? Math.round(pct) + " % genutzt" : "kein Limit"; r.style.opacity = lim ? "1" : ".55";
    top.append(l, r);
    const bar = document.createElement("div"); bar.style.cssText = "height:8px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden;margin:7px 0 4px";
    const fill = document.createElement("div"); fill.style.cssText = "height:100%;border-radius:99px;background:" + (pct >= 90 ? "#ef4444" : pct >= 70 ? "#f59e0b" : "#fff") + ";width:" + (lim ? Math.max(pct, used ? 1.5 : 0) : 0) + "%";
    bar.appendChild(fill);
    const n = document.createElement("div"); n.style.cssText = "font-size:12px;opacity:.55"; n.textContent = fmtTok(used) + (lim ? " von " + fmtTok(lim) : "") + " Tokens";
    row.append(top, bar, n); box.appendChild(row);
  });
  const ok = document.createElement("button"); ok.type = "button"; ok.textContent = "Schließen";
  ok.style.cssText = "border:0;border-radius:10px;padding:8px 16px;font:inherit;font-weight:600;cursor:pointer;background:#fff;color:#0a0a0a";
  const close = () => bg.remove(); ok.onclick = close; bg.onclick = (e) => { if (e.target === bg) close(); };
  box.appendChild(ok); bg.appendChild(box); document.body.appendChild(bg);
  usage().catch(() => {});
}
// ---------- Profil unten in der Seitenleiste (wie auf der Website / bei Claude) ----------
function renderProfile() {
  const side = $("side"); if (!side) return;
  let p = document.getElementById("profileBox");
  if (!p) {
    p = el("button", "", ""); p.id = "profileBox"; p.type = "button";
    p.style.cssText = "margin-top:auto;position:sticky;bottom:0;display:flex;align-items:center;gap:10px;width:100%;padding:12px 10px;border:0;border-top:1px solid var(--line,rgba(255,255,255,.08));background:var(--bg,#0a0a0a);color:inherit;font:inherit;text-align:left;cursor:pointer";
    p.onclick = (e) => { e.stopPropagation(); profileMenu(p); };
    side.appendChild(p);
  }
  const name = cfg.name || "Mythos-Nutzer", tier = { free: "Free", plus: "Plus", pro: "Pro", ultra: "Ultra", admin: "Admin" }[window.__adTier] || "";
  p.textContent = "";
  const av = el("span", "", name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase());
  av.style.cssText = "width:32px;height:32px;border-radius:50%;background:#fff;color:#0a0a0a;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;flex-shrink:0";
  const t = el("span", ""); t.style.cssText = "min-width:0;display:flex;flex-direction:column;line-height:1.25";
  const n = el("span", "", name); n.style.cssText = "font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
  const s2 = el("span", "", tier); s2.style.cssText = "font-size:12px;opacity:.55";
  t.append(n, s2); p.append(av, t);
}
function profileMenu(anchor) {
  const old = document.getElementById("profileMenu"); if (old) { old.remove(); return; }
  const m = el("div", "glass"); m.id = "profileMenu";
  const r = anchor.getBoundingClientRect();
  m.style.cssText = "position:fixed;z-index:1500;left:" + (r.left + 8) + "px;bottom:" + (innerHeight - r.top + 6) + "px;width:" + Math.max(220, r.width - 16) + "px;padding:6px;border-radius:14px;display:flex;flex-direction:column;gap:2px";
  const item = (label, fn) => { const b = el("button", "", label); b.type = "button"; b.style.cssText = "border:0;background:none;color:inherit;font:inherit;font-size:14px;text-align:left;padding:9px 10px;border-radius:9px;cursor:pointer"; b.onmouseenter = () => { b.style.background = "rgba(255,255,255,.07)"; }; b.onmouseleave = () => { b.style.background = "none"; }; b.onclick = () => { m.remove(); fn(); }; m.appendChild(b); };
  item("📊  Nutzung", showUsage);
  item("⚙  Anpassungen", () => $("navCust").click());
  item("🎨  Farbdesign", () => window.openThemePanel());
  item("◐  Helles / dunkles Design", () => $("btnTheme").click());
  item("⬆  Nach Updates suchen", () => { window.mythos.update.check().catch(() => {}); note("Suche nach Updates …"); });
  item("↪  Abmelden", () => $("btnOut").click());
  document.body.appendChild(m);
  setTimeout(() => document.addEventListener("click", () => m.remove(), { once: true }), 0);
}
setTimeout(renderProfile, 0);
setTimeout(() => { const u = $("usage"); if (u) { u.style.cursor = "pointer"; u.title = "Nutzung anzeigen"; u.onclick = showUsage; } }, 0);
function renderTokens() {
  const t = (chat && chat.tokens) || { in: 0, out: 0 };
  $("tokens").textContent = fmtTok(t.in + t.out) + " MythosAI Tokens" + (t.unknown ? " + unbekannt" : "");
  $("tokens").title = "Gemessen für diesen Chat: " + fmtTok(t.in) + " Eingabe + " + fmtTok(t.out) + " Ausgabe" + (t.unknown ? "; Anbieterwerte fehlen für " + t.unknown + " Aufrufe" : "");
}
// Antwort live mitlesen: sichtbarer Text ohne <tool>-Block (auch nicht halb angefangen).
const pb0 = (out) => /<tool(?:_call|_use)?[\s>]/i.test(String(out || ""));
function visibleText(full) {
  full = kit.hideOpenCall(stripModus(full), TOOL_NAMES);
  const k = full.search(/<tool(?:_call|_use)?[\s>]/i); if (k >= 0) return full.slice(0, k);
  // Halb angefangenes Tag am Ende („<to“, „<tool_ca“) noch nicht zeigen.
  const p = full.match(/<(?:t(?:o(?:o(?:l(?:_(?:c(?:a(?:l(?:l)?)?)?|u(?:s(?:e)?)?)?)?)?)?)?)?$/i);
  return p ? full.slice(0, p.index) : full;
}
// Live-Status aus der Antwort, z. B. „Schreibt src/main.js · 12 KB“ (wie streamActivity in tools.js).
function streamActivity(full) {
  if (!full) return "";
  const o = openCall(full); if (!o) return "";
  const kb = (o.size / 1024).toFixed(1).replace(".", ",") + " KB", name = o.name, path = o.path;
  if (name === "write" || name === "edit") return (name === "write" ? "Schreibt " : "Ändert ") + (path || "eine Datei") + " · " + kb;
  if (name === "run") return "Bereitet Befehl vor: " + o.cmd.slice(0, 60);
  return "Bereitet " + (name || "Werkzeug") + " vor …";
}

// ---------- Senden, Warteschlange & Stoppen ----------
function setBusyUI() {
  const b = isBusy(chat), s = $("btnSend"), r = runOf(chat);
  s.textContent = b ? "■" : "↑"; s.title = b ? "Stoppen (Esc)" : "Senden"; s.classList.toggle("stop", b); s.disabled = !!(r && r.stopped);
  $("timer").classList.toggle("busy", b); document.body.classList.toggle("busy", b);
  if (!b) $("timer").textContent = "⏱ " + ((chat && chat.lastTook) || "0s");
  $("inp").placeholder = b ? "Nachricht an Mythos – wartet oben und wird beim nächsten Schritt gelesen" : "Was soll Mythos bauen?  ( / = Befehle )";
  grow(); renderResume();
}
function stop(c) {
  const run = runOf(c || chat); if (!run || run.stopped) return;
  run.stopped = true; if (run.chat === chat) $("btnSend").disabled = true;
  if (run.ctl) run.ctl.abort(); window.mythos.abort(run.id);
  (run.subs || []).forEach((s) => { if (s.ctl) s.ctl.abort(); window.mythos.abort(s.id); });
}
function setAuto(on) { $("auto").checked = !!on; cfg.auto = !!on; window.mythos.setCfg(cfg); paintModePill(); }
// "Auto"-Knopf im Eingabefeld (wie bei Lovable): Auto = Vollzugriff, Fragen = vor Änderungen nachfragen.
function paintModePill() { const p = $("modePill"); if (p) { p.textContent = $("auto").checked ? "Auto" : "Fragen"; p.title = $("auto").checked ? "Mythos arbeitet ohne Nachfragen (klicken zum Umschalten)" : "Mythos fragt vor Befehlen und Änderungen (klicken zum Umschalten)"; } }
// Neue Nutzer-Nachricht anhängen (beim Bearbeiten wird der Chat vorher ab dort abgeschnitten).
function pushUser(c, display, content, extra) {
  if (c === chat && editing != null) { const it = c.view[editing]; c.history.length = it.h; c.view.length = editing; editing = null; renderEdit(); renderChat(); }
  if (!c.history.length) { c.title = (extra.q || display).replace(/\s+/g, " ").slice(0, 48); c.autoTitle = c.title; c.folder = c.folder || cfg.folder || ""; }
  addTo(c, "u", display, Object.assign({ h: c.history.length }, extra));
  const images = (extra.att || []).filter((a) => a.image).map((a) => a.image);
  c.history.push(images.length ? { role: "user", content: content, images: images } : { role: "user", content: content });
}
async function send() { follow = true;
  let q = $("inp").value.trim(); if (!q && !attach.length) return;
  // Ein eingefügter GitHub-Token wird gespeichert und geht nie mit der Nachricht raus.
  const secret = kit.takeToken(q); if (secret.token) { q = secret.text; keepGithub(secret.token); }
  $("inp").value = ""; grow(); renderSlash();
  $("btnImproveUndo").style.display = "none"; $("improvebar").classList.remove("show"); improveUndo = "";
  if (!q.startsWith("/")) attach = attach.concat(await resolveMentions(q));
  const item = { q: q || "Schau dir die angehängten Dateien an.", att: attach };
  attach = []; renderFiles();
  // Mythos arbeitet noch: Nachricht wartet sichtbar über dem Eingabefeld. Beim nächsten Arbeitsschritt
  // liest Mythos sie (wie bei Claude); ist er vorher fertig, wird sie danach ganz normal abgeschickt.
  if (isBusy(chat)) {
    if (runOf(chat) && !item.att.length && !q.startsWith("/")) return sideTalk(chat, q);
    item.at = Date.now(); (chat.queue = chat.queue || []).push(item); renderQueue(); return;
  }
  submit(chat, item.q, item.att);
}
/** Zwischennachricht: Ein kleines schnelles Modell antwortet sofort, die Arbeit läuft daneben weiter. Ein Wunsch geht beim nächsten Schritt an den Coder. */
async function sideTalk(c, q) {
  const main = runOf(c), direct = kit.sideWish(q); addTo(c, "u", q);
  if (direct) (main.inject = main.inject || []).push({ q: q, att: [], side: true });
  const users = c.view.map((v, i) => (v.cls === "u" ? i : -1)).filter((i) => i >= 0), from = users.length > 1 ? users[0] : -1;
  const done = c.view.slice(from + 1).filter((v) => (v.cls === "a" || v.cls === "interim") && v.text && !v.side).slice(-4).map((v) => v.text);
  const wish = String((c.history.filter((m) => m.role === "user" && !/^\s*(?:Werkzeug-Ergebnis|ARBEITSWEISE|ZWISCHENNACHRICHT|\()/.test(String(m.content))).pop() || {}).content || "");
  const run = { chat: c, model: "v1:instant", voice: true, stopped: false }; let out = "";
  try {
    out = await Promise.race([once(run, [{ role: "user", content: q }], kit.sideRules({ wish: wish, doing: main.phase || "", done: done }), () => {}).then((r) => r.text, (e) => e.partial || ""), new Promise((r) => setTimeout(() => r(""), 10000))]);
  } catch (e) { out = ""; }
  if (run.ctl) run.ctl.abort();
  const said = kit.sideSplit(out, q), before = main.lastText; addTo(c, "a", said.text, { side: true }); main.lastText = before;
  const live = runOf(c);
  if (said.task && !direct) { if (live && !live.stopped) (live.inject = live.inject || []).push({ q: q, att: [], side: true }); else if (!isBusy(c) && !main.stopped) { c.history.push({ role: "user", content: q }); runAgent(c, { fresh: true }); } }
  else if (direct && !live && !main.stopped && (main.inject || []).some((it) => it.q === q)) { main.inject = []; c.history.push({ role: "user", content: q }); runAgent(c, { fresh: true }); }
  saveChat(c);
}
function submit(c, q, att, opts) {
  if (kitSubmit(c, q, att || [])) return;
  if (q.startsWith("/")) return c === chat ? command(q) : noteTo(c, "Befehl übersprungen: " + q);
  // Eingefügte lange Texte: an der Stelle des Platzhalters „[Eingefügt #1]“ einsetzen (wie bei Claude).
  let content = q;
  const pasted = att.filter((f) => f.pasted);
  pasted.forEach((f) => { const tag = "[" + f.name + "]"; const block = "\n<eingefügter-text name=\"" + f.name + "\">\n" + f.content + "\n</eingefügter-text>\n"; if (content.includes(tag)) { content = content.split(tag).join(block); f.used = true; } });
  const files = att.filter((f) => !f.image && !(f.pasted && f.used));
  if (files.length) content += "\n\nHochgeladene Dateien:\n" + files.map((f) => "### " + f.name + "\n" + f.content).join("\n\n");
  pushUser(c, q + (files.length ? "\n📎 " + files.map((f) => f.name).join(", ") : ""), content, { q: q, att: att });
  runAgent(c, opts || { fresh: true });
}
function renderQueue() {
  const bar = $("queuebar"), q = (chat && chat.queue) || [];
  bar.textContent = ""; bar.style.display = q.length ? "flex" : "none"; if (!q.length) return;
  const busy = isBusy(chat);
  bar.appendChild(el("div", "qhead", busy ? "Wartet – Mythos liest " + (q.length === 1 ? "sie" : "sie alle") + " beim nächsten Schritt" : q.length + " wartende Nachricht" + (q.length === 1 ? "" : "en")));
  q.forEach((it, i) => {
    const row = el("div", "qitem"); const t = el("div", "qtext", it.q); t.title = it.q;
    const edit = el("button", "x", "✎"); edit.title = "Zurück ins Eingabefeld holen";
    edit.onclick = () => { q.splice(i, 1); $("inp").value = it.q; attach = attach.concat(it.att || []); renderFiles(); grow(); $("inp").focus(); renderQueue(); };
    const del = el("button", "x", "✕"); del.title = "Entfernen";
    del.onclick = () => { q.splice(i, 1); renderQueue(); };
    row.append(el("span", "qdot"), t, edit, del); bar.appendChild(row);
  });
  if (!busy) { const go = el("button", "chip", "▶ Jetzt abschicken"); go.onclick = () => processQueue(chat); bar.appendChild(go); }
}
function processQueue(c) { if (isBusy(c) || !c.queue || !c.queue.length) return; const it = c.queue.shift(); if (c === chat) renderQueue(); submit(c, it.q, it.att); }

function toolLabel(t) {
  if (t.name === "run") return "⚙ run " + t.cmd;
  if (t.name === "start") return "▶ startet im Hintergrund: " + t.cmd;
  if (t.name === "serve") return "🌐 Webserver für " + (t.path || ".");
  if (t.name === "check") return "🔍 prüft Seite " + (t.url || t.path || "");
  if (t.name === "github") return "github " + (t.do || "clone") + " " + (t.repo || t.message || t.path || "");
  if (t.name === "verify") return "🧪 prüft Projekt (Build, Typecheck, Tests …)";
  if (t.name === "logs") return "📜 Logs " + (t.id || "");
  if (t.name === "stop") return "■ stoppt " + (t.id || "");
  if (t.name === "glob") return "🔎 Dateien finden: " + (t.pattern || "*");
  if (t.name === "read" && Array.isArray(t.paths)) return "📖 liest " + t.paths.length + " Dateien: " + t.paths.slice(0, 4).join(", ");
  if (t.name === "search") return "🔎 search /" + t.pattern + "/" + (t.glob ? " " + t.glob : "");
  if (t.name === "edit" || t.name === "write") return "✎ " + t.name + " " + t.path;
  if (t.name === "websearch") return "🌐 websearch " + t.query;
  if (t.name === "fetch") return "🌐 fetch " + t.url;
  if (t.name === "mcp") return "🔌 " + t.server + " / " + t.tool;
  if (t.name === "todo") return "📋 Aufgabenliste";
  if (t.name === "swarm") return "team Blender-Schwarm mit " + ((t.parts || []).length || "mehreren") + " Teilen";
  if (t.name === "pc") {
    const d = String(t.do || "see"), w = t.on || t.target || (t.id != null ? "Element " + t.id : "");
    return d === "open" ? "PC öffnet " + (t.app || "") : d === "click" ? "PC klickt " + (w || "auf eine Stelle") : d === "type" ? "PC schreibt " + String(t.text || "").replace(/\s+/g, " ").slice(0, 80) : d === "key" ? "PC Taste " + (t.keys || t.key || "") : d === "shot" ? "PC sieht sich den Bildschirm an" : d === "windows" ? "PC sucht das Fenster" : d === "wait" ? "PC wartet kurz" : d === "scroll" ? "PC scrollt" : "PC liest " + (t.app || "das Fenster");
  }
  if (t.name === "cloud") return "☁ Mythos Cloud verbinden: " + (t.app || "App");
  if (t.name === "skill") return "📘 Skill " + ((findSkill(knownSkills, t.id || t.skill) || {}).name || t.id || "");
  if (t.name === "image") return "Bild: " + String(t.prompt || t.path || "").slice(0, 160);
  return "⚙ " + t.name + " " + (t.path || "");
}
const needsConfirm = (t) => ["run", "start", "verify", "write", "edit", "mcp", "cloud", "swarm"].includes(t.name) || (t.name === "github" && /^(?:clone|push|pull|pr)$/.test(t.do || "clone")) || (t.name === "image" && !!t.path);
/** Werkzeug-Ergebnis in den Verlauf; Screenshots nur in der neuesten Seitenprüfung mitschicken (spart Tokens). */
function pushResult(hist, r, extra, o) {
  const text = (o && o.label || "Werkzeug-Ergebnis:\n") + r.result + (extra || ""), batch = !!(o && o.batch);
  if (!r.image) { hist.push({ role: "user", batch, content: text }); return; }
  hist.forEach((m) => { if (m.shot) { delete m.images; delete m.shot; } });
  const many = r.images && r.images.length > 1;
  hist.push({ role: "user", batch, content: text + (many
    ? r.shotNote ? "\n\n(" + r.images.length + " Bilder anbei – sieh sie dir genau an.)" : "\n\n(" + r.images.length + " Screenshots anbei, in der Reihenfolge aus dem Bericht – sieh dir JEDEN genau an, besonders die aus dem Spiel: Ist alles da, was der Nutzer verlangt hat? Leer, schwarz, kaputt oder unvollständig → weiterbauen und erneut prüfen.)"
    : r.shotNote ? "\n\n(Bild anbei – sieh es dir genau an: Passt es zu dem, was der Nutzer will? Sonst verbessern.)" : "\n\n(Screenshot der Seite anbei – sieh ihn dir genau an: Sieht sie so aus, wie der Nutzer es will? Leer, kaputt oder unschön → beheben.)"), images: many ? r.images : [r.image], shot: true });
}
/** Seitenprüfung im Chat zeigen. */
function showCheck(c, r) {
  const ok = /ERGEBNIS: ✓/.test(r.result || "");
  addTo(c, "check", String(r.result || "").slice(0, 4000), { ok: ok, url: r.url || "", src: r.image ? "data:" + r.image.media_type + ";base64," + r.image.data : "" });
}
// Mythos Cloud: Backend + KI-Gateway für die gebaute App verbinden, dann mythos-cloud.js ins Projekt schreiben.
async function runTool(t, folder, id) {
  if (t.name === "publish") {
    if (!cfg.key) return { result: "FEHLER: Nicht angemeldet – Veröffentlichen braucht ein Mythos-Pro-Konto. NICHT behaupten, es sei veröffentlicht." };
    const b = await window.mythos.tool(t, folder, id);
    if (!b.bundle) return b;
    const slug = String(t.slug || base(t.path && t.path !== "." ? t.path : folder || "") || "meine-app");
    const r = await post("cli-auth", { action: "publish_app", api_key: cfg.key, slug, title: t.title || slug, html: b.bundle.html });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) return { result: "FEHLER beim Veröffentlichen: " + (j.error || "HTTP " + r.status) + " – sag dem Nutzer ehrlich, dass es NICHT online ist." };
    return { result: "✓ Veröffentlicht (" + Math.round(b.bundle.size / 1024) + " KB): " + j.url + (b.bundle.notes && b.bundle.notes.length ? "\nHinweise: " + b.bundle.notes.join("; ") : ""), link: j.url };
  }
  if (t.name !== "cloud") return window.mythos.tool(t, folder, id);
  if (!cfg.key) return { result: "FEHLER: Nicht angemeldet – Mythos Cloud braucht ein Mythos-Konto." };
  const r = await post("app-cloud", { action: "connect", api_key: cfg.key, name: String(t.app || base(folder || "") || "Meine App") });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.client_js) return { result: "FEHLER: Mythos Cloud: " + (j.error || "HTTP " + r.status) };
  const w = await window.mythos.tool({ name: "write", path: (t.path = t.path || j.file), content: j.client_js }, folder, id);
  return { ...w, result: w.result + "\n\n" + j.guide };
}
const autoTestOn = (folder) => !!(folder && cfg.autoTest && cfg.autoTest[folder]);

/** Zusatz zur Selbstprüfung: welcher Ordner, und was ein ✓ wirklich bedeutet. */
const PRUEF_HINWEIS = (tracker) => (tracker.projectDir() ? "\nDein Projektordner ist „" + tracker.projectDir() + "“ – verify mit {\"path\":\"" + tracker.projectDir() + "\"}." : "") +
  "\nWICHTIG: check ✓ heißt nur „lädt ohne Fehler“. Ob es GUT aussieht und funktioniert, siehst du am Screenshot und am Tastatur-Test – beschreibe ehrlich, was du siehst. Schreib danach KEINEN neuen langen Abschlussbericht, sondern nur, was sich geändert hat (1–3 Sätze)." + FERTIG_HINWEIS;
/** Die letzte echte Bitte des Nutzers (ohne Werkzeug-Ergebnisse und automatische Hinweise). */
const question0 = (c) => String(((c.history || []).filter((m) => m.role === "user" && !/^(?:Werkzeug-Ergebnis|ARBEITSWEISE|Bevor du fertig|Es sind noch|Noch nicht fertig|Die Tests|Weiter: |Zusammenfassung des bisherigen)/.test(String(m.content || ""))).pop() || {}).content || "");
async function runAgent(c, opts) {
  if (runs.has(c.id)) return;
  const run = { id: "run-" + c.id + "-" + Date.now(), chat: c, stopped: false, ctl: null, t0: Date.now(), stream: "", out: null, els: {}, phase: "", activity: [], tok0: chatTokens(c),
    folder: c.folder || cfg.folder || "", model: normModel(cfg.model) };
  runs.set(c.id, run); c.unfinished = true; c.running = true; c.folder = run.folder;
  if (opts && opts.resume) { run.resumed = true; run.taskId = c.taskId; }
  window.mythos.working(true);
  if (c === chat) setBusyUI();
  renderSide(); saveChat(c);
  run.git = run.folder ? await window.mythos.git.info(run.folder).catch(() => null) : null;
  await loadRunSkills(run);
  if (question0(c)) autoSkills(run, c, question0(c));
  const picked = opts && opts.skill && (findSkill(run.skillList, opts.skill) || findSkill(run.skillList, opts.skillName));
  if (picked) { c.skills = addSkills(c.skills, [picked], true).list; skillStep(c, picked); }
  // /goal hat kein Schrittlimit: es endet nur, wenn das Ziel erreicht ist oder der Nutzer stoppt.
  const goal = c.goal || "", max = goal ? Infinity : 2000, autoTest = autoTestOn(run.folder);
  // pushOn: wie oft Mythos bei offenen Punkten/Prüfungen selbst weitergemacht hat, bevor es dich fragt.
  let queue = [], batch = 0, lastOut = "", pushOn = 0, autoNext = 0, reqChecked = false, audits = 0, auditLeft = [], proof = {}, fresh = 0;
  // Ziel-Modus: was seit dem letzten Anstoß wirklich passiert ist (Werkzeug, Bild) und was schon gesagt wurde.
  const goalSeen = { tools: 0, image: false, before: [], weak: 0, claims: 0 };
  let steps = 0, nudges = 0, finished = false, reached = false, summary = "", changed = false, testRounds = 0, testCmd = null, toolFails = 0, parked = null;
  const tracker = verifyTracker();
  const question = String((c.history.filter((m) => m.role === "user").pop() || {}).content || "");
  const openTodos = () => { const it = run.todoItem; return it && it.items ? it.items.filter((x) => !x.done) : []; };
  const takeInject = () => {
    // Wartende Nachrichten aus der Warteschlange (keine /Befehle) jetzt einbringen – sichtbar als normale Nachricht.
    const waiting = (c.queue || []).filter((it) => !String(it.q || "").startsWith("/"));
    if (waiting.length) {
      c.queue = (c.queue || []).filter((it) => String(it.q || "").startsWith("/"));
      waiting.forEach((it) => addTo(c, "u", it.q + ((it.att || []).filter((f) => !f.image).length ? "\n📎 " + it.att.filter((f) => !f.image).map((f) => f.name).join(", ") : "")));
      run.inject = (run.inject || []).concat(waiting);
      if (c === chat) renderQueue();
      activityPush(run, "💬", waiting.length === 1 ? "Deine Nachricht gelesen" : waiting.length + " Nachrichten gelesen");
    }
    const inj = run.inject || []; run.inject = [];
    if (inj.length) autoSkills(run, c, inj.map((it) => it.q || "").join("\n"));
    inj.forEach((it) => { const files = (it.att || []).filter((f) => !f.image);
      c.history.push({ role: "user", content: it.side ? kit.sideNote([it.q]).trim() : "ZWISCHENNACHRICHT DES NUTZERS (hat Vorrang): Beginne deine nächste Antwort mit einer direkten Antwort darauf – beantworte die Frage bzw. sag in 1–2 Sätzen, was du jetzt änderst. Erst danach weiterarbeiten (mit angepasstem Plan). Nicht stillschweigend übergehen.\n\nNachricht: " + it.q + (files.length ? "\n\n" + files.map((f) => "### " + f.name + "\n" + f.content).join("\n\n") : "") }); });
    return inj.length; };
  const ask = async () => {
    const sys = await systemPrompt(run);
    run.asking = true; if (run.phase) activityPush(run, "◇", run.phase);
    try { return await call(run, c.history, sys, (full) => { run.stream = full; schedulePaint(run); }); }
    finally { run.stream = ""; run.asking = false; paintRun(run); }
  };
  try {
    // Multi-Agent: neue Aufgaben erst aufteilen und parallel bearbeiten lassen.
    if (opts && opts.fresh && cfg.multi && await multiAgentPhase(run, c)) changed = true;
    if (opts && opts.fresh) c.history.push({ role: "user", content: "ARBEITSWEISE (nur wenn es eine große Aufgabe ist, <modus>gross</modus> – bei <modus>kurz</modus> einfach direkt antworten): Lege zuerst mit dem todo-Werkzeug einen Plan an. Untersuche das Projekt (ls/search/read), bevor du änderst. Ändere gezielt und vollständig. Wenn ein Befehl oder Werkzeug fehlschlägt: Ursache lesen, anderen Weg probieren – nie aufgeben. Prüfe am Ende wirklich: verify (Build/Typecheck/Tests) und bei Webseiten serve/start + check. Server immer mit start, nie mit run. Höre erst auf, wenn ALLES erledigt und geprüft ist, und antworte dann im Antwortformat." });
    for (; steps < max && !run.stopped; steps++) {
      run.steps = steps;
      if (goal) { c.goalStep = (c.goalStep || 0) + 1; if (c === chat) renderGoal(); }
      // Lange Arbeit (mit oder ohne /goal): Verlauf rechtzeitig zusammenfassen, damit Mythos den Faden nicht verliert.
      let pb, out = lastOut, think = "", said = ""; const queued = queue.length > 0;
      if (queued) pb = Object.assign({ text: "" }, queue.shift());
      else {
      foldResults(c.history);
      await goalCompact(run, c, goal || question); if (run.stopped) break;
      takeInject();
      let res;
      try { res = await ask(); }
      catch (e) {
        if (run.stopped) break;
        if (/Anmeldung|Tageslimit|Limit erreicht|mit Mythos Pro/.test(e.message) || e.limit) throw e;
        ++toolFails;
        // Nicht aufgeben und keine Fehlermeldung in den Chat: still warten und neu ansetzen.
        activityPush(run, "⏸", "Gerade nicht erreichbar – geht gleich weiter");
        run.phase = "Gerade nicht erreichbar – geht gleich weiter"; schedulePaint(run); await pauseRun(run, Math.min(60000, 5000 * toolFails)); run.phase = "";
        steps--; continue;
      }
      toolFails = 0; c.taskId = run.taskId;
      if (run.stopped) break;
      const all = parseToolBlocks(kit.closeTool(res.text)); out = lastOut = all.said; think = res.think;
      c.history.push({ role: "assistant", content: out });
      if (!run.mode) run.mode = modusOf(out) || (pb0(out) ? "gross" : "kurz");
      pb = Object.assign({ tool: null, error: "" }, all.calls[0], { text: all.text }); queue = all.calls.slice(1); batch = all.calls.length;
      said = stripModus(window.MythosWork ? window.MythosWork.strip(pb.text) : pb.text);
      }
      const label = (t) => (batch > 1 && t ? "Werkzeug-Ergebnis [" + (batch - queue.length) + "/" + batch + " " + t.name + " " + String(t.path || t.cmd || t.url || "").slice(0, 60) + "]:\n" : "");
      const drop = () => { const n = queue.length; queue = []; return n ? "\n(Die " + n + " weiteren Schritte aus deiner Antwort sind deshalb NICHT gelaufen. Behebe zuerst das hier und schick sie danach neu.)" : ""; };
      // „[FERTIG]“ nach einer Selbstprüfung: die letzte Antwort gilt, nichts doppelt zeigen.
      const confirmed = !pb.tool && !pb.error && !!parked && FERTIG_RE.test(said), text = confirmed ? "" : said;
      // Text mit Werkzeug = Zwischenstand (normal zeigen). Text OHNE Werkzeug ist eine mögliche Schlussantwort:
      // bei einer Selbstprüfung bleibt sie als normaler Text stehen, und Mythos bestätigt sie mit [FERTIG],
      // damit nicht drei „Abschlussberichte“ hintereinander im Chat stehen.
      const interim = () => { if (text) { addTo(c, "interim", text); parked = c.view[c.view.length - 1]; } };
      if (text && (pb.tool || pb.error)) addTo(c, "a", text);
      if (!pb.tool && !pb.error) {
        if (takeInject()) { interim(); continue; }
        // Team arbeitet noch (oder hat ungelesene Berichte): erst warten und die Ergebnisse zusammenführen.
        if (run.team && run.team.agents.some((a) => a.status === "läuft" || a.status === "wartet" || !a.reported)) {
          interim();
          const r = await teamTool(run, c, { name: "team", action: "wait" });
          c.history.push({ role: "user", content: "Werkzeug-Ergebnis (team wait):\n" + r.result }); saveChat(c); continue;
        }
        // Offene Punkte in der Aufgabenliste -> nicht mittendrin aufhören.
        const open = openTodos();
        if (open.length && nudges < 4) { interim(); nudges++; c.history.push({ role: "user", content: "Es sind noch " + open.length + " Punkte offen: " + open.map((x) => x.text).join("; ") + ". Mach mit dem nächsten Werkzeug weiter. Hake nur wirklich erledigte Punkte ab; blockierte Punkte bleiben offen und werden erklärt." }); saveChat(c); continue; }
        // Selbstprüfung nach Änderungen (gegen oberflächliche Arbeit): verify, bei Webseiten zusätzlich check.
        const vn = tracker.nudge(text, question, audits < 3 && kit.auditNeeded(kit.auditWish(c.history), tracker.lines()) ? 1 : 6);
        if (vn) { interim(); activityPush(run, "🔎", "Arbeit selbst prüfen"); c.history.push({ role: "user", content: vn + PRUEF_HINWEIS(tracker) }); saveChat(c); continue; }
        // Nur angekündigt, ohne ein einziges Werkzeug: sofort loslegen statt aufzuhören.
        const due = run.promised || changed ? "" : kit.promised(question, text);
        if (due) { interim(); run.promised = true; c.history.push({ role: "user", content: due }); saveChat(c); continue; }
        const review = audits < 3 && changed && kit.auditNeeded(kit.auditWish(c.history), tracker.lines());
        if (open.length || tracker.pending() && !review) {
          // Erst selbst weitermachen statt sofort anzuhalten – nur wenn es wirklich festhängt, fragt Mythos dich.
          if (pushOn++ < 6) {
            interim(); activityPush(run, "↻", "Arbeitet weiter – noch nicht alles erledigt");
            c.history.push({ role: "user", content: "Noch nicht fertig: " + (open.length ? open.length + " Punkte offen (" + open.map((x) => x.text).join("; ") + ")" : "die Prüfung (verify/check) steht noch aus") +
              ". Arbeite selbstständig weiter, bis alles erledigt und geprüft ist. Ist etwas wirklich blockiert (z. B. fehlender Zugang oder eine Entscheidung, die nur der Nutzer treffen kann), erkläre es kurz und hake es nicht ab." });
            saveChat(c); continue;
          }
          if (text) addTo(c, "interim", text);
          noteTo(c, "⚠ Noch nicht fertig: Prüfungen oder Aufgaben sind offen. Mit /weiter fortsetzen.");
          break;
        }
        // Mythos hat selbst „[WEITER: …]“ geschrieben: die Aufgabe braucht noch Schritte → ohne Rückfrage weiter.
        const nextStep = window.MythosWork && window.MythosWork.next(out);
        if (nextStep && autoNext < 30) {
          autoNext++; if (text) addTo(c, "a", text);
          activityPush(run, "↻", "Weiter: " + nextStep.slice(0, 80));
          c.history.push({ role: "user", content: "Weiter: " + nextStep }); saveChat(c); continue;
        }
        // /goal: Mythos hat aufgehört, ohne das Ziel als erreicht zu melden -> weiter antreiben.
        const claims = goal && /ZIEL ERREICHT/.test(out), gc = goal ? kit.goalCheck(out.replace(/\[?ZIEL ERREICHT\]?/g, "[ZIEL ERREICHT]"), { step: c.goalStep || 1, before: goalSeen.before, image: goalSeen.image, tool: goalSeen.tools > 0 }) : null;
        if (goal && (!claims || (gc.nudge && goalSeen.claims++ < 3))) {
          if (text) addTo(c, "a", text);
          goalSeen.weak = gc.weak ? goalSeen.weak + 1 : 0; goalSeen.before = goalSeen.before.concat(out).slice(-4);
          // Zehnmal hintereinander nur geredet: anhalten statt endlos Tokens zu verbrauchen.
          if (goalSeen.weak >= 10) { noteTo(c, "🎯 Mythos kommt beim Ziel gerade nicht weiter. Sag kurz, was fehlt, oder mach mit /weiter weiter."); break; }
          if (++nudges % 40 === 0) noteTo(c, "🎯 Mythos hängt beim Ziel – versucht es weiter mit einem anderen Ansatz (Stopp mit Esc).");
          c.history.push({ role: "user", content: kit.goalStep(goal, (c.goalStep || 0) + 1, gc) + "\n" + prompts.nudge }); goalSeen.tools = 0; goalSeen.image = false; saveChat(c); continue;
        }
        // Abnahme: Punkt für Punkt gegen echte Belege, höchstens dreimal.
        if (review) {
          const r = await audit(run, c, tracker, text, auditLeft, proof); if (run.stopped) break;
          audits = r ? audits + 1 : 3; auditLeft = r ? r.open : [];
          if (r) reqChecked = true;
          if (auditLeft.length) { interim(); activityPush(run, "☐", "Noch offen: " + auditLeft.map((x) => x.what).join(" · ").slice(0, 200)); c.history.push({ role: "user", content: kit.auditTask(r, proof.text) }); tracker.renew(); saveChat(c); continue; }
          audits = 3;
        }
        if (run.mode === "gross" && changed && !reqChecked && !goal) {
          reqChecked = true; interim(); activityPush(run, "☑", "Prüft, ob alle Anforderungen erfüllt sind");
          c.history.push({ role: "user", content: ANFORDERUNGS_CHECK }); saveChat(c); continue;
        }
        // Automatisch testen: nach Änderungen Tests laufen lassen, Fehler von Mythos reparieren lassen.
        const testDir = tracker.projectDir() ? run.folder.replace(/[\\/]+$/, "") + "/" + tracker.projectDir() : run.folder;
        if (autoTest && changed && testRounds < 3) {
          testCmd = testCmd || (cfg.testCmd && (cfg.testCmd[testDir] || cfg.testCmd[run.folder])) || await window.mythos.tests.detect(testDir);
          if (!testCmd) {
            testRounds = 3;
            // Nur einmal pro Projekt sagen – nicht nach jeder Aufgabe.
            cfg.noTestsSaid = cfg.noTestsSaid || {};
            if (!cfg.noTestsSaid[testDir]) { cfg.noTestsSaid[testDir] = 1; window.mythos.setCfg(cfg); noteTo(c, "🧪 Kein Testbefehl gefunden – mit /tests <befehl> festlegen."); }
          }
          else {
            testRounds++; changed = false;
            addTo(c, "tool", "🧪 Tests: " + testCmd); run.out = ""; run.phase = "Tests";
            const tr = await window.mythos.tests.run(testDir, testCmd, run.id);
            run.out = null; run.phase = "";
            if (run.stopped) break;
            addTo(c, "out", tr.text.slice(-4000), { cmd: testCmd });
            if (tr.code !== 0) {
              if (testRounds >= 3) { noteTo(c, "🧪 Tests schlagen nach 3 Versuchen weiter fehl – bitte anschauen."); finished = true; break; }
              noteTo(c, "🧪 Tests fehlgeschlagen – Mythos repariert (Versuch " + testRounds + "/3)");
              c.history.push({ role: "user", content: "Die Tests (" + testCmd + ") schlagen fehl:\n" + tr.text.slice(-6000) + "\nBehebe die Ursache und prüfe danach erneut." });
              saveChat(c); continue;
            }
            noteTo(c, "🧪 Tests grün ✓");
          }
        }
        if (text) addTo(c, "a", text);
        else if (confirmed) {
          // Die geparkte Antwort ist die Schlussantwort (auch für Handy, Discord und den Verlauf).
          parked.cls = "a"; c.history[c.history.length - 1].content = parked.text; if (c === chat) renderChat();
        }
        finished = true; reached = !!goal; break;
      }
      nudges = 0; goalSeen.weak = 0; if (pb.tool) goalSeen.tools++;
      // Kaputte oder erfundene Aufrufe nie anzeigen, sondern dem Modell erklären, was es gibt.
      if (pb.error) { c.history.push({ role: "user", batch: queued, content: "Werkzeug-Ergebnis:\nFEHLER: " + pb.error + " " + (/^(?:write|edit)|JSON|abgeschnitten|edit fehlt/.test(pb.error) ? RAW_HINT : "Sende den Block vollständig noch einmal") + "." + drop() }); continue; }
      let t = pb.tool; const bad = t && (t.name === "team" || t.name === "swarm") ? "" : toolProblem(t, toolExtra());
      // verify ohne Ordner im großen Arbeitsordner (z. B. C:\) → automatisch das Projekt nehmen, an dem Mythos gerade arbeitet.
      if (t && t.name === "verify" && !t.path && tracker.projectDir()) t = Object.assign({}, t, { path: tracker.projectDir() });
      if (bad) { c.history.push({ role: "user", batch: queued, content: (label(t) || "Werkzeug-Ergebnis:\n") + bad + drop() }); saveChat(c); continue; }
      // Server & Watcher enden nie → im Hintergrund starten, damit Mythos fertig wird.
      if (t.name === "run" && looksLikeServer(t.cmd)) t = { name: "start", cmd: t.cmd };
      if (t.name !== "todo") addTo(c, "tool", toolLabel(t));
      const stepItem = t.name !== "todo" ? c.view[c.view.length - 1] : null; run.tool = t;
      activityPush(run, t.name === "run" ? "⌘" : t.name === "mcp" ? "🔌" : t.name === "browser" ? "◎" : (t.name === "edit" || t.name === "write") ? "✎" : "•", toolLabel(t), true);
      let r;
      if (t.name === "todo") r = updateTodos(run, c, t);
      else if (t.name === "skill") r = skillTool(run, c, t);
      else if (t.name === "team") r = await teamTool(run, c, t);
      else if ((r = await safetyGate(c, t))) { /* Sicherheitsnetz */ }
      else if (needsConfirm(t) && !$("auto").checked && !confirm("Mythos möchte ausführen:\n" + toolLabel(t))) r = { result: "Vom Nutzer abgelehnt." };
      else {
        if (t.name === "run" || t.name === "start" || t.name === "verify") run.out = "";
        if (t.name === "swarm") r = await swarmTool(run, c, t);
        const pics = /mythos-bild-\d/.test(JSON.stringify(t)) ? kit.gamePics(c.history) : null;
        if (!r) try { r = await runTool(pics && pics.length ? Object.assign({}, t, { pics }) : t, run.folder, run.id); }
        catch (e) { r = { result: "FEHLER beim Ausführen: " + e.message + " – probiere einen anderen Weg." }; }
        finally { run.out = null; paintRun(run); }
        (r.hooks || []).filter((h) => h.out || h.code).forEach((h) => noteTo(c, "⚓ " + h.event + ": " + h.command + " → Exit " + h.code + (h.out ? "\n" + h.out.slice(0, 600) : "")));
        if (t.name === "run" || t.name === "start" || t.name === "verify") addTo(c, "out", r.result.slice(-4000), { cmd: t.cmd || "Projektprüfung" });
        if (t.name === "start" || t.name === "serve") { const u = (String(r.result || "").match(/https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(?::\d+)?[^\s"')<>]*/) || [])[0]; if (u) addTo(c, "link", u.replace("0.0.0.0", "localhost")); }
        if (t.name === "check") showCheck(c, r);
        if ((t.name === "mcp" || t.name === "image") && r.images) { goalSeen.image = true; if (r.saved) changed = true; } if ((t.name === "mcp" || t.name === "image") && r.images) r.images.forEach((im) => addTo(c, "gimg", "", { src: "data:" + im.media_type + ";base64," + im.data }));
        if (r.bg && r.bg.url) noteTo(c, "▶ Läuft im Hintergrund: " + r.bg.url + " (" + t.cmd + ")");
        if (r.diff && r.diff.lines.length) { addTo(c, "diff", "", { path: t.path, d: r.diff }); if (!DOC_FILE_RE.test(String(t.path || ""))) changed = true; }
      }
      run.tool = null;
      let loopHint = (tracker.note(t, r.result) || "") + (queued ? "" : tracker.said(pb.text));
      if (stopsBatch(t, r.result)) loopHint = drop() + loopHint;
      // Dreht sich Mythos im Kreis (z. B. Kamera 20-mal verstellt)? Dann ehrlich anhalten und dich fragen.
      const stuckWhy = goal ? "" : tracker.stuck();
      if (stuckWhy && fresh++ < 1) { tracker.renew(); loopHint = drop() + "\n\n(" + stuckWhy + " So kommst du nicht ans Ziel. Lies die Datei jetzt einmal komplett frisch, such die Ursache und schreib den betroffenen Teil sauber neu, statt weiter zu flicken.)" + await secondOpinion(run, c.history); }
      else if (stuckWhy) {
        pushResult(c.history, r, "");
        addTo(c, "a", "⏸ " + stuckWhy + " Bevor ich weiter rate: Schau es dir bitte kurz an und sag mir, was genau nicht passt (am besten mit Screenshot) – oder sag „mach weiter“, dann versuche ich einen ganz anderen Ansatz.");
        c.history.push({ role: "assistant", content: "(Angehalten: " + stuckWhy + " Ich habe den Nutzer gefragt, was genau nicht passt.)" });
        finished = true; break;
      }
      if (/Fehlschläge in Folge/.test(loopHint) && !run.stopped) loopHint += await secondOpinion(run, c.history.concat([{ role: "user", content: String(r.result || "").slice(-3000) }]));
      const failed = /^(FEHLER|Exit: [1-9])|\nExit: [1-9]|ERGEBNIS: ✗/.test(String(r.result || ""));
      if (failed && stepItem) { stepItem.bad = true; const x = stepEls.get(stepItem); if (x) x.classList.add("bad"); }
      pushResult(c.history, r, (failed ? "\n\n(Das ist fehlgeschlagen. Lies die Fehlermeldung genau, finde die Ursache und behebe sie gezielt – nicht raten, nicht aufgeben.)" : "") + loopHint, { label: label(t), batch: queued });
      saveChat(c);
    }
    if (!finished && !run.stopped && steps >= max) noteTo(c, "Schrittlimit (" + max + ") erreicht – mit /weiter macht Mythos weiter.");
    // Nach /goal: kurze Zusammenfassung, was passiert ist.
    if (goal && !run.stopped) {
      c.history.push({ role: "user", content: prompts.summary });
      const sres = await ask();
      summary = sres.text.replace(TOOL_BLOCK_RE, "").trim();
      c.history.push({ role: "assistant", content: summary });
      addTo(c, "sum", summary, run.activity && run.activity.length ? { think: run.activity.map((a) => (a.icon || "•") + " " + a.text).join("\n") } : undefined);
    }
  } catch (e) { if (!run.stopped) addTo(c, "a", "⚠ " + e.message); }
  run.tool = null; if (c === chat) document.querySelectorAll("#col > .sgroup.now").forEach((g) => paintGroup(g));
  runs.delete(c.id); clearRunEls(run); if (c.pcOk) { c.pcOk = false; window.mythos.pc.end(); }
  const took = fmt(Date.now() - run.t0); c.lastTook = took;
  if (run.stopped && c.history[c.history.length - 1].role === "user") c.history.push({ role: "assistant", content: "(Vom Nutzer gestoppt.)" });
  if (reached) { noteTo(c, "🎯 Ziel erreicht nach " + (c.goalStep || 1) + " Schritten: " + goal); c.goal = ""; c.goalStep = 0; }
  if (c === chat) renderGoal();
  addTo(c, "done", run.stopped ? "■ Gestoppt nach " + took : "✓ Mythos hat " + took + " gearbeitet", { ms: Math.max(1000, Date.now() - run.t0), tok: runTokens(run) });
  if (!run.stopped && adDue(window.__adTier || "free")) pickAd().then((md) => { addTo(c, "a", md); saveChat(c); });
  c.unfinished = !finished; c.running = false;
  window.mythos.working(runs.size > 0);
  if (c === chat) { setBusyUI(); renderTokens(); }
  saveChat(c); usage();
  if (c.autoTitle && !run.stopped) titleChat(c);
  if (run.folder === cfg.folder) { refreshGit(); if (treeOpen()) renderTree(); }
  const status = run.stopped ? "stopped" : reached ? "reached" : finished ? "done" : "interrupted";
  window.mythos.hooks.run("Stop", { status: status, chat: c.title, took: took, summary: summary }, run.folder).then((hs) =>
    hs.filter((h) => h.out || h.code).forEach((h) => noteTo(c, "⚓ Stop: " + h.command + " → Exit " + h.code + (h.out ? "\n" + h.out.slice(0, 600) : ""))));
  const title = run.stopped ? "■ Gestoppt nach " + took : reached ? "🎯 Ziel erreicht" : finished ? "✓ Fertig nach " + took : "⚠ Unterbrochen – Mythos braucht dich";
  window.mythos.notify("Mythos Code – " + c.title, title);
  if (cfg.notify && (goal || Date.now() - run.t0 > 60000)) window.mythos.push(cfg.notify, "Mythos Code – " + (run.folder ? base(run.folder) : c.title), title + (summary ? "\n\n" + summary.slice(0, 1500) : "") +
    (cfg.relayKey ? "\n\n💬 Antworten: " + remoteLink(true) : "\n\n💬 Vom Handy antworten: am PC einmal /koppeln eingeben"));
  if (typeof voiceReply === "function" && !(c.queue && c.queue.length)) voiceReply(c, run.lastText || (run.stopped ? "Gestoppt." : "Fertig."));
  if (!run.stopped) playDone(finished);
  if (!run.stopped) processQueue(c); else if (c === chat) renderQueue();
}

// ---------- AFK: Weitermachen & Ziel ----------
function renderResume() { $("resumebar").style.display = chat && !chat.goal && !isBusy(chat) && chat.unfinished && chat.history.length ? "flex" : "none"; renderGoal(); }
function renderGoal() {
  const on = !!(chat && chat.goal), busy = on && isBusy(chat);
  $("goalbar").style.display = on ? "flex" : "none";
  $("goaltext").textContent = on ? "Ziel: " + chat.goal : "";
  $("goalstep").textContent = on && chat.goalStep ? (busy ? "⟳ " : "") + "Schritt " + chat.goalStep : "";
  $("btnGoalStop").style.display = busy ? "" : "none";
  $("btnGoalGo").style.display = on && !busy ? "" : "none";
  $("btnGoalEnd").style.display = busy ? "none" : "";
}
/** /goal ohne Limit: langen Verlauf zwischendurch selbst zusammenfassen, damit Mythos endlos weiterarbeiten kann. */
async function goalCompact(run, c, task) {
  if (c.history.length < 120) return;
  run.phase = "Verlauf zusammenfassen"; schedulePaint(run);
  const tail = c.history.slice(-12); while (tail.length && tail[0].role !== "user") tail.shift();
  const transcript = c.history.slice(0, c.history.length - tail.length)
    .map((m) => (m.role === "user" ? "NUTZER/WERKZEUG: " : "MYTHOS: ") + String(m.content).slice(0, 2000)).join("\n\n").slice(-60000);
  try {
    const sum = (await call(run, [{ role: "user", content: COMPACT_PROMPT + transcript }], "Du fasst Coding-Chats präzise zusammen.")).text.replace(TOOL_BLOCK_RE, "").trim();
    if (!sum) return;
    c.history = [
      { role: "user", content: (c.goal ? "ZIEL (/goal): " + c.goal : "AUFGABE: " + String(task || "").slice(0, 4000)) + "\n\nZusammenfassung der bisherigen Arbeit (automatisch komprimiert):\n\n" + sum },
      { role: "assistant", content: "Verstanden – ich arbeite auf Basis dieser Zusammenfassung weiter." },
    ].concat(tail);
    c.compactedAt = c.view ? c.view.length : c.compactedAt;
    noteTo(c, "📦 Langer Verlauf automatisch zusammengefasst – Mythos arbeitet weiter.");
  } catch (e) { /* nicht schlimm: dann eben mit gekürztem Verlauf weiter */ }
  finally { run.phase = ""; }
}
/** Nach Absturz, Neustart oder Update: unterbrochene Aufgaben laufen von selbst weiter (nicht, wenn du sie gestoppt hast). */
async function resumeRuns() {
  if (!cfg.key || resumeRuns.done) return; resumeRuns.done = true;
  let metas = []; try { metas = await window.mythos.chats.list(); } catch (e) { return; }
  for (const m of metas.filter((x) => x.running && Date.now() - x.updated < 7 * 864e5).slice(0, 3)) {
    if (runs.has(m.id)) continue;
    const c = chat && chat.id === m.id ? chat : await window.mythos.chats.get(m.id).catch(() => null);
    if (!c || !c.running || !(c.history || []).length) continue;
    c.view = c.view || [];
    if (c.history[c.history.length - 1].role === "assistant") c.history.push({ role: "user", content: "Mythos Code wurde zwischendurch neu gestartet. Prüfe kurz den Stand der Dateien und mach genau dort weiter, wo du aufgehört hast." });
    noteTo(c, "▶ Nach der Unterbrechung geht es weiter"); runAgent(c, { resume: true });
  }
}
function continueChat() {
  if (isBusy(chat) || !chat.history.length) return;
  if (chat.history[chat.history.length - 1].role === "assistant") chat.history.push({ role: "user", content: "Mach bitte genau dort weiter, wo du aufgehört hast." });
  note("▶ Weitermachen"); runAgent(chat);
}
function endGoal() { if (!chat.goal) return; chat.goal = ""; chat.goalStep = 0; renderGoal(); note("🎯 Ziel beendet."); saveChat(chat); }

// ---------- Git ----------
async function refreshGit() {
  gitInfo = cfg.folder ? await window.mythos.git.info(cfg.folder).catch(() => null) : null;
  const g = $("git"); g.style.display = gitInfo ? "" : "none";
  if (gitInfo) { $("gitb").textContent = gitInfo.branch + (gitInfo.changed ? " · " + gitInfo.changed + " geändert" : " ✓"); g.title = gitInfo.status || "Keine Änderungen"; }
}
async function gitCommit(msg) {
  await refreshGit();
  if (!gitInfo) return note("Der Projektordner ist kein Git-Repository.");
  if (!gitInfo.changed) return note("Nichts zu committen – alles sauber ✓");
  if (!msg) {
    const n = flash("⏳ Mythos schreibt die Commit-Nachricht…");
    try {
      msg = (await quickCall("Schreibe eine kurze Git-Commit-Nachricht auf Deutsch für diese Änderungen: erste Zeile max. 72 Zeichen, optional Leerzeile + Stichpunkte. Antworte NUR mit der Nachricht, ohne Werkzeuge, ohne Codeblock.\n\n" + await window.mythos.git.diff(cfg.folder), "Du schreibst Git-Commit-Nachrichten."))
        .replace(TOOL_BLOCK_RE, "").replace(/^```\w*\n?|```$/g, "").trim();
    } catch (e) { return note("⚠ " + e.message); } finally { n.remove(); }
  }
  if (!confirm("Alle Änderungen committen mit dieser Nachricht?\n\n" + msg)) return note("Commit abgebrochen.");
  const r = await window.mythos.git.commit(cfg.folder, msg);
  note((r.ok ? "✓ Committet\n" : "⚠ Commit fehlgeschlagen\n") + r.out.trim());
  refreshGit();
}

// ---------- MCP ----------
/** Name des verbundenen Connectors „Bild zu 3D“, "" wenn er noch fehlt. */
const form3d = () => (mcpStatus.find((s) => s.local === "local:bild3d" && s.status === "connected") || { name: "" }).name;
async function configureMcp() { mcpStatus = await window.mythos.mcp.configure(cfg.folder || null).catch(() => []); renderMcp(); }
// Connectoren am Konto: auf der Website verbundene erscheinen hier und umgekehrt.
let connSyncAt = 0;
async function syncConnectors(force) {
  if (!cfg.key || !window.mythos.mcp.sync || (!force && Date.now() - connSyncAt < 60000)) return;
  connSyncAt = Date.now();
  const r = await window.mythos.mcp.sync(CFG.fn, cfg.key).catch(() => null);
  if (r && r.changed) { await configureMcp(); renderConnections(); if (typeof renderDirectory === "function") renderDirectory(); }
}
setInterval(() => syncConnectors(false), 5 * 60000);
window.addEventListener("focus", () => syncConnectors(false));
function renderMcp() {
  const b = $("mcp"), ok = mcpStatus.filter((s) => s.status === "connected").length, bad = mcpStatus.filter((s) => s.status === "error" || s.status === "auth").length;
  b.style.display = mcpStatus.length ? "" : "none";
  b.textContent = "🔌 " + ok + "/" + mcpStatus.length + (bad ? " ⚠" : "");
  b.title = mcpStatus.map((s) => s.name + ": " + s.status + (s.error ? " (" + s.error + ")" : "") + " · " + s.tools.length + " Werkzeuge").join("\n");
}
async function refreshBrowser() { browserStatus = await window.mythos.browser.start().catch(() => ({ running: false, paired: false, connected: false })); renderConnections(); }
/** Karte „Connector hinzufügen“ – öffnet den Dialog wie bei Claude. */
function mcpAddForm() {
  const c = el("div", "conn"), f = el("div", "conn-actions");
  c.appendChild(el("strong", "", "＋ Eigener Connector"));
  c.appendChild(el("div", "meta", "MCP-Server per URL verbinden (mit Anmeldung, wenn der Server sie verlangt). Gilt für alle Projekte."));
  const add = el("button", "chip", "＋ Connector hinzufügen"); add.onclick = () => mcpDialog();
  f.append(add); c.append(f); return c;
}
/** Dialog „Benutzerdefinierten Connector hinzufügen“: Schritt 1 Name + URL, dann Verbindung prüfen, Schritt 2 Anmeldung. */
function mcpDialog(pre) {
  const wrap = el("div", "connect-modal open"), box = el("div", "connect-box glass mcpdlg");
  wrap.appendChild(box); document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.onclick = (e) => { if (e.target === wrap) close(); };
  const st = { name: (pre && pre.name) || "", url: (pre && pre.url) || "", auth: "now", client: "dcr", clientId: "", clientSecret: "", headers: [], found: null, redirect: "" };
  const input = (ph, val, on, type) => { const i = el("input", "search mcp-field"); i.placeholder = ph; i.value = val || ""; if (type) i.type = type; i.oninput = () => on(i.value); return i; };
  const head = () => { const h = el("div", "connect-head"); h.append(el("h2", "serif", "Benutzerdefinierten Connector hinzufügen")); const x = el("button", "chip", "✕"); x.onclick = close; h.append(x); box.append(h, el("div", "mcp-sub", "Verbinde Mythos mit deinen Daten und Tools.")); };
  const warn = () => box.append(el("div", "mcp-sub mcp-warn", "Verwende nur Connectors von Entwicklern, denen du vertraust. Mythos hat keine Kontrolle darüber, welche Tools Entwickler bereitstellen, und kann nicht garantieren, dass sie wie vorgesehen funktionieren oder sich nicht verändern."));
  const radio = (group, value, title, desc) => {
    const l = el("label", "mcp-opt"), r = el("input"); r.type = "radio"; r.name = group; r.checked = st[group] === value;
    r.onchange = () => { st[group] = value; step2(); };
    const t = el("div"), tt = el("div", "mcp-opt-title", title);
    if (st.found && st.found[group] === value) tt.append(el("span", "mcp-badge", "Erkannt"));
    t.append(tt, el("div", "mcp-sub", desc)); l.append(r, t); return l;
  };
  function step1(err) {
    box.textContent = ""; head();
    const n = input("Name", st.name, (v) => (st.name = v)), u = input("MCP-Server-URL", st.url, (v) => (st.url = v));
    box.append(n, el("div", "mcp-sub", "Wird in der Connector-Liste angezeigt."), u,
      el("div", "mcp-sub", "Die HTTPS-Adresse, unter der der Server MCP-Anfragen entgegennimmt, zum Beispiel https://mcp.example.com/mcp. Ein Startbefehl wie „npx -y …“ geht auch."));
    if (err) box.append(el("div", "mcp-err", "⚠ " + err));
    warn();
    const foot = el("div", "mcp-foot"), cancel = el("button", "chip", "Abbrechen"), next = el("button", "chip primary", "Weiter");
    cancel.onclick = close;
    next.onclick = async () => {
      const t = st.url.trim(); if (!t) return u.focus();
      if (!/^https?:\/\//i.test(t)) { // Startbefehl (stdio) – keine Anmeldung nötig
        const parts = t.match(/(?:[^\s"]+|"[^"]*")+/g).map((x) => x.replace(/^"|"$/g, ""));
        return finish({ command: parts[0], args: parts.slice(1) }, st.name.trim() || parts[0]);
      }
      next.disabled = true; next.textContent = "Verbinde …";
      const r = await window.mythos.mcp.probe(t, {}).catch((e) => ({ ok: false, error: e.message }));
      if (!r.ok) return step1(r.error || "Server nicht erreichbar");
      st.found = { auth: r.auth, client: r.client }; st.auth = r.auth; st.client = (pre && pre.client) || r.client; st.redirect = r.redirect;
      step2();
    };
    foot.append(cancel, next); box.append(foot); n.focus();
  }
  function step2() {
    box.textContent = ""; head();
    const sum = el("div", "mcp-summary"); sum.append(el("strong", "", st.name.trim() || new URL(st.url.trim()).hostname), el("div", "mcp-mono", st.url.trim())); box.append(sum);
    box.append(el("div", "mcp-sec", "Authentifizierung"),
      radio("auth", "now", "Jetzt anmelden", "Du meldest dich über den OAuth-Flow des Servers an, bevor Mythos Tools oder Ressourcen verwendet."),
      radio("auth", "ondemand", "Bei Bedarf anmelden", "Mythos verbindet sich zunächst ohne Anmeldedaten und fordert dich zur Anmeldung auf, wenn der Server dies verlangt. Für Server, die einige Tools auch ohne Konto anbieten."),
      radio("auth", "none", "Keine Anmeldung", "Für Server mit offenem Zugriff oder für Server, die einen API-Schlüssel statt OAuth verwenden."));
    if (st.auth !== "none") {
      box.append(el("div", "mcp-sec", "OAuth-Client"),
        radio("client", "cimd", "Mythos' veröffentlichte Identität verwenden", "Der Server liest die Client-Details von Mythos von einer öffentlichen URL (CIMD). Keine Einrichtung erforderlich, aber der Server muss dies unterstützen."),
        radio("client", "dcr", "Automatisch registrieren", "Mythos registriert einen OAuth-Client beim Server, wenn du dich verbindest (DCR). Funktioniert mit den meisten Servern."),
        radio("client", "custom", "Eigenen OAuth-Client verwenden", "Gib eine Client-ID ein, die du selbst beim Server registriert hast. Lass das Secret leer, es sei denn, dein Autorisierungsserver erfordert eines."));
      if (st.client === "custom") box.append(input("Client-ID", st.clientId, (v) => (st.clientId = v)), input("Client-Secret (optional)", st.clientSecret, (v) => (st.clientSecret = v), "password"), el("div", "mcp-sub", "Weiterleitungs-URL beim Server eintragen: " + st.redirect));
    }
    box.append(el("div", "mcp-sec", "Request-Header"), el("div", "mcp-sub", "Wird mit jeder Anfrage zusammen mit dem OAuth-Bearer-Token gesendet. Werte werden sicher mit deinem Mythos-Konto abgeglichen. Du kannst bis zu vier hinzufügen."));
    st.headers.forEach((h, i) => { const row = el("div", "conn-actions"), k = input("Header-Name", h.k, (v) => (h.k = v)), v = input("Wert", h.v, (x) => (h.v = x), "password"), rm = el("button", "chip", "✕"); rm.onclick = () => { st.headers.splice(i, 1); step2(); }; row.append(k, v, rm); box.append(row); });
    if (st.headers.length < 4) { const add = el("button", "chip", "＋ Header hinzufügen"); add.onclick = () => { st.headers.push({ k: "", v: "" }); step2(); }; const row = el("div", "conn-actions"); row.append(add); box.append(row); }
    warn();
    const foot = el("div", "mcp-foot"), back = el("button", "chip", "Zurück"), ok = el("button", "chip primary", "Hinzufügen");
    back.onclick = () => step1();
    ok.onclick = () => {
      if (st.auth !== "none" && st.client === "custom" && !st.clientId.trim()) return note("⚠ Bitte eine Client-ID angeben.");
      const entry = { type: "http", url: st.url.trim() }, hs = st.headers.filter((h) => h.k.trim() && h.v.trim());
      if (hs.length) entry.headers = Object.fromEntries(hs.map((h) => [h.k.trim(), h.v.trim()]));
      entry.oauth = { auth: st.auth, client: st.client };
      if (st.client === "custom") { entry.oauth.clientId = st.clientId.trim(); if (st.clientSecret.trim()) entry.oauth.clientSecret = st.clientSecret.trim(); }
      finish(entry, st.name.trim() || new URL(entry.url).hostname);
    };
    foot.append(back, ok); box.append(foot);
  }
  async function finish(entry, n) {
    if (!(await window.mythos.mcp.add(n, entry))) return note("⚠ Connector konnte nicht gespeichert werden.");
    close(); await configureMcp(); renderConnections();
    if (entry.oauth && entry.oauth.auth === "now") return mcpLogin(n.replace(/[^\w .-]/g, "").slice(0, 40));
    note("🔌 Connector „" + n + "“ hinzugefügt – Mythos kann seine Werkzeuge jetzt benutzen.");
  }
  step1();
}
/** Bekannte Connectoren (Anmeldung per OAuth im Browser), wie im Web-Chat. */
const MCP_PRESETS = [{ name: "Higgsfield", url: "https://mcp.higgsfield.ai/mcp", hint: "Bilder & Videos" }];
async function mcpLogin(name, btn) {
  if (btn) { btn.disabled = true; btn.textContent = "Browser offen …"; }
  note("🔑 Anmeldung für „" + name + "“ im Browser geöffnet …");
  const r = await window.mythos.mcp.login(name).catch((e) => ({ ok: false, error: e.message }));
  await configureMcp(); renderConnections();
  note(r.ok ? "🔌 „" + name + "“ verbunden." : "⚠ " + name + ": " + (r.error || "Anmeldung fehlgeschlagen"));
}
async function mcpAddPreset(p, btn) {
  const have = mcpStatus.find((s) => s.url === p.url);
  if (!have) { if (!(await window.mythos.mcp.add(p.name, { type: "http", url: p.url }))) return note("⚠ Connector konnte nicht gespeichert werden."); await configureMcp(); }
  const s = mcpStatus.find((x) => x.url === p.url) || { name: p.name };
  if (s.status === "connected") return note("🔌 „" + s.name + "“ ist schon verbunden.");
  return mcpLogin(s.name, btn);
}
// ---------- Wetterkarte (Daten von Open-Meteo, die der Server zur Frage geholt hat) ----------
const WX_PATHS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-14.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2M20 12h2m-14.07 7.07 1.41-1.41M17.66 6.34l1.41-1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  cloudsun: '<path d="M12 2v2M4.93 4.93l1.41 1.41M20 12h2M19.07 4.93l-1.41 1.41M15.947 12.65a4 4 0 0 0-5.925-4.128M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  fog: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M16 17H7M17 21H9"/>',
  drizzle: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M8 19v1M8 14v1M16 19v1M16 14v1M12 21v1M12 16v1"/>',
  rain: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M16 14v6M8 14v6M12 16v6"/>',
  snow: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242M8 15h.01M8 19h.01M12 17h.01M12 21h.01M16 15h.01M16 19h.01"/>',
  storm: '<path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973M13 12l-3 5h4l-3 5"/>',
};
function wxKind(code, day) {
  if (code <= 1) return day === false ? "moon" : "sun";
  if (code === 2) return day === false ? "cloud" : "cloudsun";
  if (code === 3) return "cloud";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "storm";
  return "cloud";
}
function wxIcon(code, day, cls) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ic " + (cls || "")); s.setAttribute("aria-hidden", "true");
  s.innerHTML = WX_PATHS[wxKind(Number(code), day)];
  return s;
}
function weatherCard(w) {
  const n = (x) => (x == null || !isFinite(x) ? "–" : Math.round(x));
  const days = (w.days || []).slice(0, 7), focusI = Math.min(w.focusDay || 0, Math.max(0, days.length - 1)), focus = days[focusI];
  const dayName = (iso, i) => (i === 0 ? "Heute" : i === 1 ? "Morgen" : new Date(iso + "T12:00:00Z").toLocaleDateString("de-DE", { weekday: "short", timeZone: "UTC" }).replace(".", ""));
  const card = el("div", "wx"), top = el("div", "wx-top"), left = el("div");
  left.append(el("div", "wx-place", w.place), el("div", "wx-where", [w.region, w.country].filter(Boolean).join(", ")));
  const now = el("div", "wx-now"); now.append(el("span", "wx-temp", n(w.current.temp) + "°"));
  const lab = el("div", "wx-lab"); lab.append(el("div", "", w.current.label || ""), el("div", "wx-sub", "Gefühlt " + n(w.current.feels) + "°" + (focus ? " · " + (focusI ? dayName(focus.date, focusI) + ": " : "") + "H " + n(focus.max) + "° T " + n(focus.min) + "°" : "")));
  now.append(lab); left.append(now);
  top.append(left, wxIcon(w.current.code, w.current.isDay, "wx-big"));
  const stats = el("div", "wx-stats");
  [["Feuchte", n(w.current.humidity) + " %"], ["Wind", n(w.current.wind) + " km/h"], ["Regen", focus && focus.rainChance != null ? n(focus.rainChance) + " %" : "–"], ["UV", focus && focus.uv != null ? n(focus.uv) : "–"]]
    .forEach(([k, v]) => { const d = el("div"); d.append(el("b", "", v), el("span", "", k)); stats.append(d); });
  card.append(top, stats);
  if ((w.hours || []).length) {
    const hrs = el("div", "wx-hours");
    w.hours.slice(0, 24).forEach((h, i) => { const d = el("div"); d.append(el("span", "", i ? String(h.time).slice(11, 16) : "Jetzt"), wxIcon(h.code, h.isDay), el("b", "", n(h.temp) + "°")); hrs.append(d); });
    card.append(hrs);
  }
  if (days.length) {
    const lo = Math.min(...days.map((d) => d.min)), hi = Math.max(...days.map((d) => d.max)), span = Math.max(1, hi - lo), list = el("div", "wx-days");
    days.forEach((d, i) => {
      const row = el("div", "wx-day" + (i === focusI ? " on" : "")), bar = el("div", "wx-bar"), fill = el("i");
      fill.style.left = ((d.min - lo) / span) * 100 + "%"; fill.style.width = Math.max(4, ((d.max - d.min) / span) * 100) + "%"; bar.append(fill);
      row.append(el("span", "wx-dn", dayName(d.date, i)), wxIcon(d.code, true), el("span", "wx-lo", n(d.min) + "°"), bar, el("span", "wx-hi", n(d.max) + "°"));
      list.append(row);
    });
    card.append(list);
  }
  card.append(el("div", "wx-src", "Daten: Open-Meteo"));
  return card;
}

// ---------- Connector-Verzeichnis (gleiche Liste und Logos wie auf der Website) ----------
const CONNECTORS = /*@@CONNECTORS@@*/[];
const CONN_CATS = ["Alle", "Produktivität", "Entwicklung", "Design", "Wissen & Suche", "Daten & KI", "Zahlungen"];
const CONN_MODE = { oauth: "Anmeldung im Browser", open: "Ohne Konto nutzbar", token: "Mit Token", manual: "Eigener OAuth-Client nötig", local: "Läuft auf diesem PC" };
const sameConnUrl = (a, b) => String(a || "").trim().replace(/\/+$/, "").toLowerCase() === String(b || "").trim().replace(/\/+$/, "").toLowerCase();
const connName = (n) => n.replace(/[^\w .-]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
const connEntryFor = (url) => CONNECTORS.find((c) => sameConnUrl(c.url, url));
const connStatusFor = (c) => mcpStatus.find((s) => sameConnUrl(s.url || s.local, c.url));
/** Logo-Kachel: echtes Marken-Logo, sonst Stecker-Symbol. */
function connLogo(entry, small) {
  const box = el("span", "clogo" + (small ? " sm" : ""));
  if (entry && entry.path) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", entry.path); p.setAttribute("fill", entry.color || "currentColor");
    s.append(p); box.append(s);
  } else if (entry && entry.img) { const im = el("img"); im.src = entry.img; im.alt = ""; box.append(im); }
  else box.innerHTML = '<svg viewBox="0 0 24 24" class="ic" aria-hidden="true"><path d="M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>';
  return box;
}
async function connectCatalog(c, btn, token) {
  const name = connName(c.name), have = connStatusFor(c);
  if (have && have.status === "connected") return note("🔌 „" + have.name + "“ ist schon verbunden.");
  if (c.mode === "local") return connectLocal(c, btn);
  const app = viaApp(c);
  if (c.app === "google" && !app) return note("🔌 Verbinde " + c.name + " einmal in der iPhone-App von Mythos. Danach funktioniert es automatisch auch hier.");
  if (c.mode === "manual" && !app) { closeDirectory(); return mcpDialog({ name: c.name, url: c.url, client: "custom" }); }
  if (btn) { btn.disabled = true; btn.textContent = "Verbinde …"; }
  if (!have) {
    const entry = { type: "http", url: c.url };
    if (app) entry.oauth = { auth: "now", client: "app" };
    else if (c.mode === "token") entry.headers = { Authorization: "Bearer " + token };
    else if (c.mode === "oauth") entry.oauth = { auth: "now", client: "dcr" };
    if (!(await window.mythos.mcp.add(name, entry))) { if (btn) { btn.disabled = false; btn.textContent = "Verbinden"; } return note("⚠ Connector konnte nicht gespeichert werden."); }
    await configureMcp();
  }
  renderDirectory();
  if (app || c.mode === "oauth") return mcpLogin((connStatusFor(c) || { name }).name, btn);
  note("🔌 „" + c.name + "“ verbunden – Mythos kann seine Werkzeuge jetzt benutzen.");
}
const dir = { cat: "Alle", q: "", tokenFor: null, apps: [], busy: "", info: "", msg: null };
/** Programm auf diesem PC (Blender): Mythos richtet alles selbst ein, danach muss es nur laufen. */
async function connectLocal(c, btn) {
  if (dir.busy) return;
  dir.busy = c.id; dir.info = "Wird eingerichtet …"; dir.msg = null; renderDirectory();
  const r = await window.mythos.mcp.local(c.id, connName(c.name)).catch((e) => ({ ok: false, message: e.message }));
  dir.busy = ""; dir.msg = { id: c.id, ok: r.ok, text: r.message, url: r.url };
  if (r.ok) { await configureMcp(); note("🔌 " + r.message + (c.id === "blender" ? "\nSag zum Beispiel: „Bau mir in Blender eine kleine Insel mit Palme“." : "")); }
  renderDirectory();
}
// Slack, Google, GitHub …: ein Klick, sobald ein Admin die Mythos-App freigeschaltet hat.
const normUrl = (u) => String(u || "").trim().replace(/\/+$/, "").toLowerCase();
function viaApp(c) { return !!c.app && dir.apps.some((u) => normUrl(u) === normUrl(c.url)); }
function openDirectory() {
  window.mythos.mcp.apps().then((a) => { dir.apps = Array.isArray(a) ? a : []; if ($("connDir")) renderDirectory(); }).catch(() => {});
  let wrap = $("connDir");
  if (!wrap) {
    wrap = el("div", "connect-modal"); wrap.id = "connDir";
    const box = el("div", "connect-box glass cdir"); box.id = "connDirBox"; wrap.append(box);
    wrap.onclick = (e) => { if (e.target === wrap) closeDirectory(); };
    document.body.append(wrap);
  }
  wrap.classList.add("open"); renderDirectory();
  setTimeout(() => { const q = $("connDirQ"); if (q) q.focus(); }, 30);
}
function closeDirectory() { const w = $("connDir"); if (w) w.classList.remove("open"); }
function renderDirectory() {
  const box = $("connDirBox"); if (!box || !$("connDir").classList.contains("open")) return;
  const hadFocus = document.activeElement && document.activeElement.id === "connDirQ";
  box.textContent = "";
  const head = el("div", "connect-head"); head.append(el("h2", "serif", "Connectoren")); const x = el("button", "chip", "Schließen"); x.onclick = closeDirectory; head.append(x);
  box.append(head, el("div", "mcp-sub", CONNECTORS.length + " Connectoren. Mythos nutzt ihre Werkzeuge direkt im Chat."));
  const q = el("input", "search mcp-field"); q.id = "connDirQ"; q.placeholder = "Connectoren durchsuchen"; q.value = dir.q;
  q.oninput = () => { dir.q = q.value; renderDirectory(); };
  const cats = el("div", "cdir-cats");
  CONN_CATS.forEach((k) => { const b = el("button", "chip" + (dir.cat === k ? " on" : ""), k); b.onclick = () => { dir.cat = k; renderDirectory(); }; cats.append(b); });
  box.append(q, cats);
  const ql = dir.q.trim().toLowerCase();
  const list = CONNECTORS.filter((c) => (dir.cat === "Alle" || c.category === dir.cat) && (!ql || (c.name + " " + c.desc).toLowerCase().includes(ql)))
    .sort((a, b) => (dir.cat === "Alle" ? (b.featured ? 1 : 0) - (a.featured ? 1 : 0) : 0));
  const grid = el("div", "cdir-grid");
  list.forEach((c) => {
    const st = connStatusFor(c), on = st && st.status === "connected", card = el("div", "cdir-card"), top = el("div", "cdir-top"), txt = el("div", "cdir-txt");
    txt.append(el("strong", "", c.name), el("div", "meta", c.desc)); top.append(connLogo(c), txt); card.append(top);
    if (dir.tokenFor === c.id && !on) {
      const tb = el("div", "cdir-token"), inp = el("input", "search mcp-field"); inp.type = "password"; inp.placeholder = "Token einfügen";
      const go = el("button", "chip primary", "Verbinden"), cancel = el("button", "chip", "Abbrechen");
      go.onclick = () => { if (!inp.value.trim()) return inp.focus(); dir.tokenFor = null; connectCatalog(c, go, inp.value.trim()); };
      inp.onkeydown = (e) => { if (e.key === "Enter") go.onclick(); };
      cancel.onclick = () => { dir.tokenFor = null; renderDirectory(); };
      tb.append(el("div", "meta", c.tokenHint || "Zugangs-Token"));
      if (c.tokenUrl) { const a = el("a", "", "Token erstellen ↗"); a.href = "#"; a.onclick = (e) => { e.preventDefault(); window.mythos.open(c.tokenUrl); }; tb.append(a); }
      const row = el("div", "conn-actions"); row.append(inp, go, cancel); tb.append(row); card.append(tb);
      setTimeout(() => inp.focus(), 20);
    }
    const foot = el("div", "cdir-foot"); foot.append(el("span", "meta", st && st.status === "auth" ? "Anmeldung nötig" : viaApp(c) ? CONN_MODE.oauth : CONN_MODE[c.mode] || ""));
    if (dir.msg && dir.msg.id === c.id && !dir.msg.ok && !on) {
      const m = el("div", "cdir-token"); m.append(el("div", "meta", dir.msg.text));
      if (dir.msg.url) { const a = el("a", "", "Herunterladen ↗"), u = dir.msg.url; a.href = "#"; a.onclick = (e) => { e.preventDefault(); window.mythos.open(u); }; m.append(a); }
      card.append(m);
    }
    if (dir.busy === c.id) foot.firstChild.textContent = dir.info;
    const b = el("button", "chip" + (on ? "" : " primary"), dir.busy === c.id ? "Richte ein …" : on ? "✓ Verbunden" : st && st.status === "auth" ? "Anmelden" : c.mode === "manual" && !viaApp(c) ? "Einrichten" : "Verbinden");
    b.disabled = !!on || dir.busy === c.id;
    b.onclick = () => { if (c.mode === "token" && !st && !viaApp(c)) { dir.tokenFor = c.id; return renderDirectory(); } connectCatalog(c, b); };
    foot.append(b); card.append(foot); grid.append(card);
  });
  if (!list.length) grid.append(el("div", "meta", "Nichts gefunden. Eigene Server gehen über „Eigener Connector“."));
  box.append(grid);
  const own = el("button", "chip", "＋ Eigener Connector (URL)"); own.onclick = () => { closeDirectory(); mcpDialog(); };
  const row = el("div", "conn-actions"); row.append(own); box.append(row);
  if (hadFocus) { const nq = $("connDirQ"); nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); }
}

// ---------- „+“ im Eingabefeld: Dateien, Connectoren, Verzeichnis (wie im Web-Chat) ----------
async function pickAttachments() {
  const picked = await window.mythos.pickFiles();
  for (const p of picked) {
    if (p.image) { const image = await shrinkImage(p.image.media_type, p.image.data); if (image) attach.push({ name: p.name, image: image }); }
    else attach.push(p);
  }
  renderFiles();
}
function closePlusMenu() { const m = $("plusMenu"); if (m) m.remove(); document.removeEventListener("mousedown", plusOutside, true); }
function plusOutside(e) { const m = $("plusMenu"); if (m && !m.contains(e.target) && e.target !== $("btnUp")) closePlusMenu(); }
function openPlusMenu() {
  if ($("plusMenu")) return closePlusMenu();
  const m = el("div", "plusmenu glass"); m.id = "plusMenu"; m.setAttribute("role", "menu");
  const item = (icon, label, sub, fn) => {
    const b = el("button", "pm-item"); b.setAttribute("role", "menuitem");
    const ic = typeof icon === "string" ? el("span", "pm-ic", icon) : icon;
    const t = el("span", "pm-t"); t.append(el("span", "", label)); if (sub) t.append(el("span", "pm-sub", sub));
    b.append(ic, t); b.onclick = () => { closePlusMenu(); fn(); }; return b;
  };
  m.append(item("📎", "Dateien oder Bilder", "Auch per Drag & Drop oder Strg+V", pickAttachments));
  m.append(item("📘", "Skills", mySkills.length ? mySkills.length + " eigene" : "Bring Mythos bei, wie du es haben willst", () => openSkills()));
  m.append(el("div", "pm-sec", "Connectoren"));
  if (!mcpStatus.length) m.append(el("div", "pm-empty", "Noch keine verbunden."));
  mcpStatus.slice(0, 8).forEach((s) => {
    const entry = connEntryFor(s.url || s.local), b = el("button", "pm-item"); b.setAttribute("role", "menuitem");
    const t = el("span", "pm-t"); t.append(el("span", "", s.name), el("span", "pm-sub", s.status === "connected" ? s.tools.length + " Werkzeuge" : s.status === "auth" ? "Anmeldung nötig" : s.status === "connecting" ? "Verbinde …" : "Fehler"));
    b.append(connLogo(entry, true), t, el("span", "dot " + (s.status === "connected" ? "ok" : s.status === "connecting" ? "" : "bad")));
    b.onclick = () => { closePlusMenu(); if (s.status === "auth" || s.status === "error") return s.url ? mcpLogin(s.name) : window.mythos.mcp.restart(s.name).then(configureMcp); openConnections(); };
    m.append(b);
  });
  m.append(item("＋", "Connector hinzufügen", "Notion, GitHub, Canva, Jira, Stripe …", openDirectory));
  m.append(item("⚙", "Connectoren verwalten", null, openConnections));
  $("btnUp").parentElement.append(m);
  document.addEventListener("mousedown", plusOutside, true);
}

function renderConnections() {
  const box = $("connBody"); if (!box) return; box.textContent = "";
  const title = el("div", "hint", "MCP-SERVER"); box.appendChild(title);
  box.appendChild(el("div", "meta", "Connectoren gelten für dein ganzes Mythos-Konto: Was du hier verbindest, ist auch auf der Website verbunden und umgekehrt. Projekt-Connectoren (.mcp.json) und lokale Programme bleiben auf diesem PC."));
  if (!mcpStatus.length) box.appendChild(el("div", "conn", "Noch keine Connectoren."));
  const pre = el("div", "conn"), pa = el("div", "conn-actions"); pre.appendChild(el("strong", "", "Connector-Verzeichnis"));
  pre.appendChild(el("div", "meta", CONNECTORS.length + " Connectoren mit einem Klick: Notion, GitHub, Canva, Jira, Linear, Stripe, Supabase …"));
  const od = el("button", "chip primary", "Verzeichnis öffnen"); od.onclick = openDirectory; pa.append(od);
  MCP_PRESETS.forEach((p) => { const b = el("button", "chip", "🔌 " + p.name + " · " + p.hint); b.onclick = () => mcpAddPreset(p, b); pa.append(b); });
  pre.append(pa); box.appendChild(pre);
  box.appendChild(mcpAddForm());
  mcpStatus.forEach((s) => { const c = el("div", "conn"), top = el("div", "conn-top"), dot = el("span", "dot " + (s.status === "connected" ? "ok" : s.status === "error" || s.status === "auth" ? "bad" : "")); top.append(connLogo(connEntryFor(s.url || s.local), true), dot, el("strong", "", s.name), el("span", "chip", s.scope)); c.append(top, el("div", "meta", s.status === "connected" ? s.tools.length + " Werkzeuge verbunden" : s.status === "auth" ? "Anmeldung nötig – klick auf „Anmelden“." : s.status === "connecting" ? "Verbinde …" : s.error || s.status)); const acts = el("div", "conn-actions");
    if (s.url && (s.status === "auth" || s.status === "error")) { const li = el("button", "chip", "Anmelden"); li.onclick = () => mcpLogin(s.name, li); acts.append(li); }
    if (s.oauth && s.status !== "auth") { const lo = el("button", "chip", "Abmelden"); lo.onclick = async () => { await window.mythos.mcp.logout(s.name); await configureMcp(); renderConnections(); }; acts.append(lo); }
    const retry = el("button", "chip", "Neu verbinden"); retry.onclick = async () => { await window.mythos.mcp.restart(s.name); await configureMcp(); }; acts.append(retry); if (s.scope === "global") { const rm = el("button", "chip", "Entfernen"); rm.onclick = async () => { if (!confirm("Connector „" + s.name + "“ entfernen?")) return; await window.mythos.mcp.remove(s.name); await configureMcp(); renderConnections(); }; acts.append(rm); } c.append(acts); box.append(c); });
  box.appendChild(el("div", "hint", "PLUGINS")); const c = el("div", "conn"), top = el("div", "conn-top"), dot = el("span", "dot " + (browserStatus.connected ? "ok" : browserStatus.paired ? "" : "bad")); top.append(dot, el("strong", "", "Mythos Browser Control"), el("span", "chip", browserStatus.connected ? "verbunden" : browserStatus.paired ? "wartet" : "nicht gekoppelt")); c.append(top, el("div", "meta", "Steuert den sichtbaren Browser. Login, Passwort, Zahlung und Captcha bleiben immer bei dir.")); if (!browserStatus.paired) c.append(el("div", "paircode", browserStatus.code || "------"), el("div", "meta", "Diesen Code im Browser-Plugin unter „Mit Mythos Code koppeln“ eingeben.")); const actions = el("div", "conn-actions"), reset = el("button", "chip", browserStatus.paired ? "Neu koppeln" : "Neuen Code"); reset.onclick = async () => { browserStatus = await window.mythos.browser.reset(); renderConnections(); }; actions.append(reset); c.append(actions); box.append(c);
}
function openConnections() { $("connections").classList.add("open"); refreshBrowser(); }
function mcpReport() {
  if (!mcpStatus.length) return "🔌 Keine MCP-Server eingerichtet.\n/mcp bearbeiten – Server für dieses Projekt (.mcp.json)\n/mcp global – Server für alle Projekte";
  return "🔌 MCP-Server:\n" + mcpStatus.map((s) => (s.status === "connected" ? "✓ " : s.status === "error" ? "⚠ " : s.status === "auth" ? "🔑 " : "⏳ ") + s.name + " (" + s.scope + ") – " +
    (s.status === "connected" ? s.tools.length + " Werkzeuge: " + s.tools.map((t) => t.name).slice(0, 12).join(", ") : s.error || s.status)).join("\n") +
    "\n\n/mcp neu – neu verbinden · /mcp bearbeiten · /mcp global";
}

// ---------- Befehle ----------
const COMMANDS = [
  ["/sprache", "", "Sprachmodus: mit Mythos sprechen (Whisper + Piper, lokal)"],
  ["/heymythos", "an|aus", "Im Hintergrund auf „Hey Mythos“ hören (lokal)"],
  ["/agenten", "an|aus", "Multi-Agent: große Aufgaben parallel von mehreren Agenten bearbeiten"],
  ["/stimme", "[name]", "Stimme für den Sprachmodus wählen"],
  ["/sicherheit", "", "Sicherheitsstatus anzeigen"],
  ["/vertrauen", "an|aus", "Hooks/MCP-Server dieses Projekts erlauben oder sperren"],
  ["/besser", "[text]", "Aufgabe von Mythos präziser formulieren lassen"],
  ["/später", "<zeit> <aufgabe>", "Aufgabe planen: 22:30, morgen 8:00, 30m, 2h"],
  ["/geplant", "[löschen <nr>]", "Geplante Aufgaben anzeigen oder löschen"],
  ["/kompakt", "", "Langen Chat zusammenfassen und Tokens sparen"],
  ["/nochmal", "", "Letzte Antwort neu generieren"],
  ["/ton", "an|aus", "Ton, wenn eine Aufgabe fertig ist"],
  ["/review", "[schwerpunkt]", "Code-Review der Git-Änderungen (ändert nichts)"],
  ["/github", "[repo]", "GitHub verbinden oder ein Repo klonen, darin arbeiten und hochladen"],
  ["/pr", "[branch-name]", "Branch pushen und Pull Request erstellen"],
  ["/stats", "", "Projektstatistik: Dateien, Zeilen, Sprachen"],
  ["/export", "", "Chat als Markdown-Datei speichern"],
  ["/befehle", "", "Eigene Befehle anzeigen (.mythos/commands)"],
  ["/befehl-neu", "<name>", "Eigenen Befehl anlegen"],
  ["/skills", "[github-repo]", "Eigene Skills: schreiben, aus GitHub laden, ein- und ausschalten"],
  ["/skill-neu", "<name>", "Skill nur für dieses Projekt anlegen (.mythos/skills)"],
  ["/tasten", "", "Tastenkürzel anzeigen"],
  ["/update", "", "Nach einer neuen Version von Mythos Code suchen"],
  ["/image", "<beschreibung>", "KI-Bild erstellen – mit angehängtem Foto: das Foto bearbeiten"],
  ["/music", "<stil>", "Song komponieren, sofort und ohne Download, z. B. „düsterer Phonk, 90 Sekunden“"],
  ["/pixelbild", "<motiv> [hd]", "Von Mythos selbst gezeichnetes Bild 1024×1024 (mit „hd“ 1920×1080) – als PNG oder P6 speichern"],
  ["/goal", "<ziel>", "Mythos arbeitet ohne Schrittlimit selbstständig, bis das Ziel erreicht ist (Stopp jederzeit) – danach Zusammenfassung"],
  ["/weiter", "", "Unterbrochene oder gestoppte Arbeit fortsetzen"],
  ["/neu", "", "Neuen Chat starten (auch während ein anderer arbeitet)"],
  ["/projekt", "", "Projektordner wählen"],
  ["/raum", "[einladungslink]", "Gemeinsame Räume: mit anderen im selben Chat mit Mythos arbeiten (Live-Cursor, Notiz, Dateien)"],
  ["/rückblick", "", "Dein Mythos-Jahresrückblick: dein Jahr mit Mythos in Zahlen, Themen und Rekorden"],
  ["/einladen", "", "Freunde einladen: 7 Tage Light für sie, 7 Tage Pro für dich"],
  ["/anpassen", "[text]", "Eigene Anweisungen für Mythos – gelten auf Website, iPhone und hier"],
  ["/cloudpc", "[aufgabe]", "Mythos Cloud-PC öffnen: Agent mit eigenem Computer, du schaust live zu"],
  ["/modell", "[name]", "Modell anzeigen oder wechseln"],
  ["/vorschau", "[url|datei]", "Live-Vorschau öffnen (lädt bei Änderungen neu)"],
  ["/dateien", "", "Dateibaum ein-/ausblenden"],
  ["/terminal", "", "Terminal ein-/ausblenden"],
  ["/tests", "an|aus|jetzt|<befehl>", "Automatisch testen nach Änderungen"],
  ["/merken", "<text>", "Etwas ins Projekt-Gedächtnis (MYTHOS.md) schreiben"],
  ["/gedaechtnis", "", "Projekt-Gedächtnis anzeigen"],
  ["/git", "", "Git-Status anzeigen"],
  ["/commit", "[nachricht]", "Alles committen – ohne Nachricht schreibt Mythos sie"],
  ["/push", "", "git push"],
  ["/mcp", "[neu|bearbeiten|global]", "MCP-Server anzeigen und einrichten"],
  ["/plugins", "", "MCP- und Browser-Verbindungen verwalten"],
  ["/browser", "<aufgabe>", "Aufgabe an das gekoppelte Browser-Plugin senden"],
  ["/hooks", "[bearbeiten|global]", "Hooks anzeigen und einrichten"],
  ["/discord", "[token]|neu|aus", "Mythos über Discord Aufgaben geben (eigener Bot, antwortet dort)"],
  ["/handy", "<url>|test|aus", "Handy-Benachrichtigung (ntfy.sh-Thema oder Discord-Webhook)"],
  ["/connectoren", "", "Connector-Verzeichnis: Notion, GitHub, Canva, Jira … mit einem Klick verbinden"],
  ["/koppeln", "[neu|aus]", "Diesen PC vom Handy oder Browser steuern – mit demselben Konto ist er schon verbunden"],
  ["/warteschlange", "[leeren]", "Warteschlange anzeigen oder leeren"],
  ["/suche", "<text>", "Alle Chats durchsuchen"],
  ["/tokens", "", "Gemessenen MythosAI-Verbrauch dieses Chats anzeigen"],
  ["/design", "hell|dunkel", "Helles oder dunkles Design"],
  ["/wetter", "[ort|aus]", "Wetter-Ort festlegen: Wetterfragen ohne Ort (auch aus Discord/Handy) nutzen ihn"],
  ["/farbe", "[graphit|olive|terracotta|christmas|ocean|rose|violet]", "Farbdesign der App wählen (ohne Namen: Auswahl öffnen)"],
  ["/umbenennen", "<name>", "Aktuellen Chat umbenennen"],
  ["/vollzugriff", "an|aus", "Vollzugriff ein- oder ausschalten"],
  ["/hilfe", "", "Alle Befehle anzeigen"],
];
const needFolder = () => { if (!cfg.folder) { note("Wähle zuerst einen Projektordner."); return true; } return false; };

// ---------- Fernsteuerung vom Handy (/koppeln) ----------
// Ohne eigenen Server: Nachrichten laufen verschlüsselt (AES-GCM) über ntfy.sh. Der Schlüssel steckt nur im
// Link (#k=…), den das Handy einmal antippt; daraus werden auch die geheimen Themen-Namen abgeleitet.
// Aufgaben vom Handy laufen im gerade geöffneten Chat, wie normal eingetippt.
const RELAY = "https://ntfy.sh/";
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function relayKeys(key) {
  const raw = unb64u(key);
  const hex = (b) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
  const h = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("mythos-relay:" + key))).slice(0, 40);
  return { aes: await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]), inbox: "mythos-" + h + "-pc", outbox: "mythos-" + h + "-handy" };
}
async function relaySeal(aes, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, new TextEncoder().encode(JSON.stringify(obj))));
  const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
  return b64u(all);
}
async function relayOpen(aes, text) {
  const all = unb64u(String(text || "").trim());
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, aes, all.slice(12))));
}
let relay = null; // { keys, es, seen, queue, busy }
const remoteLink = (withKey) => CFG.site.replace(/\/$/, "") + "/code" + (withKey && cfg.relayKey ? "#k=" + cfg.relayKey : "");
async function relaySend(obj) {
  if (!relay) return;
  try { await fetch(RELAY + relay.keys.outbox, { method: "POST", body: await relaySeal(relay.keys.aes, obj) }); } catch { /* Handy fragt erneut */ }
}
function relayStop() { if (relay && relay.es) relay.es.close(); relay = null; }
async function relayStart() {
  if (!cfg.relayKey) return;
  relayStop();
  const me = { keys: await relayKeys(cfg.relayKey), es: null, seen: new Set(), queue: [], busy: false };
  relay = me;
  // Verpasste Aufgaben (PC war aus) nachholen: ntfy hält Nachrichten 12 Stunden.
  const es = new EventSource(RELAY + me.keys.inbox + "/sse?since=" + (cfg.relaySince || "12h"));
  me.es = es;
  es.onmessage = async (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.event !== "message" || relay !== me || me.seen.has(m.id)) return;
    me.seen.add(m.id);
    let msg; try { msg = await relayOpen(me.keys.aes, m.message); } catch { return; } // fremde/kaputte Nachricht
    if (cfg.relaySince !== m.id) { cfg.relaySince = m.id; window.mythos.setCfg(cfg); }
    if (msg.t === "hello") { relaySend({ t: "online", device: "Windows-PC" }); if (!msg.quiet) note("📱 Handy verbunden – Aufgaben von dort laufen jetzt in diesem Chat."); return; }
    if (msg.t !== "task" || !msg.id || me.seen.has(msg.id)) return;
    me.seen.add(msg.id);
    me.queue.push(msg);
    relayWork(me);
  };
}
async function relayWork(me) {
  if (me.busy) return;
  me.busy = true;
  try {
    while (me.queue.length && relay === me) {
      const task = me.queue.shift();
      await relaySend({ t: "ack", id: task.id });
      let text, status = "done";
      // Arbeitsschritte live ans Handy (höchstens alle 3 s, ntfy begrenzt die Nachrichtenzahl).
      let lastSent = "", lastAt = 0, pending = null, timer = 0;
      const flush = () => { timer = 0; if (!pending) return; const s = JSON.stringify(pending); pending = null; if (s === lastSent) return; lastSent = s; lastAt = Date.now(); return relaySend({ t: "progress", id: task.id, ...JSON.parse(s) }); };
      const progress = (p, final) => { pending = p; if (final) { clearTimeout(timer); return flush(); } if (!timer) timer = setTimeout(flush, Math.max(0, 3000 - (Date.now() - lastAt))); };
      try {
        // Vom Handy/Web für ein bestimmtes Projekt geschickt → dorthin wechseln (wenn hier gerade nichts läuft).
        if (task.project && task.project !== cfg.folder && projects().includes(task.project) && !isBusy(chat)) await setProject(task.project);
        if (task.chat && task.chat !== chat.id && !isBusy(chat)) await openChat(task.chat);
        text = await runRemoteText(task.text, "Handy", progress);
      } catch (e) { text = "⚠ " + e.message; status = "error"; }
      // ntfy-Nachrichten sind auf 4 KB begrenzt → lange Antworten in Teilen schicken.
      const parts = []; for (let i = 0; i < text.length; i += 700) parts.push(text.slice(i, i + 700));
      if (!parts.length) parts.push("");
      for (let i = 0; i < parts.length; i++) await relaySend({ t: "result", id: task.id, status, part: i, of: parts.length, text: parts[i] });
    }
  } finally { me.busy = false; }
}
/** Konto-Verbindung wie bei Claude: Der Relay-Schlüssel hängt am Mythos-Konto, das iPhone (und die
 *  Website /code) holen sich denselben Schlüssel über ihre Anmeldung – kein Link, kein Code nötig. */
async function relayAccount(reset) {
  if (!cfg.key) return false;
  if (!cfg.deviceId) { cfg.deviceId = b64u(crypto.getRandomValues(new Uint8Array(12))); }
  try {
    const r = await post("remote", { kind: "account", api_key: cfg.key, reset: !!reset, device_id: cfg.deviceId, device_name: cfg.deviceName || "Windows-PC" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.relay_key) return false;
    if (cfg.relayKey !== j.relay_key) { cfg.relayKey = j.relay_key; delete cfg.relaySince; }
    cfg.relayAccount = true; cfg.relayOff = false;
    window.mythos.setCfg(cfg);
    return true;
  } catch { return false; }
}
async function remotePairStart(fresh) {
  const viaAccount = await relayAccount(fresh);
  if (!viaAccount && (fresh || !cfg.relayKey)) { cfg.relayKey = b64u(crypto.getRandomValues(new Uint8Array(32))); delete cfg.relaySince; cfg.relayOff = false; window.mythos.setCfg(cfg); }
  await relayStart();
  if (viaAccount) {
    note("📱 **Mythos vom Handy steuern:** Öffne die **Mythos-iPhone-App** und tippe in der Seitenleiste auf **PC**. Sie verbindet sich automatisch über dein Konto, du musst nichts koppeln.\n\n" +
      "Im Browser geht es genauso: [" + remoteLink(false) + "](" + remoteLink(false) + ") öffnen und mit demselben Konto anmelden.\n\n" +
      "Neuen Schlüssel erzeugen (alle Handys werden getrennt und verbinden sich neu): **/koppeln neu** · Fernsteuerung aus: **/koppeln aus**");
    return;
  }
  const link = remoteLink(true);
  const sent = cfg.notify ? await window.mythos.push(cfg.notify, "Mythos Code", "📱 Tippe hier, um Mythos vom Handy aus Aufgaben zu schicken:\n" + link) : false;
  note("📱 **Mythos vom Handy schreiben:** Öffne auf dem Handy diesen Link:\n\n[" + link + "](" + link + ")\n\n" +
    (sent ? "Den Link habe ich dir auch dorthin geschickt, wo deine Benachrichtigungen ankommen (z. B. Discord). Einfach antippen.\n\n" : "Tipp: Mit **/handy <Discord-Webhook>** schickt Mythos dir den Link direkt aufs Handy.\n\n") +
    "📲 **Mythos-iPhone-App:** Link kopieren und im Tab **PC** auf „Link einfügen“ tippen, oder direkt öffnen: `mythosai://koppeln#k=" + cfg.relayKey + "`\n\n" +
    "Der Link ist dein persönlicher Schlüssel, gib ihn nicht weiter. Neuer Link (alter wird ungültig): **/koppeln neu** · Trennen: **/koppeln aus**");
}

/** Aufgabe von unterwegs (Handy-Seite, Discord) im aktuellen Chat ausführen und die Antwort als Text zurückgeben. */
async function runRemoteText(text, from, onProgress) {
  const c = chat;
  text = String(text || "").trim();
  if (/^(stop|stopp|abbrechen)$/i.test(text)) {
    if (!isBusy(c)) return "Mythos arbeitet gerade an nichts.";
    stop(c); noteTo(c, "■ Über " + from + " gestoppt."); return "■ Gestoppt.";
  }
  if (/^(status|stand)$/i.test(text)) {
    const r = runOf(c);
    return (isBusy(c) ? "⟳ Mythos arbeitet" + (r ? " seit " + fmt(Date.now() - r.t0) : "") : "✓ Mythos ist frei") + (c.goal ? "\n🎯 Ziel: " + c.goal + (c.goalStep ? " (Schritt " + c.goalStep + ")" : "") : "") + (cfg.folder ? "\n📁 " + base(cfg.folder) : "");
  }
  if (isBusy(c)) {
    const r = runOf(c);
    if (r && !r.stopped && !text.startsWith("/")) {
      (r.inject = r.inject || []).push({ q: text, att: [] }); addTo(c, "u", "💬 " + from + ": " + text + "  (wird bei nächster Gelegenheit berücksichtigt)");
      return "📥 Mythos arbeitet gerade und berücksichtigt das bei nächster Gelegenheit.";
    }
    return "Mythos arbeitet gerade. Schreib „stop“ zum Abbrechen oder versuch es gleich nochmal.";
  }
  if (!cfg.folder) return "Auf dem PC ist kein Projektordner geöffnet.";
  if (/^\/(goal|ziel)\s+\S/i.test(text) && !$("auto").checked) return "Für /goal braucht Mythos Vollzugriff. Schreib zuerst „/vollzugriff an“.";
  if (!text.startsWith("/") && !$("auto").checked) noteTo(c, "💬 " + from + ": Mythos fragt vor Änderungen am PC nach (Vollzugriff ist aus).");
  const startLen = c.view.length;
  // Sichere Arbeitsschritte (wie im Protokoll am PC, keine internen Gedanken) für die Fernsteuerung.
  let steps = [];
  const snap = (final) => {
    const r = runOf(c);
    if (r && r.activity) steps = r.activity.map((a) => String(a.text).slice(0, 100));
    if (!onProgress) return;
    const now = r ? (r.phase || (r.asking && r.out == null ? streamActivity(stripModus(r.stream)) : "") || "") : "";
    return onProgress({ steps: steps.slice(-15), total: steps.length, now: final ? "" : String(now).slice(0, 120), started: r ? r.t0 : undefined }, final);
  };
  await submit(c, text, []);
  await new Promise((r) => setTimeout(r, 300));
  while (isBusy(c)) { snap(false); await new Promise((r) => setTimeout(r, 700)); }
  if (onProgress && steps.length) await snap(true);
  const out = c.view.slice(startLen);
  const answer = out.filter((v) => v.cls === "a" || v.cls === "sum").map((v) => v.text);
  const notes = out.filter((v) => v.cls === "note" || v.cls === "done").map((v) => v.text);
  if (out.some((v) => v.cls === "gimg")) answer.push("Das Bild ist fertig und liegt im Chat am PC.");
  if (out.some((v) => v.cls === "song")) answer.push("Der Song ist fertig und liegt im Chat am PC.");
  const res = (answer.length ? answer.slice(-2).join("\n\n") + (notes.length ? "\n\n" + notes[notes.length - 1] : "") : notes.join("\n")).trim();
  return res || "(Mythos hat geantwortet, aber ohne Text, z. B. nur Dateien geändert. Auf dem PC nachsehen.)";
}

// ---------- Discord: Anfragen an Mythos aus Discord (/discord) ----------
// Ein eigener Discord-Bot hört mit. Nur die Person, die den Kopplungscode geschickt hat, darf Aufgaben geben
// (per Direktnachricht, mit @Erwähnung oder im gekoppelten Kanal). Mythos antwortet in Discord.
const DC_INTENTS = 1 | (1 << 9) | (1 << 12); // Server, Server-Nachrichten, Direktnachrichten
const DC_CONTENT = 1 << 15; // Nachrichteninhalt (im Developer Portal einschalten)
let dc = null; // { ws, hb, seq, botId, content, code, closed, queue, busy }
function dcStop() { if (!dc) return; dc.closed = true; clearInterval(dc.hb); clearTimeout(dc.retry); try { dc.ws && dc.ws.close(); } catch {} dc = null; }
function dcConnect(content) {
  if (!cfg.discordToken) return;
  const prev = dc; dcStop();
  dc = { seq: null, botId: cfg.discordBot && cfg.discordBot.id, content: content != null ? content : !(prev && prev.content === false), code: prev && prev.code, queue: [], busy: false, closed: false };
  const me = dc;
  const ws = new WebSocket("wss://gateway.discord.gg/?v=10&encoding=json"); me.ws = ws;
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.s != null) me.seq = m.s;
    if (m.op === 10) {
      clearInterval(me.hb);
      me.hb = setInterval(() => { try { ws.send(JSON.stringify({ op: 1, d: me.seq })); } catch {} }, m.d.heartbeat_interval);
      ws.send(JSON.stringify({ op: 2, d: { token: cfg.discordToken, intents: DC_INTENTS | (me.content ? DC_CONTENT : 0), properties: { os: "windows", browser: "MythosCode", device: "MythosCode" } } }));
    } else if (m.op === 1) ws.send(JSON.stringify({ op: 1, d: me.seq }));
    else if (m.op === 7 || m.op === 9) ws.close(4000);
    else if (m.op === 0 && m.t === "READY") me.botId = m.d.user.id;
    else if (m.op === 0 && m.t === "MESSAGE_CREATE") dcOnMessage(m.d);
  };
  ws.onclose = (ev) => {
    clearInterval(me.hb);
    if (me.closed || dc !== me) return;
    if (ev.code === 4004) { note("⚠ Discord: Der Bot-Token ist ungültig geworden. Neu verbinden mit /discord <token>."); dcStop(); return; }
    // 4014: Nachrichteninhalt ist im Developer Portal nicht erlaubt → ohne weitermachen (DMs und @Erwähnungen gehen trotzdem).
    if (ev.code === 4014 && me.content) { dcConnect(false); return; }
    me.retry = setTimeout(() => { if (dc === me) dcConnect(me.content); }, 5000);
  };
}
const dcApi = (method, p, body) => window.mythos.discord.api(method, p, body);
async function dcSend(channel, text, replyTo) {
  const parts = []; let rest = String(text || "").trim() || "(keine Antwort)";
  while (rest.length > 1900) { let cut = rest.lastIndexOf("\n", 1900); if (cut < 1000) cut = 1900; parts.push(rest.slice(0, cut)); rest = rest.slice(cut).trimStart(); }
  parts.push(rest);
  for (let i = 0; i < parts.length; i++) {
    await dcApi("POST", "/channels/" + channel + "/messages", Object.assign({ content: parts[i], allowed_mentions: { parse: [] } },
      i === 0 && replyTo ? { message_reference: { message_id: replyTo, fail_if_not_exists: false } } : {}));
  }
}
function dcOnMessage(d) {
  if (!dc || !d || !d.author || d.author.bot) return;
  const mentioned = (d.mentions || []).some((u) => u.id === dc.botId);
  const text = String(d.content || "").replace(new RegExp("<@!?" + dc.botId + ">", "g"), "").trim();
  if (!cfg.discordOwner) {
    if (dc.code && text === dc.code) {
      cfg.discordOwner = d.author.id; cfg.discordChannel = d.guild_id ? d.channel_id : ""; dc.code = null; window.mythos.setCfg(cfg);
      note("💬 Discord verbunden mit **" + (d.author.global_name || d.author.username) + "**. Anfragen von dort laufen jetzt in diesem Chat.");
      dcSend(d.channel_id, "✅ Verbunden! Schreib mir hier einfach, was Mythos auf deinem PC machen soll" + (d.guild_id ? " (in diesem Kanal oder mit @Erwähnung)" : "") + ".\nBeispiele: `/goal Baue eine Todo-App`, `Wetter morgen in Berlin?`, `status`, `stop`.", d.id);
    }
    return;
  }
  if (d.author.id !== cfg.discordOwner) return;
  if (d.guild_id && !mentioned && d.channel_id !== cfg.discordChannel) return;
  if (!text) return;
  dc.queue.push({ text, channel: d.channel_id, id: d.id, who: d.author.global_name || d.author.username });
  dcWork();
}
async function dcWork() {
  if (!dc || dc.busy) return;
  const me = dc; me.busy = true;
  try {
    while (me.queue.length && dc === me) {
      const t = me.queue.shift();
      try { await dcRunTask(t); } catch (e) { await dcSend(t.channel, "⚠ " + e.message, t.id); }
    }
  } finally { me.busy = false; }
}
async function dcRunTask(t) {
  dcApi("POST", "/channels/" + t.channel + "/typing");
  const typing = setInterval(() => { if (isBusy(chat)) dcApi("POST", "/channels/" + t.channel + "/typing"); }, 8000);
  try { return await dcSend(t.channel, await runRemoteText(t.text, "Discord"), t.id); } finally { clearInterval(typing); }
}
async function dcCommand(arg) {
  if (/^(aus|off|trennen|stop)$/i.test(arg)) {
    dcStop(); delete cfg.discordToken; delete cfg.discordBot; delete cfg.discordOwner; delete cfg.discordChannel; window.mythos.setCfg(cfg);
    return note("💬 Discord getrennt. Den Bot kannst du im Discord Developer Portal löschen.");
  }
  if ((/^(neu|koppeln)$/i.test(arg) || !arg) && cfg.discordToken && (arg || !cfg.discordOwner)) {
    delete cfg.discordOwner; delete cfg.discordChannel; window.mythos.setCfg(cfg);
    if (!dc) dcConnect();
    dc.code = String(Math.floor(100000 + Math.random() * 900000));
    return note("💬 Schick dem Bot in Discord diesen Code (als Direktnachricht oder mit @Erwähnung):\n\n## " + dc.code);
  }
  if (!arg) {
    if (cfg.discordToken && cfg.discordOwner) return note("💬 Discord ist verbunden" + (cfg.discordBot ? " (Bot **" + cfg.discordBot.name + "**)" : "") + ". Schreib dem Bot per Direktnachricht" + (cfg.discordChannel ? ", im gekoppelten Kanal" : "") + " oder mit @Erwähnung.\nIn Discord: `status`, `stop`, `/goal …` oder einfach eine Aufgabe.\nAndere Person koppeln: **/discord neu** · Trennen: **/discord aus**");
    return note("💬 **Mythos über Discord steuern** (einmalig einrichten, etwa 2 Minuten):\n\n" +
      "1. [discord.com/developers/applications](https://discord.com/developers/applications) öffnen → **New Application** → Name „Mythos“\n" +
      "2. Links **Bot** → **Reset Token** → Token kopieren. Darunter **Message Content Intent** einschalten und speichern.\n" +
      "3. Hier eingeben: **/discord DEIN-TOKEN**\n\n" +
      "Danach bekommst du einen Einladungslink für deinen Server (den mit der Ziel-Benachrichtigung) und einen Code zum Koppeln.");
  }
  note("💬 Prüfe den Bot-Token …");
  const r = await window.mythos.discord.check(arg);
  if (r.error) return note("⚠ " + r.error);
  cfg.discordToken = arg; cfg.discordBot = { id: r.id, name: r.name, appId: r.appId }; delete cfg.discordOwner; delete cfg.discordChannel;
  window.mythos.setCfg(cfg);
  dcConnect(r.content);
  dc.code = String(Math.floor(100000 + Math.random() * 900000));
  const invite = "https://discord.com/oauth2/authorize?client_id=" + r.appId + "&scope=bot&permissions=68608";
  note("💬 Bot **" + r.name + "** ist bereit.\n\n" +
    "1. [Bot auf deinen Server einladen](" + invite + ") (den Server, in dem die Ziel-Benachrichtigungen ankommen)\n" +
    "2. Schick dem Bot diesen Code, als Direktnachricht oder im Kanal mit @" + r.name + ":\n\n## " + dc.code + "\n\n" +
    (r.content ? "Danach reicht es, im selben Kanal zu schreiben." : "Tipp: Schalte im Developer Portal unter Bot den **Message Content Intent** ein, dann musst du im Kanal den Bot nicht jedes Mal erwähnen. Direktnachrichten gehen auch so."));
}

async function command(q) {
  const cmd = q.split(/\s+/)[0].toLowerCase(), arg = q.slice(cmd.length).trim();
  if (cmd !== "/goal" && cmd !== "/ziel" && editing != null) { editing = null; renderEdit(); }
  // /image macht kitSubmit (AI Create). /pixelbild: Bild in fester Größe (1024×1024, „hd“ 1920×1080). Mythos zeichnet den Code, die App rechnet daraus PNG/P6.
  if (cmd === "/pixelbild" || cmd === "/pixel" || cmd === "/p6") {
    const px = window.MythosPixel && window.MythosPixel.command(q);
    if (!px || !px.motif) return note("🖼 Beschreib dein Bild, z. B. `/pixelbild ein Drache über einer Burg` oder `/pixelbild hd Sonnenuntergang am Meer` (1920×1080). Speichern als PNG oder P6.");
    pushUser(chat, "🖼 " + px.motif + " · " + px.w + "×" + px.h, window.MythosPixel.prompt(px.motif, px.w, px.h), { q: q, att: [] });
    return runAgent(chat, { fresh: true });
  }
  if (cmd === "/discord") return dcCommand(arg);
  if (cmd === "/koppeln") {
    if (/^(aus|stop|trennen)$/i.test(arg)) { relayStop(); delete cfg.relayKey; delete cfg.relaySince; cfg.relayOff = true; window.mythos.setCfg(cfg); note("📱 Fernsteuerung aus. Einschalten mit **/koppeln**."); return; }
    return remotePairStart(/^(neu|new)$/i.test(arg));
  }

  if (cmd === "/goal" || cmd === "/ziel") {
    if (!arg) return note(chat.goal ? "🎯 Aktuelles Ziel: " + chat.goal + "\nBeenden mit /goal stop" : "So geht's: /goal <was Mythos erreichen soll>\nMythos arbeitet dann ohne Rückfragen, bis das Ziel erreicht ist, und fasst am Ende zusammen.");
    if (/^(stop|aus|ende|beenden)$/i.test(arg)) return endGoal();
    if (!$("auto").checked) { if (!confirm("Mit /goal arbeitet Mythos ohne Nachfragen weiter.\nVollzugriff dafür einschalten?")) return; setAuto(true); }
    pushUser(chat, "🎯 /goal " + arg, "Neues Ziel: " + arg + "\nArbeite jetzt komplett selbstständig daran, bis es erreicht und geprüft ist.", { q: "/goal " + arg });
    chat.goal = arg; chat.goalStep = 0; renderGoal();
    return runAgent(chat, { fresh: true });
  }
  if (cmd === "/sprache") return vm.on ? voiceStop() : voiceStart();
  if (cmd === "/heymythos") { const on = !/^(aus|off)$/i.test(arg); setWake(on); return note(on ? "👂 „Hey Mythos“ ist an – sag einfach „Hey Mythos, …“. Alles bleibt lokal auf deinem PC." : "👂 „Hey Mythos“ ist aus."); }
  if (cmd === "/agenten") { const on = !/^(aus|off)$/i.test(arg); setMulti(on); return note(on ? "🧩 Multi-Agent ist an – neue Aufgaben werden aufgeteilt und parallel bearbeitet." : "🧩 Multi-Agent ist aus."); }
  if (cmd === "/stimme") {
    const vs = window.MythosVoice.VOICES;
    if (!arg) return note("🔊 Stimmen:\n" + vs.map((v) => ((cfg.voice || vs[0].id) === v.id ? "● " : "○ ") + v.label).join("\n") + "\nWechseln: /stimme <name> oder im Sprachmodus oben rechts");
    const v = vs.find((x) => x.id === arg || x.label.toLowerCase().startsWith(arg.toLowerCase()));
    if (!v) return note("Unbekannte Stimme. Verfügbar: " + vs.map((x) => x.label.split(" ")[0]).join(", "));
    cfg.voice = v.id; settingTouched("voice"); accountSyncSoon(); window.mythos.setCfg(cfg); $("vvoice").value = v.id; window.MythosVoice.speaker.setVoice(v.id);
    return note("🔊 Stimme: " + v.label);
  }
  if (cmd === "/update" || cmd === "/version") return checkUpdate();
  if (cmd === "/sicherheit") return securityReport();
  if (cmd === "/vertrauen") { if (needFolder()) return; const on = !/^(aus|off|nein)$/i.test(arg); setTrust(cfg.folder, on); return note(on ? "🛡 Du vertraust „" + base(cfg.folder) + "“ – eigene Hooks und MCP-Server sind aktiv." : "🛡 Hooks und MCP-Server aus „" + base(cfg.folder) + "“ sind gesperrt."); }
  if (cmd === "/besser") return improvePrompt(arg);
  if (cmd === "/kompakt") return compactChat();
  if (cmd === "/nochmal") { const k = chat.view.map((v) => v.cls).lastIndexOf("done"); return k < 0 ? note("Es gibt noch keine Antwort zum Neu-Generieren.") : regenerate(k); }
  if (cmd === "/ton") { cfg.sound = !/^(aus|off)$/i.test(arg); window.mythos.setCfg(cfg); if (cfg.sound) playDone(true); return note(cfg.sound ? "🔔 Ton ist an." : "🔕 Ton ist aus."); }
  if (cmd === "/später" || cmd === "/spaeter") {
    const m = arg.match(/^(morgen\s+\d{1,2}[:.]\d{2}|\d{1,2}[:.]\d{2}|(?:\d+\s*h)?\s*(?:\d+\s*m(?:in)?)?\s*(?:\d+\s*s)?)\s+([\s\S]+)$/i);
    const at = m && parseWhen(m[1]);
    if (!m || !at || !m[2].trim()) return note("⏰ So geht's: /später 22:30 Tests laufen lassen · /später 30m Code aufräumen · /später morgen 8:00 Bericht schreiben\nDie App muss zu dem Zeitpunkt offen sein.");
    if (needFolder()) return;
    scheduled().push({ id: newId(), at, task: m[2].trim(), folder: cfg.folder }); scheduled().sort((a, b) => a.at - b.at);
    window.mythos.setCfg(cfg); renderSched();
    return note("⏰ Geplant für " + whenText(at) + ": " + m[2].trim() + "\nDie App muss dann offen sein (auch minimiert im Tray).");
  }
  if (cmd === "/geplant") {
    const del = arg.match(/^(löschen|loeschen|entfernen)\s+(\d+)$/i);
    if (del) { const k = +del[2] - 1; if (!scheduled()[k]) return note("Keine geplante Aufgabe Nr. " + del[2] + "."); const [x] = scheduled().splice(k, 1); window.mythos.setCfg(cfg); renderSched(); return note("⏰ Gelöscht: " + x.task); }
    return note(scheduled().length ? "⏰ Geplante Aufgaben:\n" + scheduled().map((s, k) => (k + 1) + ". " + whenText(s.at) + " – " + s.task + " (" + base(s.folder || "?") + ")").join("\n") + "\n\nLöschen: /geplant löschen <nr>" : "⏰ Nichts geplant. Beispiel: /später 22:30 Tests laufen lassen");
  }
  if (cmd === "/review") return codeReview(arg);
  if (cmd === "/github" || cmd === "/klonen") return arg && !/^(?:abmelden|aus|token)$/i.test(arg) ? submit(chat, "Klone " + arg + " in den Arbeitsordner und verschaff dir einen Überblick.", []) : openGithub(/^(?:abmelden|aus)$/i.test(arg));
  if (cmd === "/pr") return pullRequest(arg);
  if (cmd === "/stats") return projectStatsNote();
  if (cmd === "/export") return exportChat();
  if (cmd === "/tasten") return note("⌨ Tastenkürzel:\n" + SHORTCUTS.map((s) => s[0] + " – " + s[1]).join("\n"));
  if (cmd === "/befehle") { await loadCustomCommands(); return note(customCommands.length ? "🧩 Eigene Befehle:\n" + customCommands.map((c) => c.name + " – " + c.desc).join("\n") + "\n\nNeuer Befehl: /befehl-neu <name>" : "🧩 Noch keine eigenen Befehle.\nLeg einen an mit /befehl-neu <name> – das ist eine Markdown-Datei in .mythos/commands/. Die erste Zeile ist die Beschreibung, der Rest die Anweisung an Mythos; $ARGUMENTS wird durch das ersetzt, was du hinter den Befehl schreibst."); }
  if (cmd === "/befehl-neu") { if (!arg) return note("So geht's: /befehl-neu <name>, z. B. /befehl-neu tests"); const r = await window.mythos.commands.create(cfg.folder || null, arg); await loadCustomCommands(); return note("🧩 Befehl " + r.name + " angelegt und geöffnet: " + r.file + "\nNach dem Speichern steht er sofort im Befehlsmenü."); }
  if (cmd === "/skills" || cmd === "/skill") return openSkills(arg);
  if (cmd === "/skill-neu") { if (!arg) return note("So geht's: /skill-neu <name>, z. B. /skill-neu Referate"); const r = await window.mythos.skills.create(cfg.folder || null, arg); return note("📘 Skill angelegt und geöffnet: " + r.file + "\nNach dem Speichern kennt Mythos ihn ab der nächsten Nachricht."); }
  if (cmd === "/weiter") return chat.history.length ? continueChat() : note("Hier gibt es noch nichts zum Weitermachen.");
  if (cmd === "/neu") return newChat();
  if (cmd === "/projekt") return pickProject();
  if (cmd === "/raum" || cmd === "/raeume" || cmd === "/räume") return openRaeume(arg);
  if (cmd === "/rückblick" || cmd === "/rueckblick" || cmd === "/wrapped" || cmd === "/jahresrückblick") return openWrapped();
  if (cmd === "/einladen" || cmd === "/invite") return openInvite();
  if (cmd === "/cloudpc" || cmd === "/cloud-pc" || cmd === "/pc" || cmd === "/computer") return openCloudPc(arg);
  if (cmd === "/modell" || cmd === "/model") {
    const c = curModel();
    if (!arg) return note("🧠 Modelle (Aufwand mit /aufwand):\n" + fams().map((f) => (c.fam && f.id === c.fam.id ? "● " : "○ ") + famName(f) + " – " + f.desc).join("\n") + "\nWechseln: oben im Auswahlfeld oder /modell <name>");
    const q = arg.toLowerCase().replace(/^mythos\s*/, "");
    const f = fams().find((x) => x.id === q || x.name.toLowerCase() === q || q.startsWith(x.name.toLowerCase()));
    if (!f) return note("Unbekanntes Modell. Verfügbar: " + fams().map((x) => x.name).join(", "));
    const keep = f.efforts.find((x) => x.id === c.eff);
    return setModel(f.id + ":" + (keep ? keep.id : (f.efforts.find((x) => x.id === "normal") || f.efforts[0]).id));
  }
  if (cmd === "/aufwand" || cmd === "/effort") {
    const c = curModel(); const list = c.fam ? c.fam.efforts : [];
    if (!arg) return note("⚡ Aufwand für " + famName(c.fam) + ":\n" + list.map((e) => (e.id === c.eff ? "● " : "○ ") + effInfo(e.id).label + " – " + effInfo(e.id).hint).join("\n"));
    const q = arg.toLowerCase().replace(/\s+/g, "");
    const e = list.find((x) => x.id === q || effInfo(x.id).label.toLowerCase().replace(/\s+/g, "") === q);
    if (!e) return note("Gibt es bei " + famName(c.fam) + " nicht. Verfügbar: " + list.map((x) => effInfo(x.id).label).join(", "));
    return setModel(c.fam.id + ":" + e.id);
  }
  if (cmd === "/vorschau") { if (!arg && needFolder()) return; const r = await window.mythos.preview(arg, cfg.folder); if (r.error) return note("👁 " + r.error); inappOpen("preview", "👁 Vorschau", r.url, true, "mythos-preview"); return note("👁 Vorschau geöffnet: " + r.shown + "\nSie lädt automatisch neu, wenn sich Dateien im Projekt ändern."); }
  if (cmd === "/dateien") return toggleTree();
  if (cmd === "/terminal") return toggleTerm();
  if (cmd === "/tests") {
    if (needFolder()) return;
    const f = cfg.folder, detected = await window.mythos.tests.detect(f), own = cfg.testCmd && cfg.testCmd[f];
    if (/^(an|ein|on)$/i.test(arg)) { setAutoTest(true); return note("🧪 Automatisch testen ist an – nach Änderungen läuft " + (own || detected || "(noch kein Testbefehl – /tests <befehl>)") + "."); }
    if (/^(aus|off)$/i.test(arg)) { setAutoTest(false); return note("🧪 Automatisch testen ist aus."); }
    if (/^jetzt$/i.test(arg)) {
      const tc = own || detected; if (!tc) return note("🧪 Kein Testbefehl gefunden – mit /tests <befehl> festlegen.");
      const n = flash("⏳ Tests laufen: " + tc); const tr = await window.mythos.tests.run(f, tc, "manual-test"); n.remove();
      add("out", tr.text.slice(-4000), { cmd: tc }); return note(tr.code === 0 ? "🧪 Tests grün ✓" : "🧪 Tests fehlgeschlagen (Exit " + tr.code + ")");
    }
    if (arg) { cfg.testCmd = cfg.testCmd || {}; cfg.testCmd[f] = arg; window.mythos.setCfg(cfg); return note("🧪 Testbefehl für dieses Projekt: " + arg); }
    return note("🧪 Automatisch testen: " + (autoTestOn(f) ? "an" : "aus") + "\nTestbefehl: " + (own || detected || "keiner gefunden") + (own ? " (eigener)" : detected ? " (erkannt)" : "") + "\n/tests an · /tests aus · /tests jetzt · /tests <befehl>");
  }
  if (cmd === "/merken") {
    if (needFolder()) return;
    if (!arg) return note("So geht's: /merken <was Mythos sich für dieses Projekt merken soll>");
    await window.mythos.memory.add(cfg.folder, arg); return note("🧠 In " + prompts.memoryFile + " gemerkt: " + arg);
  }
  if (cmd === "/gedaechtnis" || cmd === "/gedächtnis") {
    const m = cfg.folder ? await window.mythos.memory.get(cfg.folder) : "";
    return note(m ? "🧠 " + prompts.memoryFile + ":\n" + m : "Noch kein Projekt-Gedächtnis. Mit /merken <text> anlegen – Mythos liest " + prompts.memoryFile + " dann bei jeder Aufgabe mit.");
  }
  if (cmd === "/git") { await refreshGit(); return note(gitInfo ? "⎇ " + gitInfo.branch + "\n" + (gitInfo.status.trim() || "Keine Änderungen ✓") : "Der Projektordner ist kein Git-Repository."); }
  if (cmd === "/commit") return gitCommit(arg);
  if (cmd === "/push") {
    if (needFolder()) return;
    const n = flash("⏳ git push…"); const r = await window.mythos.git.push(cfg.folder); n.remove();
    note((r.ok ? "✓ Gepusht\n" : "⚠ Push fehlgeschlagen\n") + r.out.trim()); return refreshGit();
  }
  if (cmd === "/connectoren" || cmd === "/connectors") { openDirectory(); return; }
  if (cmd === "/mcp") {
    if (/^neu/i.test(arg)) { for (const s of mcpStatus) await window.mythos.mcp.restart(s.name); await configureMcp(); return note("🔌 MCP-Server werden neu verbunden …"); }
    if (/^bearbeiten/i.test(arg)) { if (needFolder()) return; const f = await window.mythos.openConfig("mcp-project", cfg.folder); return note("🔌 Geöffnet: " + f + "\nNach dem Speichern: /mcp neu"); }
    if (/^global/i.test(arg)) { const f = await window.mythos.openConfig("mcp-global", cfg.folder); return note("🔌 Geöffnet: " + f + "\nNach dem Speichern: /mcp neu"); }
    return note(mcpReport());
  }
  if (cmd === "/plugins") return openConnections();
  if (cmd === "/browser") { if (!arg) return openConnections(); const r = await window.mythos.browser.task(arg); return note(r.ok ? "◎ Browser-Aufgabe gestartet: " + arg : "⚠ " + r.error); }
  if (cmd === "/hooks") {
    if (/^bearbeiten/i.test(arg)) { if (needFolder()) return; const f = await window.mythos.openConfig("hooks-project", cfg.folder); return note("⚓ Geöffnet: " + f); }
    if (/^global/i.test(arg)) { const f = await window.mythos.openConfig("hooks-global", cfg.folder); return note("⚓ Geöffnet: " + f); }
    const h = await window.mythos.hooks.list(cfg.folder || null), lines = [];
    Object.entries(h).forEach(([ev, list]) => list.filter((x) => !x.disabled).forEach((x) => lines.push(ev + (x.matcher ? " [" + x.matcher + "]" : "") + ": " + x.command)));
    return note(lines.length ? "⚓ Aktive Hooks:\n" + lines.join("\n") + "\n\n/hooks bearbeiten · /hooks global"
      : "⚓ Keine Hooks aktiv.\nHooks sind Befehle, die automatisch laufen: PreToolUse (vor einem Werkzeug, Exit-Code 2 blockiert), PostToolUse (danach, z. B. Formatter), Stop (wenn eine Aufgabe endet).\n/hooks bearbeiten – für dieses Projekt · /hooks global – für alle");
  }
  if (cmd === "/handy") {
    if (/^(aus|off)$/i.test(arg)) { delete cfg.notify; window.mythos.setCfg(cfg); return note("📱 Handy-Benachrichtigung aus."); }
    if (/^test$/i.test(arg)) return note(cfg.notify && await window.mythos.push(cfg.notify, "Mythos Code", "Test – Benachrichtigungen funktionieren ✓") ? "📱 Test gesendet ✓" : "📱 Senden fehlgeschlagen – URL prüfen (/handy <url>).");
    if (!/^https:\/\//i.test(arg)) return note("📱 So geht's: App „ntfy“ aufs Handy, ein geheimes Thema abonnieren, dann:\n/handy https://ntfy.sh/dein-geheimes-thema\nOder einen Discord-Webhook-Link angeben. Test: /handy test");
    cfg.notify = arg; window.mythos.setCfg(cfg);
    return note("📱 Gespeichert. Bei /goal und Aufgaben über 1 Minute bekommst du eine Nachricht aufs Handy. Test: /handy test");
  }
  if (cmd === "/warteschlange") {
    const q2 = chat.queue || [];
    if (/^leeren$/i.test(arg)) { chat.queue = []; renderQueue(); return note("Warteschlange geleert."); }
    return note(q2.length ? "⏳ Warteschlange:\n" + q2.map((it, i) => (i + 1) + ". " + it.q).join("\n") : "Die Warteschlange ist leer. Tipp: Während Mythos arbeitet, reiht Enter neue Aufgaben ein.");
  }
  if (cmd === "/suche") { $("csearch").value = arg; searchQ = arg; renderSide(); return $("csearch").focus(); }
  if (cmd === "/tokens") { const t = chat.tokens || { in: 0, out: 0 }; return note(fmtTok(t.in) + " Eingabe + " + fmtTok(t.out) + " Ausgabe = " + fmtTok(t.in + t.out) + " MythosAI Tokens" + (t.unknown ? " · " + t.unknown + " Aufrufe ohne Anbieterwerte" : "")); }
  if (cmd === "/wetter") {
    const q = (arg || "").trim();
    if (!q) return note(cfg.weatherPlace ? "🌤 Wetter-Ort: **" + cfg.weatherPlace + "**. Frag einfach „Wie wird das Wetter morgen?“ – hier, in Discord oder vom Handy. Ändern: /wetter <ort> · Löschen: /wetter aus" : "🌤 Frag Mythos einfach nach dem Wetter, z. B. „Wetter in Hamburg morgen?“. Mit **/wetter <ort>** legst du einen Standard-Ort fest.");
    if (/^(aus|off|löschen)$/i.test(q)) { delete cfg.weatherPlace; window.mythos.setCfg(cfg); return flash("Wetter-Ort gelöscht"); }
    cfg.weatherPlace = q.slice(0, 80); window.mythos.setCfg(cfg); return flash("Wetter-Ort: " + cfg.weatherPlace);
  }
  if (cmd === "/farbe") { const q = (arg || "").trim().toLowerCase(); if (!q) { window.openThemePanel(); return; } const t = window.MythosThemes.find((x) => x.id === q || x.label.toLowerCase() === q); if (t) { window.setColorTheme(t.id); flash("Farbdesign: " + t.label); } else flash("Unbekannte Farbe. Möglich: " + window.MythosThemes.map((x) => x.id).join(", ")); return; }
  if (cmd === "/design") { setTheme(/^hell|light/i.test(arg) ? "light" : /^dunkel|dark/i.test(arg) ? "dark" : cfg.theme === "light" ? "dark" : "light"); return; }
  if (cmd === "/umbenennen") {
    if (!arg) return note("So geht's: /umbenennen <neuer Name>");
    chat.title = arg.slice(0, 80); chat.autoTitle = false; note("✎ Chat heißt jetzt „" + chat.title + "“."); return chat.history.length ? saveChat(chat) : renderSide();
  }
  if (cmd === "/vollzugriff") { const on = !/^(aus|off|0)$/i.test(arg); setAuto(on); return note(on ? "Vollzugriff ist an – Mythos fragt nicht mehr nach." : "Vollzugriff ist aus – Mythos fragt vor Befehlen nach."); }
  if (cmd === "/anpassen" || cmd === "/anweisungen") return customizeCommand(arg);
  if (cmd === "/hilfe" || cmd === "/help") return note(COMMANDS.map((c) => c[0] + (c[1] ? " " + c[1] : "") + " – " + c[2]).join("\n"));
  const own = customCommands.find((c) => c.name === cmd);
  if (own) {
    if (isBusy(chat)) { (chat.queue = chat.queue || []).push({ q: fillCustom(own, arg), att: [] }); return renderQueue(); }
    pushUser(chat, "🧩 " + cmd + (arg ? " " + arg : ""), fillCustom(own, arg), { q: cmd + (arg ? " " + arg : "") });
    return runAgent(chat, { fresh: true });
  }
  if (!isBusy(chat) && kitSubmit(chat, q, [])) return;
  note("Unbekannter Befehl: " + cmd + " – /hilfe zeigt alle Befehle.");
}
function renderSlash() {
  const v = $("inp").value, box = $("slash");
  // Oben das Wichtigste, dann deine eigenen Skills, Connectoren und Befehle, dann der Rest.
  // Nur „/“: das Wichtigste plus Eigenes. Beim Weitertippen findet man alles.
  const top = ["/goal", "/weiter", "/image", "/sprache", "/vorschau", "/connectoren", "/skills", "/hilfe"], first = (c) => top.includes(c[0]);
  const all = COMMANDS.filter(first).sort((a, b) => top.indexOf(a[0]) - top.indexOf(b[0])).concat(kitSlash(v), customCommands.map((c) => [c.name, "", "🧩 " + c.desc]), v === "/" ? [] : COMMANDS.filter((c) => !first(c)));
  const list = /^\/\S*$/.test(v) ? all.filter((c) => c[0].startsWith(v.toLowerCase())) : [];
  box.textContent = ""; box.dataset.mode = list.length ? "slash" : ""; box.style.display = list.length ? "flex" : "none";
  if (!list.length) renderMention();
  list.forEach((c) => {
    const b = el("button"); b.append(el("span", "c", c[0] + (c[1] ? " " + c[1] : "")), el("span", "d", c[2]));
    b.onclick = () => { $("inp").value = c[0] + (c[1] ? " " : ""); renderSlash(); grow(); $("inp").focus(); };
    box.appendChild(b);
  });
}

// ---------- Artifacts: geänderte Dateien, Code-Blöcke und Bilder aus deinen Chats ----------
async function openArtifacts() {
  $("artifacts").classList.add("open");
  const body = $("artBody"); body.textContent = ""; body.appendChild(el("div", "hint", "Lade …"));
  let metas = []; try { metas = (await window.mythos.chats.list()).slice(0, 40); } catch (e) { /* leer */ }
  const items = [];
  for (const meta of metas) {
    const c = runs.has(meta.id) ? runs.get(meta.id).chat : (chat && chat.id === meta.id ? chat : await window.mythos.chats.get(meta.id).catch(() => null));
    if (!c || !c.view) continue;
    for (const v of c.view) {
      if (v.cls === "gimg") items.push({ kind: "img", chat: c, title: v.text, src: v.src });
      else if (v.cls === "diff") items.push({ kind: "file", chat: c, title: v.path, sub: "+" + v.d.added + " −" + v.d.removed, text: v.d.lines.filter((l) => l[0] !== "-").map((l) => l[1]).join("\n") });
      else if ((v.cls === "a" || v.cls === "sum") && v.text) {
        const re = /```([\w+-]*)\n([\s\S]*?)```/g; let m;
        while ((m = re.exec(v.text))) if (m[2].split("\n").length >= 3) items.push({ kind: "code", chat: c, title: m[1] || "Code", text: m[2].trimEnd() });
      }
    }
    if (items.length > 150) break;
  }
  body.textContent = "";
  if (!items.length) return body.appendChild(el("div", "hint", "Noch nichts erstellt. Geänderte Dateien, Code und Bilder aus deinen Chats landen automatisch hier."));
  items.forEach((it) => {
    const box = el("div", "art"), head = el("div", "ah");
    head.append(el("span", "", it.kind === "img" ? "🖼" : it.kind === "file" ? "✎" : "⟨⟩"), el("span", "n", it.title), el("span", "", it.sub || (it.chat.title || "Chat")));
    if (it.text) { const cp = el("button", "chip", "Kopieren"); cp.onclick = () => { navigator.clipboard.writeText(it.text); cp.textContent = "✓ Kopiert"; }; head.appendChild(cp); }
    const go = el("button", "chip", "Zum Chat"); go.onclick = () => { $("artifacts").classList.remove("open"); openChat(it.chat.id); }; head.appendChild(go);
    box.appendChild(head);
    if (it.kind === "img") { const im = el("img"); im.src = it.src; box.appendChild(im); }
    else box.appendChild(el("pre", "", it.text.slice(0, 4000)));
    body.appendChild(box);
  });
}

// ---------- Einstellungen: Modell + Aufwand (oben, wie bei Claude), Design, automatisch testen ----------
// Modelle + Aufwände kommen aus dem gemeinsamen Katalog (prompts.catalog) – wie auf der Website.
const LEGACY_MODEL = { "mythos-code": "code15:high", "mythos-v2": "v2:high", "mythos-sonnet": "v1:high", "mythos-lite": "pebble:normal" };
const fams = () => (prompts.catalog && prompts.catalog.families) || [];
const effInfo = (id) => ((prompts.catalog && prompts.catalog.efforts) || {})[id] || { label: id, hint: "" };
function normModel(id) {
  const s = LEGACY_MODEL[id] || String(id || "code15:high");
  const [f, e] = s.split(":");
  const fam = fams().find((x) => x.id === f) || fams().find((x) => x.id === "code15") || fams()[0];
  if (!fam) return s;
  const eff = fam.efforts.find((x) => x.id === e) || fam.efforts.find((x) => x.id === "high") || fam.efforts.find((x) => x.id === "normal") || fam.efforts[0];
  return fam.id + ":" + eff.id;
}
function curModel() { const n = normModel(cfg.model); const [f, e] = n.split(":"); const fam = fams().find((x) => x.id === f); return { id: n, fam, eff: e }; }
const famName = (f) => f ? "Mythos " + f.name + " " + f.version : "Mythos";
// Aufwand → Denk-Tiefe und Antwortlänge für v1-messages
const EFFORT_WIRE = { instant: "low", low: "low", normal: "normal", high: "high", ultra: "max", ultracode: "max", giga: "max" };
const EFFORT_TOKENS = { instant: 2000, low: 4000, normal: 8000, high: 16000, ultra: 24000, ultracode: 28000, giga: 32000 };
const wireEffort = () => EFFORT_WIRE[curModel().eff] || "normal";
const wireTokens = () => EFFORT_TOKENS[curModel().eff] || 8000;
function setModel(id, quiet, origin) {
  const prev = curModel().fam;
  cfg.model = normModel(id); window.mythos.setCfg(cfg); renderModelBtn();
  const c = curModel();
  if (c.fam && (!prev || prev.id !== c.fam.id)) playSelectFx(c.fam.theme, origin);
  pushFx({ model: c.id });
  if (!quiet) note("🧠 Modell: " + famName(c.fam) + " · " + effInfo(c.eff).label + " – gilt ab der nächsten Aufgabe.");
}
function setEffort(id) { const c = curModel(); setModel(c.fam.id + ":" + id, true); }
/** Logo der Modellfamilie in ihrer Farbe. */
function modelMark(fam) { const m = el("span", "mlg"); if (fam) { m.innerHTML = kit.modelLogo(fam.id, 18); m.style.setProperty("--ia", fam.theme.a); } return m; }
function renderModelBtn() {
  const c = curModel(); const btn = $("modelBtn"); btn.textContent = "";
  const gem = modelMark(c.fam);
  btn.append(gem, el("b", "", famName(c.fam)), el("span", "eff", effInfo(c.eff).label), el("span", "car", "▾"));
}
function renderModelMenu() {
  const box = $("modelMenu"); box.textContent = ""; const c = curModel();
  fams().forEach((f) => {
    const b = el("button", "mm mfx-item" + (c.fam && f.id === c.fam.id ? " on" : ""));
    b.dataset.fx = f.theme.fx; b.style.setProperty("--ia", f.theme.a); b.style.setProperty("--ib", f.theme.b);
    const txt = el("span", "mmtx"); txt.append(el("span", "mt", famName(f) + (f.minTier === "pro" ? "  ·  Pro" : "")), el("span", "md", f.desc));
    b.append(modelMark(f), txt);
    b.onclick = (ev) => { const keep = f.efforts.find((x) => x.id === c.eff); setModel(f.id + ":" + (keep ? keep.id : (f.efforts.find((x) => x.id === "normal") || f.efforts[0]).id), true, { x: ev.clientX, y: ev.clientY }); renderModelMenu(); };
    box.appendChild(b);
  });
  box.appendChild(el("div", "mmsec", "Aufwand"));
  (c.fam ? c.fam.efforts : []).forEach((e) => {
    const i = effInfo(e.id);
    const b = el("button", "mm row" + (e.id === c.eff ? " on" : ""));
    b.append(el("span", "mt", i.label), el("span", "md", i.hint)); b.onclick = () => { setEffort(e.id); renderModelMenu(); };
    box.appendChild(b);
  });
  const fxRow = el("label", "mmfx"); const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = !!fxState.on;
  cb.onchange = () => pushFx({ on: cb.checked, model: curModel().id });
  fxRow.append(cb, el("span", "", "Modell-Animationseffekte (überall mit deinem Konto)"));
  box.appendChild(fxRow);
}

// ---------- Modell-Animationseffekte (kontoweit über cli-auth „prefs“) ----------
let fxState = cfg.fx || { on: false, model: "", at: 0 };
function applyFx() {
  const on = !!fxState.on, n = normModel(fxState.model || cfg.model), fam = fams().find((x) => x.id === n.split(":")[0]);
  document.body.classList.toggle("mfx-on", on && !!fam);
  let layer = document.getElementById("mfxLayer");
  if (!on || !fam) { if (layer) layer.remove(); if (window.MythosFx) window.MythosFx.stop(); return; }
  if (window.MythosFx) window.MythosFx.start(fam.theme);
  const r = document.body.style; r.setProperty("--mfx-a", fam.theme.a); r.setProperty("--mfx-b", fam.theme.b); r.setProperty("--mfx-glow", fam.theme.glow);
  if (layer && layer.dataset.fam === fam.id) return;
  if (layer) layer.remove();
  layer = el("div", "mfx-layer mfx-" + fam.theme.fx); layer.id = "mfxLayer"; layer.dataset.fam = fam.id;
  layer.append(el("div", "mfx-aurora"), el("div", "mfx-edge"));
  for (let k = 0; k < 0; k++) { const d = el("i", "mfx-dot"); const sz = 2 + (k * 5) % 4; d.style.cssText = "left:" + (k * 37 % 100) + "%;animation-delay:-" + (k * 1.7 % 14) + "s;animation-duration:" + (10 + k * 7 % 9) + "s;width:" + sz + "px;height:" + sz + "px"; layer.appendChild(d); }
  if (fam.theme.fx === "lightning") layer.appendChild(el("div", "mfx-bolt")); if (fam.theme.fx === "orbit") layer.appendChild(el("div", "mfx-ring"));
  document.body.appendChild(layer);
}
function playSelectFx(theme, origin) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const o = origin || { x: 120, y: 30 }; const fx = el("div", "mfx-select mfx-select-" + theme.fx);
  fx.style.cssText = "--sa:" + theme.a + ";--sb:" + theme.b + ";--sg:" + theme.glow + ";--sx:" + o.x + "px;--sy:" + o.y + "px";
  for (let k = 0; k < 8; k++) { const p = el("i"); const an = k / 8 * Math.PI * 2, ds = 50 + Math.random() * 90; p.style.setProperty("--dx", Math.cos(an) * ds + "px"); p.style.setProperty("--dy", Math.sin(an) * ds + "px"); fx.appendChild(p); }
  document.body.appendChild(fx); setTimeout(() => fx.remove(), 1800);
  if (window.MythosFx) setTimeout(() => window.MythosFx.burst(o.x, o.y, 0.45), 60);
}
async function pushFx(change) {
  fxState = Object.assign({}, fxState, change, { at: Date.now() }); cfg.fx = fxState; window.mythos.setCfg(cfg); applyFx();
  if (!cfg.key) return;
  try { await post("cli-auth", { action: "prefs", api_key: cfg.key, set: { on: fxState.on, model: fxState.model } }); } catch { /* offline */ }
}
async function pullFx() {
  if (!cfg.key) return applyFx();
  try {
    const r = await post("cli-auth", { action: "prefs", api_key: cfg.key }); const j = await r.json();
    if (j && j.fx && (j.fx.at || 0) > (fxState.at || 0)) { fxState = j.fx; cfg.fx = fxState; window.mythos.setCfg(cfg); }
  } catch { /* offline */ }
  applyFx();
}
setInterval(() => { if (document.visibilityState === "visible") pullFx(); }, 20000);
function toggleModelMenu(open) {
  const box = $("modelMenu"), on = open ?? box.style.display !== "flex";
  if (on) renderModelMenu();
  box.style.display = on ? "flex" : "none";
}
function renderModels() {
  const s = $("model"); s.textContent = "";
  prompts.models.forEach((m) => { const o = el("option", "", m.label); o.value = m.id; o.title = m.desc; s.appendChild(o); });
  cfg.model = normModel(cfg.model); s.value = cfg.model;
  renderModelBtn(); pullFx();
}
function applyTheme() { document.body.classList.toggle("light", cfg.theme === "light"); $("btnTheme").textContent = cfg.theme === "light" ? "🌙" : "☀"; }
function setTheme(t) { cfg.theme = t; settingTouched("theme"); window.mythos.setCfg(cfg); applyTheme(); accountSyncSoon(); }
function setAutoTest(on) { cfg.autoTest = cfg.autoTest || {}; cfg.autoTest[cfg.folder] = !!on; window.mythos.setCfg(cfg); $("autotest").checked = !!on; }

// ---------- Bearbeiten ----------
function renderEdit() { $("editbar").style.display = editing == null ? "none" : "flex"; }
function startEdit(i) {
  if (isBusy(chat)) return; const it = chat.view[i]; if (!it) return;
  if (chat.compactedAt && i < chat.compactedAt) return note("✎ Nachrichten vor dem Komprimieren lassen sich nicht mehr bearbeiten.");
  editing = i; $("inp").value = it.q != null ? it.q : it.text; attach = (it.att || []).slice(); renderFiles(); grow(); renderEdit(); $("inp").focus();
}
function cancelEdit() {
  if (editing == null) return;
  editing = null; $("inp").value = ""; attach = []; renderFiles(); grow(); renderEdit();
}

// ---------- Gespeicherte Chats ----------
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function newChat() {
  inappHide();
  chat = { id: newId(), title: "Neuer Chat", folder: cfg.folder || "", created: Date.now(), updated: Date.now(), history: [], view: [] };
  cancelEdit(); renderChat(); renderSide(); $("inp").focus();
}
async function saveChat(c) {
  if (!c.history.length) return;
  c.updated = Date.now();
  const copy = Object.assign({}, c); delete copy.queue; // Warteschlange nur im Speicher
  await window.mythos.chats.save(copy); renderSide(); accountSyncSoon();
}
async function openChat(id) {
  inappHide();
  if (chat && chat.id === id) return;
  let c = runs.has(id) ? runs.get(id).chat : await window.mythos.chats.get(id);
  if (!c) return renderSide();
  chat = c; chat.view = chat.view || []; chat.history = chat.history || []; cancelEdit();
  if (c.folder && c.folder !== cfg.folder) await setFolder(c.folder);
  renderChat(); renderSide();
}
// KI-Chatname: nach der ersten Antwort ein kurzer, passender Titel statt der abgeschnittenen ersten Nachricht.
async function titleChat(c) {
  const temp = c.autoTitle; c.autoTitle = false;
  const first = (cls) => (c.view.find((v) => cls.includes(v.cls)) || {}).text || "";
  const q = first(["u"]), a = first(["a", "sum"]);
  if (!q) return;
  const run = { stopped: false, ctl: null, model: normModel(cfg.model), chat: c };
  const t0 = setTimeout(() => { run.stopped = true; if (run.ctl) run.ctl.abort(); }, 30000);
  try {
    const raw = (await call(run, [{ role: "user", content: "Erste Nachricht:\n" + q.slice(0, 1200) + "\n\nAntwort:\n" + a.slice(0, 1200) + "\n\nGib diesem Chat einen Titel." }],
      "Du gibst Chats kurze, treffende Titel: 2 bis 5 Wörter, Sprache des Nutzers, keine Anführungszeichen, kein Punkt am Ende, keine Emojis. Antworte NUR mit dem Titel, ohne Werkzeuge.")).text;
    const t = raw.replace(TOOL_BLOCK_RE, "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim().split("\n")[0]
      .replace(/^\s*(titel|title)\s*:\s*/i, "").replace(/[*_#`]+/g, "").replace(/^["'„“”«»\s]+|["'„“”«»\s]+$/g, "").replace(/[.!]+$/, "").trim().slice(0, 60);
    // Inzwischen selbst umbenannt? Dann bleibt der eigene Name.
    if (t && c.title === temp) { c.title = t; await saveChat(c); }
  } catch (e) { /* Titel bleibt die erste Nachricht */ } finally { clearTimeout(t0); }
}
async function deleteChat(c) {
  if (runs.has(c.id)) return note("Dieser Chat arbeitet gerade – erst stoppen, dann löschen.");
  if (!confirm("Chat „" + (c.title || "Chat") + "“ löschen?")) return;
  await window.mythos.chats.remove(c.id);
  if (chat.id === c.id) newChat(); else renderSide();
}
function renameChat(c, span) {
  const inp = el("input", "ren"); inp.value = c.title || ""; span.replaceWith(inp); inp.focus(); inp.select();
  inp.onclick = (e) => e.stopPropagation();
  let done = false;
  const finish = async (ok) => {
    if (done) return; done = true; const t = inp.value.trim().slice(0, 80);
    if (ok && t) {
      const full = chat.id === c.id ? chat : runs.has(c.id) ? runs.get(c.id).chat : await window.mythos.chats.get(c.id);
      if (full) { full.title = t; full.autoTitle = false; await saveChat(full); }
    }
    renderSide();
  };
  inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); };
  inp.onblur = () => finish(true);
}

// ---------- Projekte ----------
const projects = () => (cfg.projects = cfg.projects || []);
function addProject(p) { if (p && !projects().includes(p)) projects().unshift(p); }
function renderHeader() {
  $("folder").textContent = cfg.folder ? base(cfg.folder) : "Projekt wählen"; $("btnFolder").title = cfg.folder || "Projektordner wählen";
  $("autotest").checked = autoTestOn(cfg.folder);
}
// Aktiven Projektordner wechseln (Git, MCP, Dateibaum, Terminal ziehen mit).
async function setFolder(p) {
  cfg.folder = p || ""; addProject(p); await window.mythos.setCfg(cfg);
  renderHeader(); refreshGit(); configureMcp(); loadCustomCommands(); checkTrust(cfg.folder);
  if (treeOpen()) { expanded.clear(); renderTree(); }
  if (!termBusy) { termCwd = cfg.folder || termCwd; renderTermPrompt(); }
}
async function setProject(p) {
  await setFolder(p);
  if (chat.history.length || isBusy(chat)) newChat(); else { chat.folder = cfg.folder; renderSide(); }
}
async function pickProject() { const f = await window.mythos.pickFolder(); if (f) setProject(f); }
async function removeProject(p) {
  cfg.projects = projects().filter((x) => x !== p);
  if (cfg.folder === p) return setProject(cfg.projects[0] || "");
  await window.mythos.setCfg(cfg); renderSide();
}
function chatRow(c, snippet) {
  const running = runs.has(c.id);
  const row = el("div", "item" + (chat && c.id === chat.id ? " on" : "") + (running ? " running" : "")); row.title = c.title || "Chat";
  const name = el("span", "name", (running ? "⏳ " : "") + (c.title || "Chat"));
  const date = el("span", "date", new Date(c.updated || Date.now()).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }));
  const ed = el("button", "x", "✎"); ed.title = "Umbenennen"; ed.onclick = (e) => { e.stopPropagation(); renameChat(c, name); };
  const x = el("button", "x", running ? "■" : "✕"); x.title = running ? "Stoppen" : "Löschen";
  x.onclick = (e) => { e.stopPropagation(); running ? stop(runs.get(c.id).chat) : deleteChat(c); };
  const isPinned = pinned().includes(c.id);
  if (isPinned) name.textContent = "📌 " + name.textContent;
  const pn = el("button", "x", isPinned ? "📍" : "📌"); pn.title = isPinned ? "Lösen" : "Anpinnen"; pn.onclick = (e) => { e.stopPropagation(); togglePin(c.id); };
  row.append(name, date, pn, ed, x); row.onclick = () => openChat(c.id);
  if (snippet == null) return row;
  const wrap = el("div", "hit"); wrap.append(row, el("div", "snip", (c.folder ? "📁 " + base(c.folder) + " · " : "") + snippet));
  wrap.onclick = () => openChat(c.id); return wrap;
}
async function renderSide() {
  const pl = $("plist"); pl.textContent = "";
  projects().forEach((p) => {
    const row = el("div", "item" + (p === cfg.folder ? " on" : "")); row.title = p;
    const x = el("button", "x", "✕"); x.title = "Aus der Liste entfernen (Dateien bleiben)"; x.onclick = (e) => { e.stopPropagation(); removeProject(p); };
    row.append(el("span", "name", "📁 " + base(p)), x);
    row.onclick = () => { if (p !== cfg.folder) setProject(p); };
    pl.appendChild(row);
  });
  if (!projects().length) pl.appendChild(el("div", "hint", "Noch keine Projekte"));
  // Laufende Aufgaben aus allen Projekten
  const al = $("alist"); al.textContent = "";
  const active = [...runs.values()].map((r) => r.chat);
  $("asec").style.display = active.length ? "" : "none";
  active.forEach((c) => al.appendChild(chatRow(c, "arbeitet seit " + fmt(Date.now() - runs.get(c.id).t0))));
  const q = searchQ.trim();
  let list = [];
  try { list = q ? await window.mythos.chats.search(q) : (await window.mythos.chats.list()).filter((c) => (c.folder || "") === (cfg.folder || "")); } catch (e) {}
  if (q !== searchQ.trim()) return; // inzwischen neue Suche
  if (!q) {
    recentTitles = list.slice(0, 8).map((c) => c.title || "");
    // Erste Vorschläge kamen vor der Chatliste: jetzt einmal passend zu deinen Chats neu wählen.
    if (recentTitles.length && suggFor && !suggFor.personal && suggFor.id === chat.id) fillSugg($("startSugg"), true);
  }
  const cl = $("clist"); cl.textContent = "";
  if (!q) list.sort((a, b) => (pinned().includes(b.id) ? 1 : 0) - (pinned().includes(a.id) ? 1 : 0));
  list.forEach((c) => cl.appendChild(chatRow(runs.has(c.id) ? runs.get(c.id).chat : c, q ? c.snippet : null)));
  if (!list.length) cl.appendChild(el("div", "hint", q ? "Keine Treffer in deinen Chats" : "Noch keine gespeicherten Chats"));
}

// ---------- Dateibaum & Editor ----------
const expanded = new Set();
const treeOpen = () => document.body.classList.contains("tree-open");
function toggleTree() {
  if (!treeOpen() && !cfg.folder) return note("Wähle zuerst einen Projektordner.");
  document.body.classList.toggle("tree-open"); cfg.treeOpen = treeOpen(); window.mythos.setCfg(cfg);
  if (treeOpen()) renderTree();
}
async function renderTree() {
  const box = $("tree"); box.textContent = "";
  $("treeTitle").textContent = cfg.folder ? base(cfg.folder) : "Dateien";
  if (!cfg.folder) return box.appendChild(el("div", "hint", "Kein Projekt gewählt"));
  const folder = cfg.folder;
  const level = async (rel, depth, parent) => {
    const items = await window.mythos.files.list(folder, rel);
    if (folder !== cfg.folder) return;
    for (const it of items) {
      const row = el("div", "trow" + (it.dir ? " dir" : ""));
      row.style.paddingLeft = 8 + depth * 14 + "px";
      const open = it.dir && expanded.has(it.rel);
      row.append(el("span", "tic", it.dir ? (open ? "▾" : "▸") : "·"), el("span", "tname", (it.dir ? "📁 " : "") + it.name));
      row.title = it.rel;
      row.onclick = () => { if (it.dir) { open ? expanded.delete(it.rel) : expanded.add(it.rel); renderTree(); } else openEditor(it.rel); };
      parent.appendChild(row);
      if (open) await level(it.rel, depth + 1, parent);
    }
  };
  await level("", 0, box);
}
let edFile = null, edOrig = "";
// Offen = per openEditor auf "flex" gesetzt (vor dem ersten Öffnen ist der Inline-Stil leer).
const editorOpen = () => $("editor").style.display === "flex";
async function openEditor(rel) {
  const r = await window.mythos.files.read(cfg.folder, rel);
  edFile = rel; $("edpath").textContent = rel; $("editor").style.display = "flex";
  const ta = $("edtext");
  if (r.error) { ta.value = ""; ta.disabled = true; $("edstatus").textContent = r.error; edOrig = ""; }
  else { ta.value = r.text; ta.disabled = false; edOrig = r.text; $("edstatus").textContent = "Strg+S speichert"; ta.focus(); }
}
function closeEditor() {
  if (edFile && $("edtext").value !== edOrig && !confirm("Ungespeicherte Änderungen verwerfen?")) return;
  $("editor").style.display = "none"; edFile = null;
}
async function saveEditor() {
  if (!edFile || $("edtext").disabled) return;
  const r = await window.mythos.files.save(cfg.folder, edFile, $("edtext").value);
  if (r.error) { $("edstatus").textContent = "⚠ " + r.error; return; }
  edOrig = $("edtext").value; $("edstatus").textContent = "✓ Gespeichert (+" + r.diff.added + " −" + r.diff.removed + ")";
  refreshGit();
}

// ---------- Eingebautes Terminal ----------
let termCwd = "", termBusy = false, termHist = [], termHi = 0;
const termOpen = () => document.body.classList.contains("term-open");
function toggleTerm() {
  document.body.classList.toggle("term-open"); cfg.termOpen = termOpen(); window.mythos.setCfg(cfg);
  if (termOpen()) { if (!termCwd) termCwd = cfg.folder || ""; renderTermPrompt(); $("termin").focus(); }
}
function renderTermPrompt() { $("termcwd").textContent = (termCwd ? base(termCwd) : "~") + " ›"; $("termcwd").title = termCwd; $("termkill").style.display = termBusy ? "" : "none"; }
function termWrite(s) { const o = $("termout"); o.textContent = (o.textContent + s).slice(-60000); o.scrollTop = 1e9; }
async function termRun(cmdline) {
  const cmd = cmdline.trim(); if (!cmd || termBusy) return;
  termHist.push(cmd); termHi = termHist.length;
  termWrite((termCwd ? base(termCwd) : "~") + " › " + cmd + "\n");
  if (/^(cls|clear)$/i.test(cmd)) { $("termout").textContent = ""; return; }
  const cd = cmd.match(/^cd(?:\s+\/d)?\s*(.*)$/i);
  if (cd) {
    const d = await window.mythos.term.cd(termCwd, cd[1].replace(/^"|"$/g, "") || undefined);
    if (d) termCwd = d; else termWrite("Ordner nicht gefunden\n");
    return renderTermPrompt();
  }
  termBusy = true; renderTermPrompt();
  const r = await window.mythos.term.run(termCwd || cfg.folder || undefined, cmd);
  termBusy = false; renderTermPrompt();
  if (r.code) termWrite("[Exit " + r.code + "]\n");
}

// ---------- Dateien, Drag & Drop, Bilder einfügen ----------
// Bilder verkleinern (max. 1568 px), damit sie schnell und günstig ans Modell gehen.
function shrinkImage(mediaType, b64) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1568 / Math.max(img.width, img.height));
      if (scale === 1 && b64.length < 1.5e6) return res({ media_type: mediaType, data: b64 });
      const c = document.createElement("canvas"); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      res({ media_type: "image/jpeg", data: c.toDataURL("image/jpeg", 0.85).split(",")[1] });
    };
    img.onerror = () => res(null);
    img.src = "data:" + mediaType + ";base64," + b64;
  });
}
const readAs = (file, how) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r[how](file); });
async function addFiles(files) {
  for (const f of Array.from(files).slice(0, 10)) {
    try {
      if (/^video\//.test(f.type) || /\.(mp4|mov|webm|mkv|avi|m4v)$/i.test(f.name || "")) {
        // Video: Mythos sieht es sich auf dem Server selbst an (Bild für Bild, mit Ton).
        if (f.size > 40e6) { note("🎬 " + f.name + " ist zu groß (max. 40 MB)."); continue; }
        note("🎬 Mythos schaut sich " + f.name + " an …");
        const data = String(await readAs(f, "readAsDataURL")).split(",")[1];
        const r = await (await post("cli-auth", { action: "watch_video", api_key: cfg.key, name: f.name, mime: f.type || "video/mp4", data })).json().catch(() => ({}));
        if (!r.analysis) { note("🎬 " + f.name + ": " + (r.error || "konnte nicht angesehen werden")); continue; }
        attach.push({ name: f.name, video: true, content: "Video „" + f.name + "“ – du hast es dir komplett angesehen (Bild und Ton). Deine Beobachtungen:\n" + r.analysis });
        note("✓ Video angesehen: " + f.name + " – wird mit deiner Nachricht geschickt");
        continue;
      }
      if (/^image\/(png|jpe?g|gif|webp)$/.test(f.type)) {
        const url = await readAs(f, "readAsDataURL");
        const image = await shrinkImage(f.type, String(url).split(",")[1]);
        if (image) attach.push({ name: f.name || "Bild.png", image: image });
      } else if (f.size <= 2e6) {
        const text = await readAs(f, "readAsText");
        attach.push({ name: f.name, content: String(text).includes("\u0000") ? "(Binärdatei)" : String(text).slice(0, 60000) });
      } else note("📎 " + f.name + " ist zu groß (max. 2 MB).");
    } catch (e) { note("📎 " + (f.name || "Datei") + " konnte nicht gelesen werden (Ordner lassen sich nicht ablegen – nutze dafür 📁)."); }
  }
  renderFiles(); $("inp").focus();
}
// Lange Texte beim Einfügen als Anhang statt ins Eingabefeld (Platzhalter an der Einfügestelle).
setTimeout(() => {
  const inp = $("inp"); if (!inp) return;
  inp.addEventListener("paste", (e) => {
    const t = e.clipboardData && e.clipboardData.getData("text/plain");
    if (!t || (t.length < 1500 && t.split("\n").length < 30)) return;
    e.preventDefault();
    const n = attach.filter((a) => a.pasted).length + 1, name = "Eingefügt #" + n, tag = "[" + name + "]";
    attach.push({ name, content: t, pasted: true });
    const a0 = inp.selectionStart ?? inp.value.length, b0 = inp.selectionEnd ?? inp.value.length;
    inp.value = inp.value.slice(0, a0) + tag + inp.value.slice(b0);
    inp.selectionStart = inp.selectionEnd = a0 + tag.length;
    renderFiles(); grow();
  });
}, 0);
// Daumen hoch/runter unter Antworten (wie auf der Website): „runter“ fragt kurz nach, was falsch war.
const THUMB_UP = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>';
const THUMB_DOWN = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/></svg>';
function feedbackBar(it) {
  const bar = el("div", "fbar");
  const up = el("button", "fb"); up.innerHTML = THUMB_UP; up.title = "Gute Antwort";
  const down = el("button", "fb"); down.innerHTML = THUMB_DOWN; down.title = "Schlechte Antwort";
  const sendFb = (vote, comment) => { bar.classList.add("sent"); (vote === "up" ? up : down).classList.add("on");
    post("cli-auth", { action: "feedback", api_key: cfg.key, vote, comment: comment || "", question: "", answer: String(it.text || "").slice(0, 6000) }).catch(() => {}); };
  up.onclick = () => { if (!bar.classList.contains("sent")) sendFb("up"); };
  down.onclick = () => {
    if (bar.classList.contains("sent") || bar.querySelector("input")) return;
    const f = el("form", "fbform"); const inp = el("input"); inp.placeholder = "Was war falsch?"; inp.maxLength = 400; const ok = el("button", "chip", "Senden");
    f.onsubmit = (e) => { e.preventDefault(); f.remove(); sendFb("down", inp.value.trim()); note("Danke! Mythos lernt daraus."); };
    f.append(inp, ok); bar.appendChild(f); inp.focus();
  };
  bar.append(up, down);
  return bar;
}
function renderFiles() {
  const f = $("files"); f.textContent = "";
  attach.forEach((a, i) => { const c = el("button", "chip", (a.image ? "🖼 " : a.video ? "🎬 " : a.pasted ? "📄 " : "📎 ") + a.name + (a.pasted ? " · " + a.content.split("\n").length + " Zeilen" : "") + "  ✕"); c.title = "Entfernen"; c.onclick = () => { attach.splice(i, 1); renderFiles(); }; f.appendChild(c); });
}
let dragDepth = 0;
document.addEventListener("dragenter", (e) => { if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return; dragDepth++; document.body.classList.add("dragging"); });
document.addEventListener("dragleave", () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) document.body.classList.remove("dragging"); });
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => {
  e.preventDefault(); dragDepth = 0; document.body.classList.remove("dragging");
  if ($("app").style.display !== "none" && e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
});
$("inp").addEventListener("paste", (e) => {
  const files = Array.from((e.clipboardData && e.clipboardData.files) || []);
  if (!files.length) return;
  e.preventDefault(); addFiles(files);
});

// ---------- Anmeldung ----------
function setStatus(text, code) {
  const s = $("lstat"); s.textContent = text;
  if (code) { s.appendChild(document.createElement("br")); s.appendChild(el("span", "code mono glass", code)); }
}
async function login() {
  $("btnLogin").disabled = true; setStatus("Anmeldung wird geöffnet …");
  let s; try { s = await (await post("cli-auth", { action: "start", client: "app" })).json(); } catch (e) { s = null; }
  if (!s || !s.code) { setStatus("Anmeldung gerade nicht möglich – bitte nochmal versuchen."); $("btnLogin").disabled = false; return; }
  // Anmeldung direkt in der App, in derselben Sitzung wie Räume und Cloud-PC:
  // so ist man dort danach schon angemeldet und muss es nicht nochmal tun.
  const authUrl = s.url || (CFG.site + "/cli-auth?code=" + s.code);
  const lw = $("lweb"); lw.textContent = "";
  const wv = document.createElement("webview");
  wv.setAttribute("partition", "persist:mythos-cloudpc"); wv.setAttribute("src", authUrl);
  lw.appendChild(wv); lw.style.display = "block";
  $("lext").style.display = ""; $("lext").onclick = () => window.mythos.open(authUrl);
  setStatus("Melde dich hier an und klicke auf „Authentifizieren“. Dein Code:", s.code);
  const iv = setInterval(async () => {
    let p; try { p = await (await post("cli-auth", { action: "poll", code: s.code, poll_secret: s.poll_secret })).json(); } catch (e) { return; }
    if (p.status === "ok") { clearInterval(iv); $("lweb").textContent = ""; $("lweb").style.display = "none"; $("lext").style.display = "none"; cfg.key = p.api_key; cfg.name = p.name; window.MythosVoice.cloud.key = cfg.key; await window.mythos.setCfg(cfg); show(); }
    if (p.status === "expired") { clearInterval(iv); setStatus("Abgelaufen – bitte nochmal versuchen."); $("btnLogin").disabled = false; }
  }, 2000);
}
function show() {
  $("login").style.display = "none"; $("app").style.display = "flex";
  renderHeader(); refreshGit(); configureMcp().then(() => syncConnectors(true)); renderModels(); loadCustomCommands(); setTimeout(() => checkTrust(cfg.folder), 600);
  renderSched(); setTimeout(checkSchedule, 1500);
  if (cfg.discordToken && !dc) dcConnect();
  // Fernsteuerung per Konto: automatisch an, solange sie nicht mit /koppeln aus abgeschaltet wurde.
  if (!cfg.relayOff) relayAccount().then((ok) => { if (ok || (cfg.relayKey && !relay)) relayStart(); });
  setTimeout(() => accountSync(), 3000); setTimeout(resumeRuns, 2500);
  $("multi").checked = !!cfg.multi; $("wake").checked = !!cfg.wake; if (cfg.wake) setTimeout(wakeOn, 800);
  if (cfg.treeOpen && cfg.folder) { document.body.classList.add("tree-open"); renderTree(); }
  if (cfg.termOpen) { document.body.classList.add("term-open"); termCwd = cfg.folder || ""; renderTermPrompt(); }
  if (!chat) newChat(); else renderSide();
  usage(); $("inp").focus();
}
function grow() { const t = $("inp"); t.style.height = "auto"; if (t.value) t.style.height = Math.min(200, t.scrollHeight) + "px"; }

// ---------- Ereignisse ----------
window.mythos.onOutput((p) => {
  for (const run of runs.values()) if (run.id === p.id && run.out != null) {
    run.out = (run.out + stripAnsi(p.chunk)).slice(-20000);
    if (run.chat === chat) schedulePaint(run);
  }
});
window.mythos.term.onOutput((p) => { if (p.id === "term") termWrite(stripAnsi(p.chunk)); });
// Status live nachziehen – auch in der offenen Connector-Liste, sonst bleibt dort „Verbinde …“ stehen.
window.mythos.mcp.onLocal((text) => { dir.info = String(text || ""); renderDirectory(); });
if (window.mythos.pc) window.mythos.pc.onStop(() => { runs.forEach((r) => { if (r.chat.pcOk) { noteTo(r.chat, "PC-Steuerung gestoppt (Strg+Alt+Esc)."); stop(r.chat); } }); });
window.mythos.mcp.onChange((s) => { mcpStatus = s; renderMcp(); if ($("connections").classList.contains("open")) renderConnections(); renderDirectory(); });
window.mythos.browser.onEvent((ev) => { const r = runOf(chat); if (r) activityPush(r, ev.kind === "error" ? "⚠" : ev.kind === "action" ? "↗" : "◎", ev.text || "Browser-Aktivität"); else note("◎ Browser: " + (ev.text || ev.kind)); refreshBrowser(); });
// ---------- Updates: Hinweis oben + Knopf „Jetzt updaten“ (main.js lädt und installiert) ----------
let upd = { state: "idle" }, updHidden = "", updDaily = null;
// Beim ersten Öffnen am Tag immer zeigen, was die Update-Suche ergeben hat – auch „aktuell“.
const updDay = new Date().toISOString().slice(0, 10);
try { if (localStorage.getItem("mythos_upd_day") !== updDay) updDaily = "wait"; } catch { /* egal */ }
function renderUpdate() {
  const s = upd, has = ["available", "downloading", "ready"].includes(s.state) || (s.state === "error" && s.version);
  if (updDaily === "wait" && ["latest", "available", "error"].includes(s.state)) {
    updDaily = has ? null : s.state;
    try { localStorage.setItem("mythos_upd_day", updDay); } catch { /* egal */ }
    if (updDaily) setTimeout(() => { updDaily = null; renderUpdate(); }, 8000);
  }
  $("updChip").style.display = has ? "" : "none";
  const btn = $("updBtn");
  if (!has && updDaily && updDaily !== "wait") {
    $("updText").textContent = updDaily === "latest" ? "✓ Mythos Code ist aktuell (Version " + s.current + ")" : "⚠ Konnte nicht nach Updates suchen – später nochmal mit /update";
    btn.style.display = "none"; $("updBar").style.display = "flex"; return;
  }
  btn.style.display = "";
  $("updBar").style.display = has && updHidden !== s.version ? "flex" : "none";
  if (!has) return;
  if (s.state === "downloading") { $("updText").textContent = "⬇ Mythos Code " + s.version + " wird geladen … " + (s.percent || 0) + " %"; btn.textContent = "Lädt …"; btn.disabled = true; }
  else if (s.state === "ready") { $("updText").textContent = "✓ Mythos Code " + s.version + " ist bereit"; btn.textContent = "Neu starten"; btn.disabled = false; }
  else if (s.state === "error") { $("updText").textContent = "⚠ Update fehlgeschlagen: " + (s.error || "unbekannter Fehler"); btn.textContent = "Nochmal"; btn.disabled = false; }
  else { $("updText").textContent = "✦ Neue Version: Mythos Code " + s.version + " (du hast " + s.current + ")"; btn.textContent = "Jetzt updaten"; btn.disabled = false; }
}
async function installUpdate() {
  if (runs.size && !confirm("Mythos arbeitet gerade. Trotzdem jetzt updaten und neu starten?")) return;
  updHidden = ""; upd = Object.assign({}, upd, { state: "downloading", percent: 0 }); renderUpdate();
  await window.mythos.update.install();
}
// ---------- „Was ist neu“ nach einem Update ----------
// Neue Version: hier oben einen Eintrag ergänzen (neueste zuerst), Schlüssel "2.16" gilt für alle 2.16.x.
// Wird einmal nach jedem Update gezeigt.
const WHATS_NEW = {
  "2.24": ["Mythos arbeitet jetzt überall gleich: dieselben Regeln auf Website, iPhone, hier und im Terminal", "/anpassen: eigene Anweisungen, die in deinem ganzen Konto gelten", "Animationen als Video speichern funktioniert jetzt auch in der App", "Befehle heißen überall gleich – /hilfe zeigt alle"],
  "2.18": ["Auswahl-Fragen haben jetzt einen „Weiter mit …“-Knopf", "Warteschlange: Nachrichten warten sichtbar über dem Eingabefeld (bearbeiten/löschen) und werden zuverlässig gelesen", "Kein Dauer-Gefrickel mehr: Mythos erkennt Schleifen, hört auf und sagt ehrlich, was hakt", "Prüfungen laufen nur im Projektordner – nie mehr über C:\\ oder Steam", "Neues Werkzeug publish: Projekte wirklich unter /build/<name> veröffentlichen", "Neue Modellnamen: Pebble, Spark, Bolt, Amber und Atlas – mit Aufwand-Auswahl je Modell (/aufwand)", "Modell-Animationseffekte: CGI-Feuer, Blitze, Funken, Orbit und Wellen – synchron mit Website und CLI"],
  "2.17": ["Deutlich besser beim Programmieren: Mythos liest Dateien mit Zeilennummern und in Ausschnitten, ändert mehrere Stellen auf einmal und trifft die Stelle auch bei anderer Einrückung", "Syntaxfehler werden direkt nach dem Schreiben erkannt (JavaScript, JSON, Python, HTML, CSS) und sofort behoben", "Kennt dein Projekt von Anfang an (Stack, Skripte, Ordner) und merkt, wenn er sich im Kreis dreht", "Neues Werkzeug zum Finden von Dateien, Suche mit Zeilen drumherum, lange Ausgaben behalten Anfang und Ende", "Schutz davor, große Dateien versehentlich mit gekürztem Inhalt zu überschreiben"],
  "2.16": [
    "Eingabefeld bleibt immer anklickbar – auch nach Rückfragen wie „Mythos möchte ausführen …“",
    "Freies Scrollen: Während Mythos schreibt, kannst du hochscrollen, ohne nach unten gezogen zu werden. ↓ springt ans Ende",
    "Rückfragen zum Anklicken und Abschicken direkt im Chat",
    "Blockbench-Modelle (.bbmodel) kommen vollständig an – kein abgeschnittener Dateiname, keine leeren Modelle mehr",
    "Updates kommen jetzt aus dem neuen Release-Ort und werden automatisch gefunden",
  ],
};
function showWhatsNew(current) {
  let last = null; try { last = localStorage.getItem("mythos_seen_version"); localStorage.setItem("mythos_seen_version", current); } catch { /* egal */ }
  const notes = WHATS_NEW[current] || WHATS_NEW[String(current).split(".").slice(0, 2).join(".")];
  if (!notes || last === current) return;
  const bg = document.createElement("div");
  bg.style.cssText = "position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px";
  const box = document.createElement("div");
  box.style.cssText = "max-width:520px;width:100%;background:var(--panel,#141414);border:1px solid var(--line2,rgba(255,255,255,.12));border-radius:18px;padding:22px 24px;box-shadow:0 30px 80px rgba(0,0,0,.5)";
  const h = document.createElement("div"); h.style.cssText = "font-size:18px;font-weight:650;margin-bottom:4px"; h.textContent = "Neu in Mythos Code " + current;
  const sub = document.createElement("div"); sub.style.cssText = "opacity:.6;font-size:13px;margin-bottom:14px"; sub.textContent = last ? "Update von " + last + " installiert" : "Willkommen!";
  const ul = document.createElement("ul"); ul.style.cssText = "margin:0 0 18px;padding-left:18px;display:grid;gap:7px;font-size:14px;line-height:1.45";
  notes.forEach((n) => { const li = document.createElement("li"); li.textContent = n; ul.appendChild(li); });
  const ok = document.createElement("button"); ok.type = "button"; ok.textContent = "Los geht's";
  ok.style.cssText = "border:0;border-radius:10px;padding:9px 18px;font:inherit;font-weight:600;cursor:pointer;background:#fff;color:#0a0a0a";
  const close = () => { bg.remove(); $("inp").focus(); };
  ok.onclick = close; bg.onclick = (e) => { if (e.target === bg) close(); };
  box.append(h, sub, ul, ok); bg.appendChild(box); document.body.appendChild(bg);
}
window.mythos.update.state().then((s) => { if (s && s.current) showWhatsNew(s.current); }).catch(() => {});
window.mythos.update.onStatus((s) => { upd = s; renderUpdate(); });
window.mythos.update.state().then((s) => { upd = s; renderUpdate(); });
$("updBtn").onclick = installUpdate;
$("updChip").onclick = installUpdate;
$("updX").onclick = () => { updHidden = upd.version || ""; if (updDaily !== "wait") updDaily = null; renderUpdate(); };
async function checkUpdate() {
  note("🔄 Suche nach Updates …");
  const s = await window.mythos.update.check(); upd = s; renderUpdate();
  if (s.state === "unavailable") return note("Updates gibt es nur in der installierten App (Setup-EXE von der Website).");
  if (s.state === "available") return note("✦ Mythos Code **" + s.version + "** ist da. Klick oben auf **Jetzt updaten**.");
  if (s.state === "error") return note("⚠ Update-Suche fehlgeschlagen: " + (s.error || "unbekannt"));
  note("✓ Du hast die neueste Version (" + s.current + ").");
}

$("btnLogin").onclick = login;
$("btnSend").onclick = () => (isBusy(chat) ? stop(chat) : send());
$("inp").oninput = () => { grow(); renderSlash(); };
$("inp").onkeydown = (e) => {
  if (e.key === "Tab" && $("slash").style.display !== "none") { e.preventDefault(); $("slash").firstChild.click(); return; }
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
};
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && editorOpen()) { e.preventDefault(); saveEditor(); return; }
  if (e.key !== "Escape") return;
  if (editorOpen()) return closeEditor();
  if ($("slash").style.display !== "none") { $("slash").style.display = "none"; return; }
  if (typeof vm !== "undefined" && vm.on) return voiceStop();
  if (isBusy(chat)) stop(chat); else cancelEdit();
});
let searchTimer = 0;
$("csearch").oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { searchQ = $("csearch").value; renderSide(); }, 200); };
$("git").onclick = () => command("/git");
$("schedchip").onclick = () => command("/geplant");
$("mcp").onclick = () => command("/mcp");
$("modelBtn").onclick = (e) => { e.stopPropagation(); toggleModelMenu(); };
document.addEventListener("click", (e) => { if (!e.target.closest || !e.target.closest(".mpick")) $("modelMenu").style.display = "none"; });
$("navProj").onclick = (e) => { if (e.target.id !== "btnAddProj") pickProject(); };
// ---------- Seiten in der App: Cloud-PC, Räume und Vorschau als Tabs statt eigener Fenster ----------
const itabs = new Map(); let iActive = null;
const NAV_OF = { raeume: "navRaum" };
function inappShow(key) {
  iActive = key; document.body.classList.add("inapp-open");
  itabs.forEach((t, k) => { t.wv.classList.toggle("on", k === key); t.tab.classList.toggle("on", k === key); });
  Object.entries(NAV_OF).forEach(([k, id]) => $(id) && $(id).classList.toggle("on", k === key));
}
function inappHide() {
  document.body.classList.remove("inapp-open");
  document.querySelectorAll("#side .nav.on, .hnav .nav.on").forEach((b) => b.classList.remove("on"));
}
function inappClose(key) {
  const t = itabs.get(key); if (!t) return;
  t.wv.remove(); t.tab.remove(); itabs.delete(key);
  if (key === "preview") window.mythos.previewClose();
  if (iActive === key) { const next = [...itabs.keys()].pop(); if (next) inappShow(next); else inappHide(); }
}
/** Öffnet eine Seite als Tab in der App. reload: Seite neu laden (z. B. mit neuer Aufgabe). */
function inappOpen(key, title, url, reload, partition) {
  let t = itabs.get(key);
  if (!t) {
    const wv = document.createElement("webview");
    wv.setAttribute("partition", partition || "persist:mythos-cloudpc");
    wv.setAttribute("allowpopups", "");
    wv.setAttribute("src", url);
    const tab = el("div", "itab"), lab = el("span", "il", title), x = el("span", "ix", "✕");
    x.title = "Schließen"; x.onclick = (e) => { e.stopPropagation(); inappClose(key); };
    tab.append(lab, x); tab.onclick = () => inappShow(key);
    wv.addEventListener("did-start-loading", () => tab.classList.add("loading"));
    wv.addEventListener("did-stop-loading", () => tab.classList.remove("loading"));
    $("itabs").appendChild(tab); $("iwrap").appendChild(wv);
    t = { wv, tab, url }; itabs.set(key, t);
  } else if (reload || t.url !== url) { t.url = url; t.wv.loadURL(url).catch(() => {}); }
  inappShow(key);
}
const curWv = () => itabs.get(iActive) && itabs.get(iActive).wv;
const wvTry = (fn) => { const v = curWv(); if (v) try { fn(v); } catch (e) { /* Seite lädt noch */ } };
$("iChat").onclick = inappHide;
$("iBack").onclick = () => wvTry((v) => v.canGoBack() && v.goBack());
$("iFwd").onclick = () => wvTry((v) => v.canGoForward() && v.goForward());
$("iReload").onclick = () => wvTry((v) => v.reload());
$("iExt").onclick = () => wvTry((v) => { const u = v.getURL(); if (/^https?:/i.test(u)) window.mythos.open(u); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("inapp-open") && !document.querySelector(".connect-modal.open")) inappHide(); });
window.mythos.onPreviewReload(() => { const t = itabs.get("preview"); if (t) try { t.wv.reloadIgnoringCache(); } catch (e) { /* lädt noch */ } });
const siteUrl = (p) => CFG.site.replace(/\/$/, "") + p;
function openCloudPc(task) {
  inappOpen("cloudpc", "🖥 Cloud-PC", siteUrl("/cloud-pc" + (task ? "?task=" + encodeURIComponent(task) : "")), !!task);
}

// Jahresrückblick („Dein Mythos 2026“) – dieselbe Seite wie auf der Website, angemeldet im App-Fenster.
function openWrapped() { inappOpen("wrapped", "Dein Mythos " + new Date().getFullYear(), siteUrl("/wrapped"), true); }
{ const nw = $("navWrapped"); if (nw) { nw.onclick = () => openWrapped(); if (!kit.wrappedSeason()) nw.style.display = "none"; } }
function openInvite() { inappOpen("einladen", "Freunde einladen", siteUrl("/settings/einladen"), true); }
{ const ni = $("navInvite"); if (ni) ni.onclick = () => openInvite(); }
function openRaeume(invite) {
  // Einladungslink oder "<raum-id>.<code>" direkt übernehmen, sonst die Raumliste öffnen.
  const m = String(invite || "").match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.:_-][a-z0-9]+/i);
  inappOpen("raeume", "👥 Räume", siteUrl("/raeume" + (m ? "?join=" + encodeURIComponent(m[0]) : "")), !!m);
}
$("navRaum").onclick = () => openRaeume("");
$("navArt").onclick = openArtifacts; $("navRout").onclick = () => command("/geplant"); $("navCust").onclick = openConnections;
$("artClose").onclick = () => $("artifacts").classList.remove("open");
$("artifacts").onclick = (e) => { if (e.target === $("artifacts")) $("artifacts").classList.remove("open"); };
$("plugins").onclick = openConnections; $("connClose").onclick = () => $("connections").classList.remove("open"); $("connections").onclick = (e) => { if (e.target === $("connections")) $("connections").classList.remove("open"); };
$("tokens").onclick = () => command("/tokens");
$("model").onchange = () => setModel($("model").value);
$("btnTheme").onclick = () => setTheme(cfg.theme === "light" ? "dark" : "light");
$("btnPreview").onclick = () => command("/vorschau");
$("btnTree").onclick = toggleTree; $("treeClose").onclick = toggleTree; $("treeRefresh").onclick = () => renderTree();
$("btnTerm").onclick = toggleTerm; $("termClose").onclick = toggleTerm;
$("termkill").onclick = () => window.mythos.term.kill();
$("termin").onkeydown = (e) => {
  const t = $("termin");
  if (e.key === "Enter") { const v = t.value; t.value = ""; termRun(v); }
  else if (e.key === "ArrowUp") { e.preventDefault(); if (termHi > 0) t.value = termHist[--termHi] || ""; }
  else if (e.key === "ArrowDown") { e.preventDefault(); if (termHi < termHist.length) t.value = termHist[++termHi] || ""; }
  else if (e.key === "c" && e.ctrlKey && termBusy) { e.preventDefault(); window.mythos.term.kill(); }
};
$("edsave").onclick = saveEditor; $("edclose").onclick = closeEditor;
$("edreveal").onclick = () => edFile && window.mythos.files.reveal(cfg.folder, edFile);
$("edattach").onclick = () => { if (!edFile) return; attach.push({ name: edFile, content: $("edtext").value.slice(0, 60000) }); renderFiles(); $("edstatus").textContent = "📎 An die nächste Nachricht angehängt"; };
$("edtext").onkeydown = (e) => {
  if (e.key !== "Tab") return;
  e.preventDefault(); const t = e.target, s = t.selectionStart;
  t.value = t.value.slice(0, s) + "  " + t.value.slice(t.selectionEnd); t.selectionStart = t.selectionEnd = s + 2;
};
$("btnResume").onclick = continueChat; $("btnGoalEnd").onclick = endGoal;
$("btnGoalStop").onclick = () => stop(chat); $("btnGoalGo").onclick = continueChat;
$("auto").onchange = () => setAuto($("auto").checked);
$("modePill").style.cursor = "pointer"; $("modePill").onclick = () => setAuto(!$("auto").checked);
$("autotest").onchange = () => { if (!cfg.folder) { $("autotest").checked = false; return note("Wähle zuerst einen Projektordner."); } setAutoTest($("autotest").checked); };
$("btnFolder").onclick = pickProject; $("btnAddProj").onclick = pickProject;
$("btnNew").onclick = () => newChat();
$("btnEditCancel").onclick = cancelEdit;
$("btnUp").onclick = openPlusMenu;
$("btnOut").onclick = async () => {
  runs.forEach((r) => stop(r.chat));
  if (window.mythos.mcp.sync) await window.mythos.mcp.sync(null, null).catch(() => {});
  cfg = { projects: cfg.projects, folder: cfg.folder, auto: cfg.auto, notify: cfg.notify, model: cfg.model, fx: cfg.fx, theme: cfg.theme, autoTest: cfg.autoTest, testCmd: cfg.testCmd };
  await window.mythos.setCfg(cfg); location.reload();
};
Promise.all([window.mythos.prompts(), window.mythos.getCfg()]).then(([p, c]) => {
  prompts = p; cfg = c || {};
  // 2.13: neue Standard-Stimme (Server) einmal für alle, die noch die alte Piper-Vorgabe hatten.
  if (!cfg.voiceV2) { cfg.voiceV2 = true; if (cfg.voice && cfg.voice !== "system") delete cfg.voice; window.mythos.setCfg(cfg); }
  window.MythosVoice.cloud.url = CFG.fn + "/tts"; window.MythosVoice.cloud.key = cfg.key || "";
  $("auto").checked = !!cfg.auto; paintModePill(); $("vvoice").value = cfg.voice || window.MythosVoice.VOICES[0].id; addProject(cfg.folder); applyTheme(); $("vbarge").classList.toggle("on", cfg.bargeIn !== false);
  if (cfg.key) show();
});

// ---------- Sprachmodus: zuhören → Whisper → Mythos → Antwort vorlesen → wieder zuhören ----------
const V = window.MythosVoice;
const vm = { on: false, phase: "idle", rec: null, barge: null, waitChat: null, orbStop: null, cam: null, scr: null };
function setVStatus(text, sub) { $("vstatus").textContent = text; if (sub != null) $("vsub").textContent = sub; }
const voiceLevel = () => (vm.phase === "listening" && vm.rec ? vm.rec.level() : vm.phase === "speaking" ? V.speaker.level() : 0);
function voiceStart(firstText) {
  if (vm.on) return;
  wakeOff();
  vm.on = true; document.body.classList.add("voice-on"); $("voicebar").style.display = "flex";
  V.speaker.setVoice(cfg.voice || V.VOICES[0].id); V.speaker.prepare(); V.setServer(CFG.fn, cfg.key); if (!cfg.key) V.loadStt();
  vm.lang = "de"; vm.asked = false; if (V.cloud) V.cloud.site = CFG.site.replace(/\/$/, ""); V.speaker.warm(vm.lang);
  if (!vm.orbStop) vm.orbStop = V.createOrb($("vorb"), () => ({ status: vm.phase, level: voiceLevel() }));
  // „Hey Mythos, mach …“ – der Rest des Satzes ist schon die erste Aufgabe.
  if (firstText && firstText.length > 2) voiceHandleText(firstText); else voiceListen();
}
function voiceStop() {
  vm.on = false; vm.waitChat = null; vm.turns = []; vm.news = []; vm.talk = (vm.talk || 0) + 1; if (vm.run) { vm.run.stopped = true; vm.run.ctl && vm.run.ctl.abort(); vm.run = null; }
  stopBarge();
  if (vm.rec) { vm.rec.cancel(); vm.rec = null; }
  V.speaker.stop(); vm.phase = "idle";
  stopSee("cam"); stopSee("scr");
  document.body.classList.remove("voice-on"); $("voicebar").style.display = "none";
  if (vm.orbStop) { vm.orbStop(); vm.orbStop = null; }
  if (cfg.wake) setTimeout(wakeOn, 600);
}
async function voiceListen() {
  if (!vm.on || vm.rec) return;
  vm.phase = "listening"; setVStatus("Ich höre zu … sprich einfach los", "Kurze Pause = fertig · Klick auf das Logo = sofort senden");
  try {
    vm.rec = await V.record({
      onSpeech: () => setVStatus("Ich höre zu …"),
      onDone: (pcm) => { vm.rec = null; voiceHeard(pcm); },
    });
  } catch (e) { note("🎙 Mikrofon nicht verfügbar: " + e.message); voiceStop(); }
}
async function voiceHeard(pcm) {
  if (!vm.on) return;
  if (!pcm) return voiceListen();
  vm.phase = "thinking"; setVStatus("Verstehe …", "");
  let text = "";
  try { text = await V.transcribe(pcm, false, vm.lang); } catch (e) { note("🎙 Spracherkennung fehlgeschlagen: " + e.message); return voiceStop(); }
  if (!vm.on) return;
  // Dazwischengeredet: Mythos eigene Worte, die das Mikro mitgehört hat, zählen nicht.
  if (vm.cut) { const mine = kit.voiceHeard(text, vm.cut); vm.cut = ""; if (!mine) return voiceListen(); text = mine; }
  voiceHandleText(text);
}
// Dazwischenreden wie am Telefon: Während Mythos spricht, hört ein zweites, unempfindlicheres Mikro mit.
// Spricht man deutlich los, verstummt Mythos sofort und die laufende Aufnahme wird zur nächsten Frage.
async function startBarge() {
  if (cfg.bargeIn === false || vm.barge) return;
  const h = { r: null };
  vm.barge = h;
  try {
    h.r = await V.record({
      learnMs: 600, minRms: 0.045, noiseMult: 2.6, minLoudMs: 350, silenceMs: 700,
      onSpeech: () => {
        if (!vm.on || vm.phase !== "speaking" || vm.barge !== h) return;
        vm.cut = V.speaker.spoken; voiceHush(); vm.phase = "listening"; vm.barge = null; vm.rec = h.r;
        setVStatus("Ich höre zu …", "Kurze Pause = fertig");
      },
      onDone: (pcm) => {
        if (vm.barge === h) vm.barge = null;
        if (vm.rec !== h.r) return; // nur genutzt, wenn wirklich dazwischengeredet wurde
        vm.rec = null; voiceHeard(pcm);
      },
    });
    if (vm.barge !== h || !vm.on || vm.phase !== "speaking") { if (vm.rec !== h.r) h.r.cancel(); if (vm.barge === h) vm.barge = null; }
  } catch (e) { if (vm.barge === h) vm.barge = null; }
}
function stopBarge() {
  const h = vm.barge; vm.barge = null;
  if (h && h.r && vm.rec !== h.r) h.r.cancel();
}
function voiceHandleText(raw) {
  const text = String(raw).replace(/^\[.*?\]$|^\(.*?\)$/g, "").trim(); // Whisper-Geräusch-Markierungen
  if (text.length < 2) return voiceListen();
  if (/^(stopp?|beenden|tschüss|sprachmodus aus)[.!]?$/i.test(text)) { voiceStop(); return note("🎙 Sprachmodus beendet."); }
  // Kamera / Bildschirm: nur wenn eingeschaltet, ein Standbild pro Frage.
  const att = [];
  const cam = vm.cam && V.grabFrame($("vcam"), 1280); if (cam) att.push({ name: "Kamera.jpg", image: cam });
  const scr = vm.scr && V.grabFrame($("vscr"), 1568); if (scr) att.push({ name: "Bildschirm.jpg", image: scr });
  // Gespräch: sofort antworten. Echte Arbeit macht die Coding-KI im Hintergrund, während ihr weiterredet.
  if (!att.length) {
    const before = vm.lang; vm.lang = kit.voiceLang(text, before); if (vm.lang !== before) V.speaker.warm(vm.lang);
    // Hallo, Datum, Uhrzeit …: sofort, ohne die KI zu fragen.
    const quick = kit.voiceQuick(text, vm.lang); if (quick) return voiceSay(quick.say, quick);
    const r = runs.get(chat.id), ask = kit.voiceAsk(text, !!r);
    if (ask === "stop") { stop(chat); return voiceSay(vm.lang === "en" ? "Okay, I stopped the coder." : "Okay, der Coder hat aufgehört."); }
    if (ask === "status") {
      const last = r && (r.activity || [])[(r.activity || []).length - 1];
      return voiceSay(kit.voiceStatus(r ? { active: true, seconds: (Date.now() - r.t0) / 1000, step: vm.lang === "en" || !last ? "" : last.text || "" } : { active: false }, vm.lang), r ? kit.voiceClip("coder", vm.lang) : null);
    }
    const work = before === vm.lang && kit.voiceTask(text, { coding: true, lang: vm.lang }); return work ? voiceWork(text, work) : voiceTalk(text);
  }
  vm.phase = "thinking";
  setVStatus("„" + text + "“", "Mythos arbeitet …" + (att.length ? " (mit " + att.map((a) => a.name.replace(".jpg", "")).join(" + ") + ")" : ""));
  vm.waitChat = chat;
  if (isBusy(chat)) { (chat.queue = chat.queue || []).push({ q: text, att: att }); renderQueue(); }
  else submit(chat, text, att, { fresh: true });
}
/** Auftrag an die Coding-KI geben, kurz bestätigen, weiter zuhören. */
function voiceWork(said, work) {
  const task = work.task;
  (vm.turns = vm.turns || []).push({ role: "user", content: said }, { role: "assistant", content: work.say });
  vm.waitChat = chat;
  if (isBusy(chat)) { (chat.queue = chat.queue || []).push({ q: task, att: [] }); renderQueue(); }
  else submit(chat, task, [], { fresh: true });
  voiceSay(work.say, work);
}
/** Einen fertigen Satz sagen, danach wieder zuhören (oder die nächste Neuigkeit). */
function voiceSay(text, line) {
  if (vm.rec) { vm.rec.cancel(); vm.rec = null; }
  const s = voiceOut(text);
  // line = fertige Aufnahme: entweder genau dieser Satz oder „Moment …“ davor.
  if (line) s.line({ key: line.key || line.clip || "", lang: line.lang, say: line.say }, line.say === text);
  if (!line || line.say !== text) s.push(text);
  s.end();
}
/** Mythos verstummt, der Coder arbeitet weiter. */
function voiceHush() {
  vm.talk = (vm.talk || 0) + 1; V.speaker.stop();
  if (vm.run) { vm.run.stopped = true; vm.run.ctl && vm.run.ctl.abort(); vm.run = null; }
}
function voiceOut(first) {
  vm.phase = "thinking"; if (first) setVStatus(first, "");
  return V.speaker.stream({
    lang: vm.lang,
    onStart: () => { if (!vm.on || vm.phase === "speaking") return; vm.phase = "speaking"; startBarge(); },
    onEnd: () => { if (!vm.on || vm.phase === "listening") return; vm.phase = "idle"; stopBarge(); const n = (vm.news || []).shift(); if (n) voiceSay(n); else voiceListen(); },
  });
}
/** Antwort im Gespräch: kleines, schnelles Modell, jeder Satz wird sofort gesprochen. */
async function voiceTalk(text) {
  const turns = vm.turns = vm.turns || [], c = chat, my = vm.talk = (vm.talk || 0) + 1;
  turns.push({ role: "user", content: text });
  setVStatus("„" + text + "“", "");
  const start = !vm.asked; vm.asked = true;
  const out = voiceOut(""), first = kit.voiceFiller(text, vm.lang, start); V.speaker.patient = start;
  if (first) out.line(first);
  const slow = setTimeout(() => { if (vm.talk === my && vm.on && !full && !first) out.line(kit.voiceClip("wait", vm.lang)); }, 2200);
  const run = vm.run = { chat: c, model: "v1:instant", voice: true, stopped: false }; let sent = 0, full = "";
  const show = (raw) => { full = kit.voiceSplit(raw).text; if (vm.talk !== my || full.length <= sent) return; out.push(full.slice(sent)); sent = full.length; setVStatus(full.length > 160 ? "…" + full.slice(-160) : full, ""); };
  const last = (c.history || []).filter((m) => m.role === "assistant" && typeof m.content === "string").slice(-1)[0];
  const sys = kit.voiceRules(vm.lang, "Du bist Mythos in der App Mythos Code am PC des Nutzers." + (cfg.folder ? " Offenes Projekt: " + base(cfg.folder) + "." : "") +
    (isBusy(c) ? " Gerade läuft im Hintergrund ein Auftrag der Coding-KI." : "") + (last ? "\nStand im Projekt-Chat (gekürzt): " + last.content.replace(TOOL_BLOCK_RE, "").slice(0, 700) : ""));
  try {
    const r = await once(run, turns.slice(-10), sys, show).catch((e) => { if (e.partial) return { text: e.partial }; if (run.stopped || vm.talk !== my) throw e; return once(run, turns.slice(-10), sys, show); });
    clearTimeout(slow); show(r.text); const task = kit.voiceSplit(r.text).task;
    turns.push({ role: "assistant", content: full }); if (vm.talk !== my) return;
    out.end();
    if (task) { vm.waitChat = c; if (isBusy(c)) { (c.queue = c.queue || []).push({ q: task, att: [] }); renderQueue(); } else submit(c, task, [], { fresh: true }); }
  } catch (e) {
    clearTimeout(slow);
    if (vm.talk !== my || !vm.on) return;
    turns.pop(); out.push(e.limit || /Limit/.test(e.message) ? "Dein Limit ist gerade erreicht." : "Ich bin gerade nicht erreichbar, sag es bitte gleich noch einmal."); out.end();
  }
}
// ---------- Kamera & Bildschirm (nur auf Knopfdruck, mit Vorschau) ----------
function stopSee(key) {
  if (!vm[key]) return;
  vm[key].getTracks().forEach((t) => t.stop()); vm[key] = null;
  const vid = $(key === "cam" ? "vcam" : "vscr"); vid.srcObject = null; vid.style.display = "none";
  $(key === "cam" ? "vcamBtn" : "vscrBtn").classList.remove("on");
  $("vsee").style.display = vm.cam || vm.scr ? "flex" : "none";
}
async function toggleSee(key) {
  if (vm[key]) return stopSee(key);
  try {
    vm[key] = key === "cam"
      ? await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      : await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    const vid = $(key === "cam" ? "vcam" : "vscr");
    vid.srcObject = vm[key]; vid.style.display = "block"; await vid.play();
    $(key === "cam" ? "vcamBtn" : "vscrBtn").classList.add("on");
    $("vsee").style.display = "flex";
    vm[key].getVideoTracks()[0].onended = () => stopSee(key);
  } catch (e) { vm[key] = null; note((key === "cam" ? "📷 Kamera" : "🖥 Bildschirm") + " nicht verfügbar: " + e.message); }
}
// ---------- „Hey Mythos“ ----------
let wake = null;
function wakeOn() {
  if (wake || vm.on || !cfg.wake || $("app").style.display === "none") return;
  $("wakechip").style.display = "";
  wake = V.wakeListener({
    onWake: (rest) => {
      wake = null;
      const chip = $("wakechip"); chip.classList.add("heard"); setTimeout(() => chip.classList.remove("heard"), 1500);
      voiceStart(rest);
    },
    onError: (e) => { wake = null; note("👂 „Hey Mythos“ braucht das Mikrofon: " + e.message); setWake(false); },
  });
}
function wakeOff() { if (wake) { wake.stop(); wake = null; } }
function setWake(on) {
  cfg.wake = !!on; window.mythos.setCfg(cfg); $("wake").checked = !!on;
  if (on) wakeOn(); else { wakeOff(); $("wakechip").style.display = "none"; }
}
function voiceReply(c, text) {
  if (!vm.on || vm.waitChat !== c) return;
  vm.waitChat = null;
  // Ihr redet gerade weiter: das Ergebnis kommt als Neuigkeit, sobald eine Pause ist.
  if (vm.turns && vm.turns.length) {
    const news = kit.voiceDone(text, true); vm.turns.push({ role: "assistant", content: news });
    if (vm.phase === "listening" && vm.rec && vm.rec.level() < 0.15) voiceSay(news); else (vm.news = vm.news || []).push(news);
    return;
  }
  vm.phase = "speaking";
  setVStatus("Mythos spricht …", cfg.bargeIn === false ? "Klick auf das Logo = unterbrechen" : "Einfach dazwischenreden oder aufs Logo klicken = unterbrechen");
  V.speaker.speak(text, { onEnd: () => { if (vm.on && vm.phase === "speaking") { vm.phase = "idle"; stopBarge(); voiceListen(); } } });
  startBarge();
}
function voiceInterrupt() {
  if (!vm.on) return;
  if (vm.phase === "listening" && vm.rec) vm.rec.stop();
  else if (vm.phase === "speaking" || vm.run) { voiceHush(); stopBarge(); vm.phase = "idle"; voiceListen(); }
  else if (vm.phase === "thinking" && isBusy(chat)) stop(chat);
}
V.onSttState((s) => { if (vm.on && s.status === "loading") $("vsub").textContent = "Spracherkennung wird geladen … " + s.pct + "% (nur beim ersten Mal)"; });
V.onTtsState((s) => { if (vm.on && s.status === "loading" && vm.phase !== "listening") $("vsub").textContent = "Stimme wird geladen … " + s.pct + "%"; });
V.VOICES.forEach((v) => { const o = el("option", "", v.label); o.value = v.id; $("vvoice").appendChild(o); });
$("vvoice").onchange = () => { cfg.voice = $("vvoice").value; settingTouched("voice"); accountSyncSoon(); window.mythos.setCfg(cfg); V.speaker.setVoice(cfg.voice); };
$("btnVoice").onclick = () => (vm.on ? voiceStop() : voiceStart());
$("vcamBtn").onclick = () => toggleSee("cam"); $("vscrBtn").onclick = () => toggleSee("scr");
const paintBarge = () => $("vbarge").classList.toggle("on", cfg.bargeIn !== false);
$("vbarge").onclick = () => { cfg.bargeIn = cfg.bargeIn === false; window.mythos.setCfg(cfg); paintBarge(); if (cfg.bargeIn === false) stopBarge(); else if (vm.on && vm.phase === "speaking") startBarge(); };
$("wake").onchange = () => setWake($("wake").checked); $("wakechip").onclick = () => setWake(false);
$("vclose").onclick = voiceStop; $("vstop").onclick = voiceInterrupt; $("vorb").onclick = voiceInterrupt;

// Agenten und Teams: team.js – Konto-Abgleich: account.js (beim Paketieren hier eingesetzt)
// @@TEAM@@

// @@ACCOUNT@@

// ---------- Aufgabenliste (todo-Werkzeug) ----------
const todoEls = new WeakMap();
function renderTodo(d, it) {
  d.textContent = "";
  const done = it.items.filter((x) => x.done).length;
  const head = el("div", "th"); head.append(el("span", "tic"), el("span", "tname", "Aufgaben" + (it.agent ? " · " + it.agent : "")), el("span", "tcount", done + "/" + it.items.length));
  d.classList.toggle("alldone", done === it.items.length && it.items.length > 0);
  d.appendChild(head);
  const bar = el("div", "tbar"); const fill = el("div", "tfill"); fill.style.width = Math.round((done / Math.max(1, it.items.length)) * 100) + "%"; bar.appendChild(fill); d.appendChild(bar);
  const list = el("div", "tlist");
  it.items.forEach((x) => { const row = el("div", "ti" + (x.done ? " done" : "")); row.append(el("span", "tb", x.done ? "✓" : ""), el("span", "tt", x.text)); list.appendChild(row); });
  d.appendChild(list);
}
function normTodos(t) {
  const items = Array.isArray(t && t.items) ? t.items : [];
  return items.slice(0, 40).map((x) => (typeof x === "string" ? { text: x, done: false } : { text: String((x && x.text) || "").slice(0, 200), done: !!(x && x.done) })).filter((x) => x.text);
}
/** Aktualisiert die Liste im Chat (eine Karte pro Aufgabe/Agent, wird live aktualisiert). */
function updateTodos(holder, c, t, agent) {
  const prev = holder.todoItem && c.view.includes(holder.todoItem) ? holder.todoItem.items : null;
  let items = normTodos(t);
  if (prev && Array.isArray(t && t.done)) { items = prev.map((x, i) => ({ ...x, done: x.done || t.done.includes(i) || t.done.includes(i + 1) || t.done.includes(x.text) })); }
  else if (prev && items.length && items.length < prev.length) { const m = new Map(items.map((x) => [x.text.toLowerCase(), x])); items = prev.map((x) => m.has(x.text.toLowerCase()) ? { ...x, done: m.get(x.text.toLowerCase()).done || x.done } : x).concat(items.filter((x) => !prev.some((p) => p.text.toLowerCase() === x.text.toLowerCase()))); }
  if (!items.length) return { result: 'FEHLER: "items" fehlt – sende die komplette Liste: {"name":"todo","items":[{"text":"…","done":false}]}' };
  const it = holder.todoItem && c.view.includes(holder.todoItem) ? holder.todoItem : null;
  if (it) {
    it.items = items;
    const d = todoEls.get(it); if (d && d.isConnected) renderTodo(d, it);
  } else {
    addTo(c, "todo", "", { items, agent: agent || "" });
    holder.todoItem = c.view[c.view.length - 1];
  }
  saveChat(c);
  return { result: "Aufgabenliste aktualisiert (" + items.filter((x) => x.done).length + "/" + items.length + " erledigt)." };
}

// ---------- Eigene Befehle ----------
let customCommands = [];
async function loadCustomCommands() {
  loadMySkills();
  try { customCommands = await window.mythos.commands.list(cfg.folder || null); } catch (e) { customCommands = []; }
}
const fillCustom = (cmd, args) => (cmd.body.includes("$ARGUMENTS") ? cmd.body.split("$ARGUMENTS").join(args || "") : cmd.body + (args ? "\n\n" + args : ""));

// ---------- Code-Review, Pull Request, Export, Statistik ----------
async function codeReview(arg) {
  if (needFolder()) return;
  await refreshGit();
  if (!gitInfo) return note("Der Projektordner ist kein Git-Repository – für ein Review brauche ich Git-Änderungen.");
  const diff = (await window.mythos.git.diff(cfg.folder)).trim();
  if (!diff) return note("🔍 Keine Änderungen gegenüber dem letzten Commit – nichts zu prüfen.");
  if (isBusy(chat)) return note("Dieser Chat arbeitet gerade – starte das Review in einem neuen Chat (Strg+N).");
  pushUser(chat, "🔍 /review" + (arg ? " " + arg : "") + " – Code-Review der aktuellen Änderungen",
    prompts.review + (arg ? "\n\nBesonders beachten: " + arg : "") + "\n\n```diff\n" + diff.slice(0, 60000) + "\n```", { q: "/review" });
  runAgent(chat, { fresh: false });
}
async function pullRequest(arg) {
  if (needFolder()) return;
  await refreshGit();
  if (!gitInfo) return note("Der Projektordner ist kein Git-Repository.");
  if (!confirm("Branch zu GitHub pushen und einen Pull Request erstellen?" + (/^(main|master)$/.test(gitInfo.branch) ? "\n\nDu bist auf „" + gitInfo.branch + "“ – dafür lege ich einen neuen Branch an." : ""))) return note("Pull Request abgebrochen.");
  const n = flash("⏳ Pushe und erstelle den Pull Request …");
  const r = await window.mythos.git.pr(cfg.folder, arg ? arg.replace(/\s+/g, "-") : "");
  n.remove();
  note((r.ok ? "🔀 Pull Request" + (r.branch ? " für Branch „" + r.branch + "“" : "") + "\n" : "⚠ Pull Request fehlgeschlagen\n") + (r.out || "") + (r.url ? "\n" + r.url : ""));
  refreshGit();
}
async function exportChat() {
  if (!chat || !chat.view.length) return note("Dieser Chat ist noch leer.");
  const msgs = chat.view.map((v) =>
    v.cls === "u" ? { role: "user", text: v.text }
    : v.cls === "a" ? { role: "assistant", text: v.text }
    : v.cls === "sum" ? { role: "assistant", text: "**📋 Zusammenfassung**\n\n" + v.text }
    : v.cls === "tool" ? { role: "tool", text: v.text }
    : v.cls === "diff" ? { role: "tool", text: "✎ " + v.path + " (+" + v.d.added + " −" + v.d.removed + ")" }
    : v.cls === "todo" ? { role: "tool", text: "📋 Aufgabenliste\n\n" + v.items.map((x) => "- [" + (x.done ? "x" : " ") + "] " + x.text).join("\n") }
    : null).filter(Boolean);
  const file = await window.mythos.exportChat(chat.title, msgs);
  if (file) note("📄 Chat gespeichert: " + file);
}
async function projectStatsNote() {
  if (needFolder()) return;
  const n = flash("⏳ Zähle Dateien …");
  let md = await window.mythos.stats(cfg.folder);
  n.remove();
  await refreshGit();
  if (gitInfo) md += "\n**Git:** Branch `" + gitInfo.branch + "` · " + (gitInfo.changed ? gitInfo.changed + " geänderte Dateien" : "alles committet ✓");
  add("a", md);
}

// ---------- Terminal-Ausgabe an Mythos ----------
function termToMythos() {
  const out = $("termout").textContent.trim();
  if (!out) return note("⌨ Im Terminal steht noch nichts.");
  attach.push({ name: "Terminal-Ausgabe.txt", content: out.slice(-6000) });
  renderFiles();
  if (!$("inp").value.trim()) $("inp").value = "Was bedeutet diese Terminal-Ausgabe, und wie behebe ich das Problem?";
  grow(); $("inp").focus();
}

// ---------- Tastenkürzel ----------
const SHORTCUTS = [
  ["Strg+N", "Neuer Chat"], ["Strg+K", "Chats durchsuchen"], ["Strg+L", "Zum Eingabefeld"],
  ["Strg+B", "Dateibaum"], ["Strg+J", "Terminal"], ["Strg+Shift+M", "Sprachmodus"],
  ["Strg+Shift+E", "Chat exportieren"], ["Esc", "Stoppen / Abbrechen"], ["Tab", "Befehl vervollständigen"],
];
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || $("app").style.display === "none" || editorOpen()) return;
  const k = e.key.toLowerCase(), act = {
    n: !e.shiftKey && (() => newChat()),
    k: !e.shiftKey && (() => { $("csearch").focus(); $("csearch").select(); }),
    l: !e.shiftKey && (() => $("inp").focus()),
    b: !e.shiftKey && (() => toggleTree()),
    j: !e.shiftKey && (() => toggleTerm()),
    m: e.shiftKey && (() => (vm.on ? voiceStop() : voiceStart())),
    e: e.shiftKey && (() => exportChat()),
  }[k];
  if (!act) return;
  e.preventDefault(); act();
});
$("termsend").onclick = termToMythos;

// ---------- @-Erwähnungen: Dateien aus dem Projekt mitschicken ----------
let mentionReq = 0;
async function renderMention() {
  const box = $("slash"), inp = $("inp");
  const before = inp.value.slice(0, inp.selectionStart == null ? inp.value.length : inp.selectionStart);
  const m = before.match(/(^|\s)@([^\s@]*)$/);
  if (!m || !cfg.folder) { if (box.dataset.mode === "mention") { box.style.display = "none"; box.dataset.mode = ""; } return; }
  const my = ++mentionReq;
  const files = await window.mythos.files.find(cfg.folder, m[2]);
  if (my !== mentionReq) return;
  box.textContent = ""; box.dataset.mode = "mention";
  box.style.display = files.length ? "flex" : "none";
  files.forEach((f) => {
    const b = el("button"); b.append(el("span", "c", "@" + f), el("span", "d", "Datei mitschicken"));
    b.onclick = () => {
      const start = before.length - m[2].length - 1;
      inp.value = inp.value.slice(0, start) + "@" + f + " " + inp.value.slice(before.length);
      box.style.display = "none"; box.dataset.mode = ""; grow(); inp.focus();
    };
    box.appendChild(b);
  });
}
/** Alle @pfad in der Nachricht, die es im Projekt gibt, als Anhang lesen. */
async function resolveMentions(q) {
  if (!cfg.folder) return [];
  const paths = [...new Set([...q.matchAll(/(?:^|\s)@([^\s@]+)/g)].map((m) => m[1].replace(/[.,;:!?)]+$/, "")))].slice(0, 8);
  const out = [];
  for (const p of paths) {
    const r = await window.mythos.files.read(cfg.folder, p).catch(() => null);
    if (r && r.text != null) out.push({ name: p, content: r.text.slice(0, 60000) });
  }
  return out;
}

// ---------- ✨ Prompt verbessern ----------
const IMPROVE_PROMPT = "Formuliere die folgende Aufgabe für einen autonomen Coding-Agenten präziser: klares Ziel, nötiger Kontext, konkrete Schritte oder Akzeptanzkriterien, was NICHT geändert werden soll (falls sinnvoll). " +
  "Behalte Sprache und Absicht bei, erfinde keine Anforderungen dazu, halte es kompakt. Antworte NUR mit dem verbesserten Text, ohne Einleitung und ohne Codeblock.\n\nAUFGABE:\n";
async function improvePrompt(text) {
  const inp = $("inp"), orig = (text || inp.value).trim();
  if (!orig) return note("✨ Schreib erst eine Aufgabe ins Eingabefeld, dann verbessere ich sie.");
  const n = flash("✨ Mythos verbessert deine Aufgabe …");
  $("btnImprove").disabled = true;
  try {
    const better = (await quickCall(IMPROVE_PROMPT + orig, "Du verbesserst Aufgaben-Beschreibungen für einen Coding-Agenten.")).replace(TOOL_BLOCK_RE, "").replace(/^```\w*\n?|```$/g, "").trim();
    if (better) { improveUndo = orig; inp.value = better; grow(); inp.focus(); $("btnImproveUndo").style.display = ""; $("improvebar").classList.add("show"); }
  } catch (e) { note("⚠ " + e.message); } finally { n.remove(); $("btnImprove").disabled = false; }
}
let improveUndo = "";
$("btnImprove").onclick = () => improvePrompt();
$("btnImproveUndo").onclick = () => { if (improveUndo) { $("inp").value = improveUndo; grow(); } improveUndo = ""; $("btnImproveUndo").style.display = "none"; $("improvebar").classList.remove("show"); $("inp").focus(); };

// ---------- ↻ Antwort neu generieren ----------
function regenerate(i) {
  if (isBusy(chat)) return;
  const lastDone = chat.view.map((v) => v.cls).lastIndexOf("done");
  if (i !== lastDone) return note("↻ Neu generieren geht nur für die letzte Antwort.");
  let j = -1; for (let k = i; k >= 0; k--) if (chat.view[k].cls === "u" && chat.view[k].h != null) { j = k; break; }
  if (j < 0 || (chat.compactedAt && j < chat.compactedAt)) return note("↻ Dazu finde ich keine passende Frage mehr.");
  chat.history.length = chat.view[j].h + 1;
  chat.view.length = j + 1;
  renderChat(); saveChat(chat);
  runAgent(chat, { fresh: false });
}

// ---------- 🔔 Fertig-Ton ----------
function playDone(ok) {
  if (cfg.sound === false) return;
  try {
    const ctx = new AudioContext(), t = ctx.currentTime;
    (ok ? [660, 880] : [520, 390]).forEach((f, k) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, t + k * 0.14); g.gain.exponentialRampToValueAtTime(0.12, t + k * 0.14 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.14 + 0.35);
      o.start(t + k * 0.14); o.stop(t + k * 0.14 + 0.4);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1200);
  } catch (e) { /* ohne Ton */ }
}

// ---------- 📌 Chats anpinnen ----------
const pinned = () => (cfg.pinned = cfg.pinned || []);
function togglePin(id) {
  const p = pinned(), k = p.indexOf(id);
  if (k >= 0) p.splice(k, 1); else p.unshift(id);
  window.mythos.setCfg(cfg); renderSide();
}

// ---------- ⏰ Geplante Aufgaben ----------
/** "22:30", "30m", "2h", "1h30m", "90s", "morgen 8:00" → Zeitpunkt (ms) oder null. */
function parseWhen(s) {
  s = String(s || "").trim().toLowerCase();
  let m = s.match(/^(morgen\s+)?(\d{1,2})[:.](\d{2})$/);
  if (m) {
    const d = new Date(); d.setHours(+m[2], +m[3], 0, 0);
    if (m[1]) d.setDate(d.getDate() + 1); else if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
    return +m[2] < 24 && +m[3] < 60 ? d.getTime() : null;
  }
  m = s.match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?\s*(?:(\d+)\s*s)?$/);
  if (m && (m[1] || m[2] || m[3])) return Date.now() + ((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0)) * 1000;
  return null;
}
const scheduled = () => (cfg.scheduled = cfg.scheduled || []);
const whenText = (ms) => new Date(ms).toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" });
function renderSched() {
  const n = scheduled().length, chip = $("schedchip");
  chip.style.display = n ? "" : "none";
  chip.textContent = "⏰ " + n;
  chip.title = scheduled().map((s) => whenText(s.at) + " – " + s.task).join("\n");
}
function makeChat(folder) {
  return { id: newId(), title: "Neuer Chat", folder: folder || "", created: Date.now(), updated: Date.now(), history: [], view: [] };
}
function checkSchedule() {
  const due = scheduled().filter((s) => s.at <= Date.now());
  if (!due.length || !cfg.key) return;
  cfg.scheduled = scheduled().filter((s) => s.at > Date.now());
  window.mythos.setCfg(cfg); renderSched();
  due.forEach((s) => {
    const c = makeChat(s.folder);
    pushUser(c, "⏰ " + s.task, s.task, { q: s.task });
    noteTo(c, "⏰ Geplante Aufgabe gestartet (geplant für " + whenText(s.at) + ").");
    runAgent(c, { fresh: true });
  });
  renderSide();
}
setInterval(checkSchedule, 20000);

// ---------- 📦 Chat komprimieren ----------
const COMPACT_PROMPT = "Fasse den bisherigen Verlauf dieses Coding-Chats so zusammen, dass ein Agent nahtlos weiterarbeiten kann: " +
  "**Ziel**, **Stand** (was ist erledigt), **Wichtige Dateien & Entscheidungen**, **Offene Punkte**. Maximal 25 Zeilen, ohne Werkzeuge.\n\nVERLAUF:\n";
async function compactChat() {
  if (isBusy(chat)) return note("Dieser Chat arbeitet gerade – erst danach komprimieren.");
  if (chat.history.length < 4) return note("📦 Der Chat ist noch kurz – Komprimieren lohnt sich erst später.");
  const transcript = chat.history.map((m) => (m.role === "user" ? "NUTZER/WERKZEUG: " : "MYTHOS: ") + String(m.content).slice(0, 3000)).join("\n\n").slice(-60000);
  const before = Math.ceil(chat.history.reduce((a, m) => a + String(m.content).length, 0) / 4);
  if (before < 1500) return note("📦 Der Verlauf hat erst ≈ " + fmtTok(before) + " Tokens – Komprimieren lohnt sich ab etwa 1,5k.");
  const n = flash("📦 Fasse den Chat zusammen …");
  try {
    const sum = (await quickCall(COMPACT_PROMPT + transcript, "Du fasst Coding-Chats präzise zusammen.")).replace(TOOL_BLOCK_RE, "").trim();
    if (!sum) throw new Error("Leere Zusammenfassung");
    chat.history = [
      { role: "user", content: "Zusammenfassung des bisherigen Chats (komprimiert):\n\n" + sum },
      { role: "assistant", content: "Verstanden – ich arbeite auf Basis dieser Zusammenfassung weiter." },
    ];
    const after = Math.ceil((sum.length + 120) / 4);
    note("📦 Chat komprimiert: ≈ " + fmtTok(before) + " → ≈ " + fmtTok(after) + " Tokens Verlauf. Ältere Nachrichten bleiben sichtbar, Mythos arbeitet aber mit der Zusammenfassung weiter.");
    add("sum", sum);
    chat.compactedAt = chat.view.length;
    saveChat(chat);
  } catch (e) { note("⚠ " + e.message); } finally { n.remove(); }
}

// ---------- 🛡 Sicherheit ----------
/**
 * Sicherheitsnetz vor einem Befehl: gefährliche Befehle fragen immer nach (auch mit Vollzugriff)
 * und werden im /goal-Modus blockiert, weil dann niemand bestätigen kann. Liefert ein Ergebnis-Objekt
 * zum Abbrechen oder null zum Weitermachen.
 */
async function safetyGate(c, t, who) {
  if (t.name === "pc") {
    // Einmal je Chat fragen, bevor Mythos den PC bedient; Kaufen, Löschen und Ähnliches jedes Mal.
    if (/^(?:see|windows|wait)$/.test(t.do || "see")) return null;
    if (!c.pcOk) {
      if (!confirm("Mythos möchte Programme auf deinem PC bedienen.\n\nEs benutzt dafür einen eigenen Zeiger, deine Maus bleibt frei. Mit Strg+Alt+Esc stoppst du es jederzeit.\n\nErlauben?")) return { result: "Vom Nutzer abgelehnt: Bediene den PC nicht. Sag kurz, wie der Nutzer es selbst macht." };
      c.pcOk = true; await window.mythos.pc.begin();
    }
    const risk = await window.mythos.pc.risky(t).catch(() => "");
    if (risk && c.goal) return { result: "BLOCKIERT: " + risk + " Das darf nur der Nutzer selbst entscheiden, und er ist gerade nicht da." };
    if (risk && !confirm(risk + "\n\nWirklich?")) return { result: "Vom Nutzer abgelehnt. Klicke das nicht an." };
    return null;
  }
  if (t.name !== "run" && t.name !== "start") return null;
  const why = await window.mythos.safety.check(t.cmd).catch(() => null);
  if (!why) return null;
  noteTo(c, "🛡 Sicherheitsnetz: " + (who ? who + " – " : "") + "dieser Befehl " + why + ":\n" + t.cmd);
  if (c.goal) return { result: "BLOCKIERT vom Sicherheitsnetz: Der Befehl " + why + ". Der Nutzer ist nicht da und kann das nicht bestätigen – finde einen sichereren Weg ohne diesen Befehl." };
  if (!confirm("🛡 Sicherheitsnetz\n\nDieser Befehl " + why + ":\n\n" + t.cmd + "\n\nWirklich ausführen? (Das fragt Mythos auch bei Vollzugriff.)")) return { result: "Vom Nutzer abgelehnt (Sicherheitsnetz). Finde einen sichereren Weg." };
  return null;
}
const trustAsked = new Set();
/** Projekte mit eigenen Hooks/MCP-Servern führen Befehle aus → erst nach Zustimmung aktivieren. */
async function checkTrust(folder) {
  if (!folder || trustAsked.has(folder)) return;
  const p = await window.mythos.safety.project(folder).catch(() => null);
  if (!p || p.trusted || (!p.hooks && !p.mcp)) return;
  trustAsked.add(folder);
  const what = [p.hooks ? p.hooks + " Hook" + (p.hooks > 1 ? "s" : "") : "", p.mcp ? p.mcp + " MCP-Server" : ""].filter(Boolean).join(" und ");
  if (confirm("🛡 Projekt „" + base(folder) + "“ vertrauen?\n\nDas Projekt enthält " + what + ". Diese führen automatisch Befehle auf deinem PC aus.\n\nNur zustimmen, wenn das Projekt von dir oder einer vertrauenswürdigen Quelle stammt.")) setTrust(folder, true);
  else note("🛡 Hooks und MCP-Server aus „" + base(folder) + "“ sind deaktiviert, bis du dem Projekt vertraust (/vertrauen an).");
}
function setTrust(folder, on) {
  const list = (cfg.trusted = cfg.trusted || []).filter((x) => x.toLowerCase() !== folder.toLowerCase());
  if (on) list.push(folder);
  cfg.trusted = list;
  window.mythos.setCfg(cfg).then(() => configureMcp());
}
async function securityReport() {
  const st = await window.mythos.safety.status().catch(() => ({}));
  const p = cfg.folder ? await window.mythos.safety.project(cfg.folder).catch(() => null) : null;
  note("🛡 Sicherheit\n" +
    "• Sicherheitsnetz: aktiv – gefährliche Befehle (Laufwerk löschen, Force-Push, Registry, Skripte aus dem Netz …) fragen immer nach, im /goal-Modus werden sie blockiert\n" +
    "• Dateien: Mythos schreibt nur innerhalb des Projektordners, nie in .git/\n" +
    "• Vollzugriff: " + ($("auto").checked ? "an (normale Befehle ohne Nachfrage)" : "aus (jeder Befehl fragt nach)") + "\n" +
    "• Projekt: " + (!p ? "keins gewählt" : (p.hooks || p.mcp ? (p.trusted ? "vertraut – " : "NICHT vertraut – deaktiviert: ") + p.hooks + " Hooks, " + p.mcp + " MCP-Server" : "keine eigenen Hooks/MCP-Server")) + "\n" +
    "• Anmeldung: " + (st.encrypted ? "API-Schlüssel mit Windows-Verschlüsselung gespeichert" : "Verschlüsselung auf diesem System nicht verfügbar") + "\n" +
    "• Fenster: Sandbox an, Links öffnen nur Webseiten\n" +
    "/vertrauen an|aus – Hooks/MCP dieses Projekts erlauben oder sperren");
}
// Unerwartete Fehler sichtbar machen statt still zu schlucken (höchstens alle 5 Sekunden).
let lastErrAt = 0;
function showError(msg) {
  console.error(msg);
  if (Date.now() - lastErrAt < 5000 || !chat || $("app").style.display === "none") return;
  lastErrAt = Date.now();
  flash("⚠ Interner Fehler: " + String(msg).slice(0, 200));
}
window.addEventListener("error", (e) => showError(e.message || e.error));
window.addEventListener("unhandledrejection", (e) => showError((e.reason && e.reason.message) || e.reason));


// ---------- Feinschliff: einheitliche Linien-Icons statt Emoji + eigene Tooltips ----------
(function polishUI() {
  const P = (d) => '<path d="' + d + '"/>';
  const ICON = {
    x: P("M18 6 6 18") + P("m6 6 12 12"), plus: P("M5 12h14") + P("M12 5v14"),
    pencil: P("M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z") + P("m15 5 4 4"),
    redo: P("M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8") + P("M21 3v5h-5"),
    undo: P("M3 7v6h6") + P("M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"),
    volume: P("M11 5 6 9H2v6h4l5 4V5Z") + P("M15.54 8.46a5 5 0 0 1 0 7.07") + P("M19.07 4.93a10 10 0 0 1 0 14.14"),
    eye: P("M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z") + '<circle cx="12" cy="12" r="3"/>',
    folder: P("M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"),
    tree: P("M21 12h-8") + P("M21 6H8") + P("M21 18h-8") + P("M3 6v4c0 1.1.9 2 2 2h3") + P("M3 10v6c0 1.1.9 2 2 2h3"),
    terminal: P("m4 17 6-6-6-6") + P("M12 19h8"),
    sun: '<circle cx="12" cy="12" r="4"/>' + P("M12 2v2") + P("M12 20v2") + P("m4.93 4.93 1.41 1.41") + P("m17.66 17.66 1.41 1.41") + P("M2 12h2") + P("M20 12h2") + P("m6.34 17.66-1.41 1.41") + P("m19.07 4.93-1.41 1.41"),
    moon: P("M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"),
    left: P("m12 19-7-7 7-7") + P("M19 12H5"), right: P("M5 12h14") + P("m12 5 7 7-7 7"), up: P("m5 12 7-7 7 7") + P("M12 19V5"), down: P("M12 5v14") + P("m19 12-7 7-7-7"),
    external: P("M15 3h6v6") + P("M10 14 21 3") + P("M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"),
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/>' + P("M8 21h8") + P("M12 17v4"),
    film: '<rect x="3" y="3" width="18" height="18" rx="2"/>' + P("M7 3v18") + P("M17 3v18") + P("M3 12h18") + P("M3 7.5h4") + P("M3 16.5h4") + P("M17 7.5h4") + P("M17 16.5h4"),
    users: P("M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2") + '<circle cx="9" cy="7" r="4"/>' + P("M22 21v-2a4 4 0 0 0-3-3.87") + P("M16 3.13a4 4 0 0 1 0 7.75"),
    box: P("M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z") + P("m3.3 7 8.7 5 8.7-5") + P("M12 22V12"),
    clock: '<circle cx="12" cy="12" r="10"/>' + P("M12 6v6l4 2"),
    sliders: P("M21 4h-7") + P("M10 4H3") + P("M21 12h-9") + P("M8 12H3") + P("M21 20h-5") + P("M12 20H3") + P("M14 2v4") + P("M8 10v4") + P("M16 18v4"),
    plug: P("M12 22v-5") + P("M9 8V2") + P("M15 8V2") + P("M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"),
    message: P("M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"),
    branch: P("M6 3v12") + '<circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/>' + P("M18 9a9 9 0 0 1-9 9"),
    mic: P("M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z") + P("M19 10v2a7 7 0 0 1-14 0v-2") + P("M12 19v3"),
    stop: '<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/>',
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.5" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
    sparkles: P("M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 8.5A2 2 0 0 0 15.5 9.94l6.14 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"),
    camera: P("M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z") + '<circle cx="12" cy="13" r="3"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    panels: '<rect x="3" y="3" width="18" height="18" rx="2"/>' + P("M12 3v18"),
    waves: P("M2 10v3") + P("M6 6v11") + P("M10 3v18") + P("M14 8v7") + P("M18 5v13") + P("M22 10v3"),
    upload: P("M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4") + P("m17 8-5-5-5 5") + P("M12 3v12"),
    alert: "<path d=\"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3\"/><path d=\"M12 9v4\"/><path d=\"M12 17h.01\"/>",
    flask: "<path d=\"M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2\"/><path d=\"M8.5 2h7\"/><path d=\"M7 16h10\"/>",
    puzzle: "<path d=\"M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z\"/>",
    shield: "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"/>",
    hook: "<path d=\"M12 22V8\"/><path d=\"M5 12H2a10 10 0 0 0 20 0h-3\"/><circle cx=\"12\" cy=\"5\" r=\"3\"/>",
    compress: "<path d=\"m15 15 6 6m-6-6v4.8m0-4.8h4.8\"/><path d=\"M9 19.8V15m0 0H4.2M9 15l-6 6\"/><path d=\"M15 4.2V9m0 0h4.8M15 9l6-6\"/><path d=\"M9 4.2V9m0 0H4.2M9 9 3 3\"/>",
    phone: "<rect width=\"14\" height=\"20\" x=\"5\" y=\"2\" rx=\"2\" ry=\"2\"/><path d=\"M12 18h.01\"/>",
    clip: "<path d=\"m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48\"/>",
    hourglass: "<path d=\"M5 22h14\"/><path d=\"M5 2h14\"/><path d=\"M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22\"/><path d=\"M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2\"/>",
    brain: "<path d=\"M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z\"/><path d=\"M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z\"/><path d=\"M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4\"/><path d=\"M17.599 6.5a3 3 0 0 0 .399-1.375\"/><path d=\"M6.003 5.125A3 3 0 0 0 6.401 6.5\"/><path d=\"M3.477 10.896a4 4 0 0 1 .585-.396\"/><path d=\"M19.938 10.5a4 4 0 0 1 .585.396\"/><path d=\"M6 18a4 4 0 0 1-1.967-.516\"/><path d=\"M19.967 17.484A4 4 0 0 1 18 18\"/>",
    clipboard: "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"/><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\"/><path d=\"M12 11h4\"/><path d=\"M12 16h4\"/><path d=\"M8 11h.01\"/><path d=\"M8 16h.01\"/>",
    globe: "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20\"/><path d=\"M2 12h20\"/>",
    search: "<circle cx=\"11\" cy=\"11\" r=\"8\"/><path d=\"m21 21-4.3-4.3\"/>",
    pin: "<path d=\"M12 17v5\"/><path d=\"M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z\"/>",
    check: "<path d=\"M20 6 9 17l-5-5\"/>",
    palette: "<circle cx=\"13.5\" cy=\"6.5\" r=\".5\" fill=\"currentColor\"/><circle cx=\"17.5\" cy=\"10.5\" r=\".5\" fill=\"currentColor\"/><circle cx=\"8.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\"/><circle cx=\"6.5\" cy=\"12.5\" r=\".5\" fill=\"currentColor\"/><path d=\"M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z\"/>",
    megaphone: "<path d=\"m3 11 18-5v12L3 14v-3z\"/><path d=\"M11.6 16.8a3 3 0 1 1-5.8-1.6\"/>",
    key: "<path d=\"M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z\"/><circle cx=\"16.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\"/>",
    bell: "<path d=\"M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9\"/><path d=\"M10.3 21a1.94 1.94 0 0 0 3.4 0\"/>",
    bellOff: "<path d=\"M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5\"/><path d=\"M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7\"/><path d=\"M10.3 21a1.94 1.94 0 0 0 3.4 0\"/><path d=\"m2 2 20 20\"/>",
    image: "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" ry=\"2\"/><circle cx=\"9\" cy=\"9\" r=\"2\"/><path d=\"m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21\"/>",
    file: "<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\"/><path d=\"M14 2v4a2 2 0 0 0 2 2h4\"/><path d=\"M10 9H8\"/><path d=\"M16 13H8\"/><path d=\"M16 17H8\"/>",
    save: "<path d=\"M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z\"/><path d=\"M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7\"/><path d=\"M7 3v4a1 1 0 0 0 1 1h7\"/>",
    chart: "<path d=\"M3 3v16a2 2 0 0 0 2 2h16\"/><path d=\"M18 17V9\"/><path d=\"M13 17V5\"/><path d=\"M8 17v-3\"/>",
    wrench: "<path d=\"M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z\"/>",
    book: "<path d=\"M12 7v14\"/><path d=\"M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z\"/>",
    cloud: "<path d=\"M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z\"/>",
    command: "<path d=\"M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3\"/>",
    download: "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><polyline points=\"7 10 12 15 17 10\"/><line x1=\"12\" x2=\"12\" y1=\"15\" y2=\"3\"/>",
    zap: "<path d=\"M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z\"/>",
    mapPin: "<path d=\"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0\"/><circle cx=\"12\" cy=\"10\" r=\"3\"/>",
    refresh: "<path d=\"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5\"/><path d=\"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16\"/><path d=\"M8 16H3v5\"/>",
    contrast: "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 18a6 6 0 0 0 0-12v12z\"/>",
  };
  // Emoji/Zeichen → Icon. „solo“ = nur ersetzen, wenn das Zeichen allein steht (sonst wäre es normaler Text).
  const MAP = {
    "📁": "folder", "🗀": "folder", "⎇": "branch", "🔌": "plug", "◫": "panels", "⏰": "clock", "◷": "clock", "⏱": "clock", "👂": "mic", "🎙": "mic", "👁": "eye", "🗂": "tree", "⌨": "terminal",
    "⬆": "upload", "☀": "sun", "☾": "moon", "🌙": "moon", "＋": "plus", "🖥": "monitor", "🎬": "film", "👥": "users", "◇": "box", "⚙": "sliders", "💬": "message", "⟳": "redo", "↻": "redo", "↗": "external",
    "⏸": "pause", "▶": "play", "🎯": "target", "✕": "x", "✎": "pencil", "↩": "undo", "✨": "sparkles", "📷": "camera", "🗣": "waves", "🔊": "volume",
    "⚠": "alert", "🧪": "flask", "🧩": "puzzle", "🛡": "shield", "⚓": "hook", "⚓": "hook", "📦": "compress", "📦": "box", "📱": "phone", "📎": "clip", "⏳": "hourglass", "🧠": "brain", "◎": "target",
    "📋": "clipboard", "🌐": "globe", "🔍": "search", "🔎": "search", "📌": "pin", "✅": "check", "🎨": "palette", "📣": "megaphone", "🔑": "key", "🔔": "bell", "🔕": "bellOff",
    "🖼": "image", "📄": "file", "📜": "book", "📖": "book", "💾": "save", "📊": "chart", "🔧": "wrench", "☁": "cloud", "⌘": "command", "📥": "download", "⬇": "download",
    "⚡": "zap", "📍": "mapPin", "🔄": "refresh", "✍": "pencil", "◐": "contrast", "✦": "sparkles",
  };
  const SOLO = { "+": "plus", "×": "x", "↑": "up", "↓": "down", "←": "left", "→": "right", "■": "stop" };
  const keys = Object.keys(MAP).sort((a, b) => b.length - a.length);
  const svg = (name) => { const t = document.createElement("template"); t.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ICON[name] + "</svg>"; return t.content.firstChild; };
  const SEL = "button, .chip, .nav > .ic, .nav > .plus, .itab > .ix, .under.bar, .activity .step > .ic";
  function iconize(el) {
    if (!el || el.nodeType !== 1 || el.closest("pre, code, textarea") || (el.closest("#log .body") && !el.closest(".activity"))) return;
    let node = null;
    for (const c of el.childNodes) { if (c.nodeType === 3 && c.nodeValue.trim()) { node = c; break; } if (c.nodeType === 1) break; }
    if (!node) return;
    const txt = node.nodeValue.replace(/^\s+/, ""), solo = SOLO[txt.trim()];
    let name = solo, rest = "";
    if (!name) { const k = keys.find((g) => txt.startsWith(g)); if (!k) return; name = MAP[k]; rest = txt.slice(k.length).replace(/^️/, "").replace(/^\s+/, ""); }
    const ic = svg(name);
    if (rest || el.children.length) ic.classList.add("lead");
    if (!el.getAttribute("aria-label") && el.title) el.setAttribute("aria-label", el.title);
    node.nodeValue = rest;
    el.insertBefore(ic, node);
  }
  const scan = (root) => { if (!root || root.nodeType !== 1) return; if (root.matches && root.matches(SEL)) iconize(root); root.querySelectorAll && root.querySelectorAll(SEL).forEach(iconize); };
  try {
    scan(document.body);
    new MutationObserver((list) => { for (const m of list) { if (m.type === "characterData") { const p = m.target.parentElement; if (p && p.matches(SEL)) iconize(p); } else { if (m.target.matches && m.target.matches(SEL)) iconize(m.target); m.addedNodes.forEach(scan); } } })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  } catch (e) { /* Icons sind nur Zierde */ }

  // Eigene Tooltips: schneller, lesbarer und im App-Stil (statt der grauen Windows-Kästchen).
  const tip = document.createElement("div"); tip.id = "tip"; document.body.appendChild(tip);
  let timer = 0, cur = null;
  const hide = () => { clearTimeout(timer); tip.classList.remove("on"); cur = null; };
  const show = (el) => {
    const text = el.getAttribute("data-tip"); if (!text || !el.isConnected) return;
    tip.textContent = text; tip.classList.add("on");
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    let x = r.left + r.width / 2 - w / 2, y = r.bottom + 8;
    if (y + h > innerHeight - 6) y = r.top - h - 8;
    tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, x)) + "px"; tip.style.top = Math.max(6, y) + "px";
  };
  document.addEventListener("mouseover", (e) => {
    const el = e.target.closest && e.target.closest("[title], [data-tip]"); if (!el || el === cur) return;
    if (el.closest("webview, #log .body")) return;
    if (el.title) { el.setAttribute("data-tip", el.title); if (!el.getAttribute("aria-label")) el.setAttribute("aria-label", el.title); el.removeAttribute("title"); }
    hide(); cur = el; timer = setTimeout(() => show(el), 380);
  }, true);
  document.addEventListener("mouseout", (e) => { if (cur && !(e.relatedTarget && cur.contains(e.relatedTarget))) hide(); }, true);
  ["mousedown", "keydown", "wheel", "blur"].forEach((ev) => window.addEventListener(ev, hide, true));
})();

// ---------- Farbdesign: Fenster mit Vorschau, wirkt sofort in der ganzen App ----------
(function themePanel() {
  const THEMES = [
    { id: "graphit", label: "Graphit", c1: "#6e695e", c3: "#6e695e", rgb: "110,105,94" },
    { id: "olive", label: "Salbei", c1: "#7d946b", c3: "#7d946b", rgb: "125,148,107" },
    { id: "terracotta", label: "Ton", c1: "#b67c63", c3: "#b67c63", rgb: "182,124,99" },
    { id: "christmas", label: "Ziegel", c1: "#b35e56", c3: "#b35e56", rgb: "179,94,86" },
    { id: "ocean", label: "Schiefer", c1: "#6b88a8", c3: "#6b88a8", rgb: "107,136,168" },
    { id: "rose", label: "Altrosa", c1: "#b4798b", c3: "#b4798b", rgb: "180,121,139" },
    { id: "violet", label: "Pflaume", c1: "#937fad", c3: "#937fad", rgb: "147,127,173" },
  ];
  window.MythosThemes = THEMES;
  const KEY = "mythos_color_theme";
  const panel = $("themePanel"), btn = $("btnPalette");
  if (!panel || !btn) return;
  const NS = (name, cls) => { const t = document.createElement("template"); t.innerHTML = '<svg class="' + (cls || "ic") + '" viewBox="0 0 24 24" aria-hidden="true">' + SVGS[name] + "</svg>"; return t.content.firstChild; };
  const SVGS = {
    palette: "<circle cx=\"13.5\" cy=\"6.5\" r=\".5\" fill=\"currentColor\"/><circle cx=\"17.5\" cy=\"10.5\" r=\".5\" fill=\"currentColor\"/><circle cx=\"8.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\"/><circle cx=\"6.5\" cy=\"12.5\" r=\".5\" fill=\"currentColor\"/><path d=\"M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z\"/>", check: "<path d=\"M20 6 9 17l-5-5\"/>", x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  };
  let cur = "graphit";
  // Olivgrün war früher die Voreinstellung: einmal auf Graphit umstellen.
  try { if (localStorage.getItem("mythos_look") !== "2") { localStorage.setItem("mythos_look", "2"); if (localStorage.getItem(KEY) === "olive") localStorage.removeItem(KEY); } } catch (e) { /* ignore */ }
  try { const v = localStorage.getItem(KEY); if (THEMES.some((t) => t.id === v)) cur = v; } catch (e) { /* ignore */ }
  const paint = () => {
    panel.querySelectorAll(".tp-card").forEach((c) => c.setAttribute("aria-checked", String(c.dataset.t === cur)));
    panel.querySelectorAll(".tp-mode button").forEach((b) => b.setAttribute("aria-checked", String((b.dataset.m === "light") === (cfg.theme === "light"))));
  };
  /** synced: Farbe kam aus dem Konto und muss nicht wieder hochgeladen werden. */
  function setColorTheme(id, synced) {
    if (!THEMES.some((t) => t.id === id)) return;
    cur = id; document.documentElement.dataset.theme = id;
    try { localStorage.setItem(KEY, id); } catch (e) { /* ignore */ }
    if (!synced) { settingTouched("colorTheme"); window.mythos.setCfg(cfg); accountSyncSoon(); }
    paint();
  }
  window.setColorTheme = setColorTheme;
  window.getColorTheme = () => cur;
  document.documentElement.dataset.theme = cur;

  panel.textContent = "";
  const head = el("div", "tp-head"), titles = el("div", "");
  titles.append(el("h3", "serif", "Farbdesign"), el("div", "tp-sub", "Wirkt sofort in der ganzen App"));
  const x = el("button", "tp-x"); x.type = "button"; x.title = "Schließen"; x.setAttribute("aria-label", "Schließen"); x.appendChild(NS("x"));
  head.append(titles, x);
  const grid = el("div", "tp-grid"); grid.setAttribute("role", "radiogroup"); grid.setAttribute("aria-label", "Farbdesign");
  THEMES.forEach((t) => {
    const c = el("button", "tp-card"); c.type = "button"; c.dataset.t = t.id; c.setAttribute("role", "radio");
    c.style.cssText = "--c1:" + t.c1 + ";--c3:" + t.c3 + ";--c-rgb:" + t.rgb;
    const prev = el("div", "tp-prev"); prev.append(document.createElement("i"), document.createElement("i"));
    const chk = document.createElement("b"); chk.appendChild(NS("check")); prev.appendChild(chk);
    c.append(prev, el("div", "tp-name", t.label));
    c.onclick = () => setColorTheme(t.id);
    grid.appendChild(c);
  });
  const mode = el("div", "tp-mode"); mode.setAttribute("role", "radiogroup"); mode.setAttribute("aria-label", "Hell oder dunkel");
  [["dark", "Dunkel", "moon"], ["light", "Hell", "sun"]].forEach(([m, label, ic]) => {
    const b = el("button", ""); b.type = "button"; b.dataset.m = m; b.setAttribute("role", "radio"); b.append(NS(ic), document.createTextNode(label));
    b.onclick = () => { setTheme(m); paint(); };
    mode.appendChild(b);
  });
  panel.append(head, grid, mode, el("div", "tp-tip", "Tipp: /farbe ocean wechselt direkt – Esc schließt"));
  btn.appendChild(NS("palette"));

  const close = () => { panel.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); };
  const open = () => { paint(); panel.classList.add("open"); btn.setAttribute("aria-expanded", "true"); const on = panel.querySelector('.tp-card[aria-checked="true"]'); if (on) on.focus({ preventScroll: true }); };
  window.openThemePanel = () => (panel.classList.contains("open") ? close() : open());
  btn.onclick = (e) => { e.stopPropagation(); window.openThemePanel(); };
  x.onclick = close;
  document.addEventListener("mousedown", (e) => { if (panel.classList.contains("open") && !panel.contains(e.target) && !btn.contains(e.target)) close(); });
  document.addEventListener("keydown", (e) => {
    if (!panel.classList.contains("open")) return;
    if (e.key === "Escape") { close(); btn.focus(); return; }
    if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "ArrowDown" || e.key === "ArrowUp") {
      const i = THEMES.findIndex((t) => t.id === cur), step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
      setColorTheme(THEMES[(i + step + THEMES.length) % THEMES.length].id);
      const on = panel.querySelector('.tp-card[aria-checked="true"]'); if (on) on.focus({ preventScroll: true }); e.preventDefault();
    }
  });
  paint();
})();
