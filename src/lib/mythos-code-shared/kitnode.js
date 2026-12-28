// Node-Teil des Werkzeugkastens (Desktop-App: Hauptprozess, CLI): KI-Bilder speichern und eigene Skills als Dateien.
// Eigene Skills liegen in ~/.mythos/skills/<name>/SKILL.md und werden mit dem Konto abgeglichen (Schlüssel „skills“).
// Braucht agentkit.js (globalThis.MythosKit) – wird vorher geladen.
const fs = require("fs"), os = require("os"), path = require("path");
const kit = () => globalThis.MythosKit;
const homeDir = () => path.join(os.homedir(), ".mythos", "skills");
const LIMIT = 56000; // so viel passt in den Konto-Abgleich

function mySkills(dir = homeDir()) {
  let names = []; try { names = fs.readdirSync(dir).sort(); } catch { return []; }
  const out = [];
  for (const n of names) {
    let raw = ""; try { raw = fs.readFileSync(path.join(dir, n, "SKILL.md"), "utf8"); } catch { continue; }
    const s = kit().parseSkill(raw, n), id = kit().slug(n); if (!s || !id || out.some((x) => x.id === id)) continue;
    out.push(clean(Object.assign(s, { id })));
  }
  return out;
}
/** Feste Reihenfolge der Felder: So lässt sich am Text erkennen, ob sich etwas geändert hat. */
const clean = (s) => Object.assign({ id: s.id, name: s.name, description: s.description, text: s.text }, s.source ? { source: s.source } : {}, s.on === false ? { on: false } : {});
const folderOf = (id, dir) => { let names = []; try { names = fs.readdirSync(dir); } catch { /* noch leer */ } return path.join(dir, names.find((n) => kit().slug(n) === id) || id); };
function writeSkill(s, dir = homeDir()) {
  const id = kit().slug(s.id || s.name) || "skill", d = folderOf(id, dir);
  fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "SKILL.md"), kit().skillFile(s));
  return id;
}
/** Löscht nur Ordner, in denen nichts als die SKILL.md liegt; sonst wird der Skill ausgeschaltet. */
function removeSkill(id, dir = homeDir()) {
  const d = folderOf(id, dir); let files; try { files = fs.readdirSync(d); } catch { return; }
  if (files.every((f) => f === "SKILL.md")) { fs.rmSync(d, { recursive: true, force: true }); return; }
  const s = mySkills(dir).find((x) => x.id === id); if (s) writeSkill(Object.assign(s, { on: false }), dir);
}
/** Neue Skills hinzufügen oder ersetzen → Fehlertext oder "". */
function addSkills(list, dir = homeDir()) {
  const all = mySkills(dir).filter((x) => !list.some((s) => s.id === x.id)).concat(list);
  if (JSON.stringify(all).length > LIMIT) return "So viel Text passt nicht in dein Konto. Entferne einen anderen Skill oder kürze diesen.";
  list.forEach((s) => writeSkill(s, dir)); return "";
}

