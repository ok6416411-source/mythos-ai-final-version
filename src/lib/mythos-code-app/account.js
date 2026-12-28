// Teil von renderer.js (wird beim Paketieren dort eingesetzt, gleicher Gültigkeitsbereich).
// ---------- Konto-Abgleich ohne Koppeln: Projekte + Einstellungen für Web und iPhone ----------
// Projekte (Ordner + letzte Chats) liegen dann unter /code im Web und im PC-Tab der iPhone-App;
// Einstellungen (Hell/Dunkel, Farbe, Stimme) gelten überall – die neueste Änderung gewinnt.
let syncTimer = 0, syncBusy = false;
function settingTouched(k) { cfg.settingsAt = cfg.settingsAt || {}; cfg.settingsAt[k] = Date.now(); }
function accountSyncSoon() { clearTimeout(syncTimer); syncTimer = setTimeout(() => accountSync(), 8000); }
function localSettings() {
  const at = cfg.settingsAt || {}, out = {};
  if (cfg.theme) out.theme = { value: cfg.theme === "light" ? "light" : "dark", at: at.theme || 1 };
  if (window.getColorTheme) out.colorTheme = { value: window.getColorTheme(), at: at.colorTheme || 1 };
  if (cfg.voice) out.voice = { value: cfg.voice, at: at.voice || 1 };
  // Leere Anweisungen nur hochladen, wenn sie hier bewusst geleert wurden – sonst überschreiben sie das Konto.
  if (cfg.instructions || at.instructions) out.instructions = { value: cfg.instructions || "", at: at.instructions || 1 };
  return out;
}
async function accountSync() {
  if (!cfg.key || syncBusy) return;
  syncBusy = true;
  try {
    const all = await window.mythos.chats.list().catch(() => []);
    const list = projects().slice(0, 30).map((p) => ({
      path: p, name: base(p), active: p === cfg.folder,
      chats: all.filter((c) => (c.folder || "") === p).slice(0, 8).map((c) => ({ id: c.id, title: String(c.title || "Chat").slice(0, 80), updated: c.updated })),
    }));
    // Eigene Skills liegen als Dateien im Benutzerordner; der Hauptprozess merkt, ob sich etwas geändert hat.
    const mine = await window.mythos.skills.syncOut(cfg.skillsSync).catch(() => null), settings = localSettings();
    if (mine) { cfg.skillsSync = mine.state; if (mine.entry) settings.skills = mine.entry; }
    const r = await post("remote", { kind: "state_put", api_key: cfg.key, device_name: cfg.deviceName || "Windows-PC", projects: list, settings });
    const j = await r.json().catch(() => null);
    const remote = (j && j.settings) || {}, at = cfg.settingsAt || {};
    let changed = !!mine;
    if (mine) { const got = await window.mythos.skills.syncIn(remote.skills || null, cfg.skillsSync).catch(() => null); if (got) { cfg.skillsSync = got.state; if (got.changed) await loadMySkills(); } }
    if (remote.theme && remote.theme.at > (at.theme || 0) && /^(light|dark)$/.test(remote.theme.value) && remote.theme.value !== cfg.theme) { cfg.theme = remote.theme.value; at.theme = remote.theme.at; applyTheme(); changed = true; }
    if (remote.colorTheme && remote.colorTheme.at > (at.colorTheme || 0) && window.setColorTheme && window.MythosThemes.some((t) => t.id === remote.colorTheme.value)) {
      if (remote.colorTheme.value !== window.getColorTheme()) window.setColorTheme(remote.colorTheme.value, true);
      at.colorTheme = remote.colorTheme.at; changed = true;
    }
    if (remote.voice && remote.voice.at > (at.voice || 0) && V.VOICES.some((v) => v.id === remote.voice.value) && remote.voice.value !== cfg.voice) { cfg.voice = remote.voice.value; at.voice = remote.voice.at; changed = true; }
    if (remote.instructions && typeof remote.instructions.value === "string" && remote.instructions.at > (at.instructions || 0)) { cfg.instructions = remote.instructions.value.slice(0, 3000); at.instructions = remote.instructions.at; changed = true; }
    if (changed) { cfg.settingsAt = at; window.mythos.setCfg(cfg); }
  } catch (e) { /* nächstes Mal */ } finally { syncBusy = false; }
}
setInterval(() => { if (!document.hidden) accountSync(); }, 120000);

function setMulti(on) { cfg.multi = !!on; window.mythos.setCfg(cfg); $("multi").checked = !!on; }
$("multi").onchange = () => setMulti($("multi").checked);

/** Eigene Anweisungen (wie „Anpassen“ auf Website und iPhone) – gelten im ganzen Konto. */
const ownInstructions = () => (cfg.instructions || "").trim() ? "\n\n## Anweisungen des Nutzers\n" + cfg.instructions.trim() : "";
function customizeCommand(arg) {
  if (!arg) return note((cfg.instructions || "").trim() ? "Deine Anweisungen (gelten auf Website, iPhone und hier):\n" + cfg.instructions + "\n\nÄndern: /anpassen <neuer Text> · Entfernen: /anpassen aus" : "Sag Mythos, was es immer beachten soll: /anpassen <text>\nBeispiel: /anpassen Antworte kurz und sprich mich mit Du an.\nGilt auch auf Website und iPhone.");
  cfg.instructions = /^(aus|leer|löschen)$/i.test(arg) ? "" : arg.slice(0, 3000);
  settingTouched("instructions"); window.mythos.setCfg(cfg); accountSyncSoon();
  note(cfg.instructions ? "Gespeichert. Mythos beachtet das ab der nächsten Antwort – auch auf Website und iPhone." : "Anweisungen entfernt.");
}

// Fehler an den Admin-Bereich melden: nur Fehlertext und Stelle im Code, nie Chat-Inhalte.
const reportedErrors = new Set();
function reportError(e) {
  const message = String((e && e.message) || e || "").slice(0, 300);
  if (!message || !cfg.key || reportedErrors.has(message) || reportedErrors.size >= 10 || /ResizeObserver|abort|Failed to fetch|network/i.test(message)) return;
  reportedErrors.add(message);
  Promise.resolve(window.mythos.version ? window.mythos.version() : "").catch(() => "").then((v) => post("remote", { kind: "error_report", api_key: cfg.key, client: "code", version: String(v || ""), route: "", message, stack: String((e && e.stack) || "").slice(0, 1500) })).catch(() => { /* melden darf nie stören */ });
}
window.addEventListener("error", (e) => { if (e.error) reportError(e.error); });
window.addEventListener("unhandledrejection", (e) => reportError(e.reason));