// ---------- Abgleich mit dem Konto. state = { seen: Text beim letzten Mal, at: Zeitpunkt } ----------
/** Was dieses Gerät hochlädt → { entry | null, state }. Beim allerersten Mal nur, wenn schon Skills da sind (at 1 = das Konto gewinnt). */
function syncOut(state, dir = homeDir(), now = Date.now()) {
  const value = JSON.stringify(mySkills(dir)), st = state || {};
  if (st.seen === undefined) return { entry: value === "[]" || value.length > LIMIT ? null : { value, at: 1 }, state: st };
  const next = value === st.seen ? st : { seen: value, at: Math.max(now, (st.at || 0) + 1) };
  return { entry: value.length > LIMIT ? null : { value, at: next.at || 1 }, state: next };
}
/** Stand aus dem Konto übernehmen → { state, changed }. Erstes Mal: beide Seiten zusammenführen. */
function syncIn(remote, state, dir = homeDir(), now = Date.now()) {
  const st = state || {}, first = st.seen === undefined, here = () => JSON.stringify(mySkills(dir));
  let list = null; try { list = remote ? JSON.parse(remote.value) : null; } catch { list = null; }
  if (!Array.isArray(list)) return { state: st, changed: false }; // Konto kennt noch keine Skills: beim nächsten Mal wieder zusammenführen
  if (!first && !(remote.at > (st.at || 0))) return { state: st, changed: false };
  const good = list.filter((s) => s && typeof s.name === "string" && typeof s.text === "string").map((s) => clean(Object.assign({}, s, { id: kit().slug(s.id || s.name) || "skill", description: String(s.description || s.name) })));
  const old = mySkills(dir);
  good.forEach((s) => { const o = old.find((x) => x.id === s.id); if (!o || JSON.stringify(o) !== JSON.stringify(s)) writeSkill(s, dir); });
  if (!first) { let known = []; try { known = JSON.parse(st.seen); } catch { /* leer */ } known.forEach((s) => { if (!good.some((g) => g.id === s.id)) removeSkill(s.id, dir); }); }
  const extra = first && old.some((o) => !good.some((g) => g.id === o.id));
  return { state: { seen: here(), at: extra ? now : remote.at }, changed: true };
}

// ---------- Werkzeug image: echtes KI-Bild (AI Create), auf Wunsch gleich ins Projekt ----------
const EXT = (mime) => (/webp/.test(mime) ? "webp" : /jpe?g/.test(mime) ? "jpg" : "png");
/** Breite und Höhe einer JPEG-Datei. */
function jpegSize(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) }; i += 2 + b.readUInt16BE(i + 2); }
  return null;
}
/** o = { root, inside(root, pfad), photo?(datei) → { data, width, height }, signal } */
async function imageTool(t, o) {
  const prompt = String(t.prompt || "").trim(); if (!prompt) return { result: 'FEHLER: "prompt" fehlt (englische Bildbeschreibung).' };
  const src = t.photo || t.edit; let photo;
  if (typeof src === "string" && src) {
    if (!o.inside(o.root, src)) return { result: "FEHLER: photo liegt außerhalb des Arbeitsordners." };
    const file = path.resolve(o.root, src);
    try {
      photo = o.photo ? o.photo(file) : null;
      if (!photo) { const b = fs.readFileSync(file), size = jpegSize(b); if (size && b.length < 2.1e6) photo = Object.assign({ data: "data:image/jpeg;base64," + b.toString("base64") }, size); }
    } catch { photo = null; }
    if (!photo) return { result: "FEHLER: " + src + " konnte nicht geladen werden (JPG bis 2 MB geht immer)." };
  }
  if (t.path && !o.inside(o.root, t.path)) return { result: "FEHLER: path liegt außerhalb des Arbeitsordners." };
  const mode = photo ? "edit" : t.sticker ? "sticker" : "create";
  const r = await kit().createImage({ mode, prompt, width: t.width, height: t.height, photo }, { signal: o.signal });
  if (!r.image) return { result: "FEHLER: Kein Bild. " + kit().imageError(r, mode, prompt) + "\nVersuch es nicht noch einmal. Sag es dem Nutzer ehrlich und mach mit dem Rest weiter (z. B. mit einer eigenen SVG-Grafik)." };
  const b64 = r.image.data.replace(/^data:[^,]*,/, ""), mime = r.image.mimeType || "image/png";
  let saved = "";
  if (t.path) {
    saved = String(t.path).replace(/\.(?:png|jpe?g|webp|gif|svg)$/i, "") + "." + EXT(mime);
    const file = path.resolve(o.root, saved); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(b64, "base64"));
  }
  return { result: "✓ Bild erstellt, der Nutzer sieht es schon im Chat." + (saved ? " Gespeichert als " + saved + " – genau diesen Pfad im Code verwenden." : ""), images: [{ media_type: mime, data: b64 }], saved };
}
module.exports = { mySkills, writeSkill, removeSkill, addSkills, syncOut, syncIn, imageTool, jpegSize, homeDir };
