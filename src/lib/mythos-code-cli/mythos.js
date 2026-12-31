#!/usr/bin/env node
// Mythos Code CLI – KI-Coding-Agent im Terminal (by Mythoscraft)
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import readline from "node:readline";
import http from "node:http";
import { exec, spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";

// @@SHARED_TOOLS@@

const API = process.env.MYTHOS_API_URL || "__API__";
const CFG = path.join(os.homedir(), ".mythos-code.json");
const ROOT = process.cwd();
// Verblasste Farben (Salbei, Schiefer, Ton, Ziegel, Pflaume) statt der grellen Terminalfarben; ohne 24-Bit-Farbe die normalen.
const RICH = process.env.COLORTERM === "truecolor" || process.env.COLORTERM === "24bit" || process.platform === "win32" || !!process.env.WT_SESSION;
const C = { c: RICH ? "\x1b[38;2;151;172;196m" : "\x1b[36m", g: RICH ? "\x1b[38;2;158;176;145m" : "\x1b[32m", y: RICH ? "\x1b[38;2;200;163;137m" : "\x1b[33m", r: RICH ? "\x1b[38;2;201;142;136m" : "\x1b[31m", m: RICH ? "\x1b[38;2;184;169;204m" : "\x1b[35m", d: "\x1b[2m", b: "\x1b[1m", x: "\x1b[0m" };
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((r) => rl.question(q, r));
const load = () => { try { return JSON.parse(fs.readFileSync(CFG, "utf8")); } catch { return {}; } };
// Konfiguration (mit API-Schlüssel) nur für den eigenen Benutzer lesbar.
const save = (c) => { fs.writeFileSync(CFG, JSON.stringify(c, null, 2), { mode: 0o600 }); try { fs.chmodSync(CFG, 0o600); } catch { /* Windows: Benutzerordner ist ohnehin privat */ } };
let cfg = load();
let autoYes = process.argv.includes("--yes");
let goal = "";

const SYSTEM = () => "Du bist Mythos Code, ein autonomer Coding-Agent im Terminal des Nutzers (OS: " + process.platform + ", Projektordner: " + ROOT + ").\n" +
  TOOL_PROMPT + (cfg.instructions ? "\n\n## Anweisungen des Nutzers\n" + cfg.instructions : "") + projectOverview(ROOT) + memoryPrompt(readMemory(ROOT)) + (cfg.key ? mcpPrompt(mcp.status(), "mit /connectoren") : "") + goalPrompt(goal) + skillsPrompt(skillList, skillsOn, { craft: skillsLive, late: skillSteps > 8 });

// ---------- Skills: Fachwissen nur bei Bedarf laden ----------
let skillList = [], skillsOn = [], skillsLive = false, skillSteps = 0;
/** Kennt der Server Skills? Dann schickt er das Fachwissen nicht noch einmal selbst mit. */
const skillsProbe = () => fetch(API + "?version").then((r) => (r.ok ? r.json() : null)).then((j) => { skillsLive = !!(j && j.version); }).catch(() => {});
function autoSkills(text) {
  if (!skillsLive) skillsProbe();
  skillList = loadSkills(ROOT); skillSteps = 0;
  const { list, added } = addSkills(skillsOn, matchSkills(skillList, text, 3).filter((s) => skillText(s, false, skillsLive)), false, text);
  skillsOn = list; added.forEach((s) => say(C.y + "📘 Skill gelesen: " + s.name + C.x));
}
function skillTool(t) {
  const s = findSkill(skillList, t.id || t.skill);
  if (!s) return skillMissing(skillList, t.id || t.skill);
  skillsOn = addSkills(skillsOn, [s], true).list;
  say(C.y + "📘 Skill gelesen: " + s.name + C.x);
  return "✓ Skill „" + s.name + "“ geladen – er steht jetzt unter GELADENE SKILLS. Mach mit der Aufgabe weiter.";
}

// ---------- KI-Bilder, eigene Skills, Connector-Befehle: gemeinsame Regeln aus agentkit ----------
const kitRequire = createRequire(import.meta.url); kitRequire("./agentkit.cjs"); kitRequire("./musikkit.cjs");
Object.assign(gameEngine, { file: kitRequire.resolve("./gamekit.cjs"), film: kitRequire.resolve("./filmkit.cjs"), music: kitRequire.resolve("./musikkit.cjs"), site: kitRequire.resolve("./sitekit.cjs") });
const kitnode = kitRequire("./kitnode.cjs"), kit = globalThis.MythosKit;
let lastImage = ""; // zuletzt erstelltes Bild (Datei) – für „mach es dunkler“
const connCommands = () => kit.connectorCommands(mcp.status().filter((s) => s.status === "connected").map((s) => ({ name: s.name, tools: s.tools })), HELP.map(([c]) => c.split(" ")[0]));
/** /image und „mach mir ein Bild von …“: erstellt das Bild, speichert es im Ordner und nennt den Pfad. */
async function makeImage(wish, images, history, q) {
  if (wish.mode === "help") return console.log("Beschreib dein Bild, z. B. /image ein Drache über einer Burg. Ein Foto bearbeiten: Datei mit angeben (JPG) und dazuschreiben, was sich ändern soll.\n");
  const photoFile = wish.mode === "edit" && !images.length ? lastImage : "";
  let photo;
  if (wish.mode === "edit") {
    const img = images[0] || { media_type: /\.jpg$/i.test(photoFile) ? "image/jpeg" : "", data: photoFile && fs.existsSync(photoFile) ? fs.readFileSync(photoFile).toString("base64") : "" };
    const size = img.media_type === "image/jpeg" && img.data.length < 2.9e6 ? kitnode.jpegSize(Buffer.from(img.data, "base64")) : null;
    if (!size) return console.log(C.y + "Im Terminal kann ich nur JPG-Bilder bis 2 MB bearbeiten. PNG und größere Fotos gehen in Mythos Code, auf der Website und im iPhone." + C.x + "\n");
    photo = { data: "data:image/jpeg;base64," + img.data, width: size.width, height: size.height };
  }
  T0 = Date.now(); working = true; stopped = false; activity = wish.mode === "edit" ? "bearbeitet das Bild …" : "erstellt dein Bild …"; startTick();
  const recent = history.slice(-6).map((m) => (m.role === "user" ? "Nutzer: " : "Mythos: ") + String(m.content).replace(TOOL_BLOCK_RE, "").slice(0, 400)).join("\n");
  let written = "", text = "", note = "(Bild fehlgeschlagen.)"; const stop = new AbortController(), watch = setInterval(() => { if (stopped) stop.abort(); }, 200);
  try {
    altRoute = { system: "Gib nur den englischen Text aus." };
    written = (await Promise.race([once([{ role: "user", content: kit.imagePromptAsk(wish, recent) }]).catch(() => ""), new Promise((r) => setTimeout(() => r(""), 9000))])) || "";
    if (!written && ctl) ctl.abort();
  } finally { altRoute = null; }
  const prompt = kit.imagePromptFrom(written, wish), r = stopped ? { error: "aborted" } : await kit.createImage({ mode: wish.mode, prompt, width: wish.width, height: wish.height, photo }, { signal: stop.signal });
  clearInterval(watch); working = false; activity = ""; stopTick();
  if (r.image) {
    const ext = /webp/.test(r.image.mimeType) ? "webp" : /jpe?g/.test(r.image.mimeType) ? "jpg" : "png";
    lastImage = path.join(ROOT, "mythos-bild-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + "." + ext);
    fs.writeFileSync(lastImage, Buffer.from(r.image.data.replace(/^data:[^,]*,/, ""), "base64"));
    text = C.g + "✓ Bild gespeichert: " + lastImage + C.x; note = "(Bild-Werkzeug: Bild erstellt, gespeichert als " + path.basename(lastImage) + ". Prompt: " + prompt.slice(0, 600) + ")";
  } else if (stopped || r.error === "aborted") { text = C.r + "■ Gestoppt" + C.x; note = "(Vom Nutzer gestoppt.)"; }
  else { note = kit.imageError(r, wish.mode, prompt, wish.prompt).replace(/„\/pixelbild [^“]*“ schreiben, dann zeichne ich es selbst/, "sagen, dass ich es als SVG zeichnen soll"); text = C.y + note.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)") + C.x; }
  history.push({ role: "user", content: q }, { role: "assistant", content: note });
  console.log(text + "\n");
}
let lastSong = null;
/** /music und „mach mir einen Beat“: komponiert den Song auf diesem Rechner und speichert ihn als WAV. */
async function makeSong(wish, history, q) {
  if (wish.help) return console.log(kit.MUSIC_HELP.replace(/`/g, "") + "\n");
  const M = globalThis.MythosMusik, spec = M.spec(wish.prompt, { salt: String(Date.now()), from: wish.again ? lastSong : undefined }), song = M.create(spec);
  T0 = Date.now(); working = true; stopped = false; activity = "komponiert „" + spec.title + "“ …"; startTick();
  while (!song.done && !stopped) { song.run(44100); await new Promise((r) => setImmediate(r)); }
  working = false; activity = ""; stopTick();
  if (stopped) return console.log(C.r + "■ Gestoppt" + C.x + "\n");
  const file = path.join(ROOT, spec.title.replace(/[^\p{L}\p{N}]+/gu, "-") + "-" + spec.seed.toString(36) + ".wav"); fs.writeFileSync(file, M.wav(song)); lastSong = spec;
  const said = kit.musicSaid(spec); history.push({ role: "user", content: q }, { role: "assistant", content: said + " Gespeichert als " + path.basename(file) + "." });
  console.log(C.b + spec.title + C.x + " · " + spec.label + " · " + spec.bpm + " BPM · " + spec.keyName + "\n" + said + "\n" + C.g + "✓ Gespeichert: " + file + C.x + "\n");
}
/** Eigene Skills mit dem Konto abgleichen (ändert nur ~/.mythos/skills). */
async function syncSkills() {
  if (!cfg.key) return;
  const out = kitnode.syncOut(cfg.skillsSync);
  const r = await fetch(API.replace(/\/v1-messages.*$/, "") + "/remote", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(6000),
    body: JSON.stringify({ api_key: cfg.key, ...(out.entry ? { kind: "state_put", settings: { skills: out.entry } } : { kind: "state_get" }) }) }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  if (!r) return; // offline: nächstes Mal
  const next = kitnode.syncIn((r.settings || {}).skills || null, out.state).state;
  if (JSON.stringify(next) !== JSON.stringify(cfg.skillsSync)) { cfg.skillsSync = next; save(cfg); }
}
/** GitHub-Zugang: Der Token bleibt in der Konfigurationsdatei dieses Benutzers, das Modell sieht ihn nie. */
async function keepGithub(token) {
  try { const me = await ghApi("/user", token); cfg.github = token; save(cfg); console.log(C.g + "GitHub ist verbunden (" + me.login + ")." + C.x + C.d + " Schreib zum Beispiel: Klone name/repo und behebe den Fehler im Login." + C.x + "\n"); }
  catch (e) { console.log(C.r + "Der GitHub-Token ging nicht: " + e.message + C.x + "\n"); }
}
async function connectGithub(arg) {
  if (/^(?:abmelden|aus)$/i.test(arg)) { delete cfg.github; save(cfg); return console.log(C.d + "GitHub ist getrennt, der Token ist gelöscht." + C.x + "\n"); }
  const got = kit.takeToken(arg).token; if (got) return keepGithub(got);
  if (cfg.github && !/^(?:neu|login|anmelden)$/i.test(arg)) { const me = await ghApi("/user", cfg.github).catch((e) => ({ error: e.message })); if (me.login) return console.log(C.g + "Verbunden als " + me.login + C.x + C.d + " · neu anmelden: /github neu · trennen: /github aus" + C.x + "\n"); console.log(C.r + me.error + C.x); }
  const show = (m) => console.log(m.text + (m.code ? "\n\n  " + C.b + m.code + C.x + "\n  " + C.d + m.url + C.x : "") + "\n");
  const r = await ghLogin({ app: kit.GITHUB_APP, server: API.replace(/\/v1-messages.*$/, ""), say: show, open: (u) => openBrowser(u) });
  if (r.token) { cfg.github = r.token; save(cfg); return console.log(C.g + "GitHub ist verbunden (" + r.login + ")." + C.x + C.d + " Schreib zum Beispiel: Klone name/repo und behebe den Fehler im Login." + C.x + "\n"); }
  console.log(C.r + r.error + C.x + "\n" + C.d + "Oder mit Token: https://github.com/settings/personal-access-tokens/new\nRechte: Contents und Pull requests, Read and write. Danach: /github <token>" + C.x + "\n");
}
/** /skills [github <repo> | an|aus|löschen <name>] */
async function skillsCommand(arg) {
  const [, verb, rest] = /^(github|laden|an|aus|löschen|loeschen)\s+(.+)$/i.exec(arg) || (/github\.com|^[\w.-]+\/[\w.-]+/i.test(arg) ? [0, "github", arg] : []);
  if (verb && /github|laden/i.test(verb)) {
    console.log(C.d + "Sucht auf GitHub …" + C.x);
    const r = await kit.githubSkills(rest.trim());
    if (!r.skills.length) return console.log(C.y + (r.error || "Dort liegt kein Skill (SKILL.md).") + C.x + "\n");
    r.skills.forEach((s, i) => console.log("  " + C.c + String(i + 1).padStart(2) + C.x + "  " + s.name + C.d + "  " + s.description.slice(0, 90) + C.x));
    console.log(C.d + "Ein Skill ist eine Anleitung, der Mythos folgt. Lade nur, was du kennst." + C.x);
    const a = (await ask("Welche laden? (Nummern, „alle“ oder leer) ")).trim(); if (!a) return console.log("Nichts geladen.\n");
    const pick = /^alle?s?$/i.test(a) ? r.skills : r.skills.filter((_s, i) => a.split(/[^0-9]+/).map(Number).includes(i + 1));
    const e = pick.length ? kitnode.addSkills(pick) : "Keine gültige Nummer."; if (e) return console.log(C.y + e + C.x + "\n");
    await syncSkills(); return console.log(C.g + "✓ Geladen: " + pick.map((s) => s.name + " (/" + s.id + ")").join(", ") + C.x + "\n");
  }
  if (verb) {
    const s = kitnode.mySkills().find((x) => x.id === kit.slug(rest) || x.name.toLowerCase() === rest.trim().toLowerCase()); if (!s) return console.log("Diesen Skill gibt es nicht: " + rest + "\n");
    if (/^l/i.test(verb)) kitnode.removeSkill(s.id); else { if (/aus/i.test(verb)) s.on = false; else delete s.on; kitnode.writeSkill(s); }
    await syncSkills(); return console.log(C.g + "✓ " + s.name + (/^l/i.test(verb) ? " gelöscht" : /aus/i.test(verb) ? " ausgeschaltet" : " eingeschaltet") + C.x + "\n");
  }
  await syncSkills();
  const on = new Set(skillsOn.map((x) => x.id)), mine = kitnode.mySkills();
  console.log(C.d + "Mythos lädt sie von selbst, wenn eine Aufgabe sie braucht (● = gerade geladen)." + C.x);
  console.log(loadSkills(ROOT).filter((s) => s.source !== "eigene").map((s) => "  " + (on.has(s.id) ? "● " : "○ ") + C.c + s.name.padEnd(20) + C.x + s.when + (s.source ? C.d + " (" + s.source + ")" + C.x : "")).join("\n"));
  console.log("\n" + C.b + "Deine eigenen (auf allen Geräten)" + C.x + "\n" + (mine.length ? mine.map((s) => "  " + (s.on === false ? C.d + "aus " + C.x : "") + C.c + "/" + s.id + C.x + "  " + s.description).join("\n") : "  noch keine"));
  console.log(C.d + "\nAus GitHub laden: /skills github <name/repo> · /skills an|aus|löschen <name> · neu: /skill-neu <name>" + C.x + "\n");
}

// ---------- Connectoren (MCP) am Konto: dieselben wie auf Website, iPhone und in Mythos Code ----------
const nodeRequire = createRequire(import.meta.url);
const { McpManager, mcpPrompt, setAppAccount } = nodeRequire("./mcp.cjs");
const { createConnSync, connKey } = nodeRequire("./connsync.cjs");
const blender = nodeRequire("./blender.cjs"), localApps = { blender, bild3d: nodeRequire("./bild3d.cjs") };
const CONNECTORS = /*@@CLI_CONNECTORS@@*/[];
const connFile = (n) => path.join(os.homedir(), ".mythos-code-" + n + ".json");
const conn = createConnSync({
  configFile: () => connFile("mcp"), syncFile: () => connFile("mcp-sync"),
  readTokens: () => { try { return JSON.parse(fs.readFileSync(connFile("mcp-oauth"), "utf8")); } catch { return {}; } },
  writeTokens: (all) => { fs.writeFileSync(connFile("mcp-oauth"), JSON.stringify(all), { mode: 0o600 }); },
});
const mcp = new McpManager({ onChange: () => {}, store: conn.tokens, before: (c) => (c.catalog === "blender" ? blender.ensureRunning() : ""), prepare: blender.prepare, openExternal: (u) => { console.log(C.d + "  Falls sich nichts öffnet: " + u + C.x); openBrowser(u); } });
/** Name des verbundenen Connectors „Bild zu 3D“, "" wenn er noch fehlt. */
const form3d = () => (mcp.status().find((s) => s.local === "local:bild3d" && s.status === "connected") || { name: "" }).name;
const mcpExtra = () => ({ mcp: mcp.status().filter((s) => s.status === "connected").map((s) => ({ server: s.name, tools: s.tools.map((t) => t.name) })) });
let connError = null, connAt = 0;
/** Mit dem Konto abgleichen und verbinden. Ohne erreichbares Konto gelten die Connectoren von diesem Gerät. */
async function syncConnectors(force) {
  if (!cfg.key || (!force && Date.now() - connAt < 60000)) return;
  connAt = Date.now();
  const p = conn.sync(API.replace(/\/v1-messages.*$/, ""), cfg.key);
  setAppAccount(conn.account());
  connError = (await p).error;
  mcp.configure(conn.servers());
}
/** Wartet kurz, bis alle Connectoren geantwortet haben. */
async function mcpReady(ms) { const end = Date.now() + ms; while (Date.now() < end && mcp.status().some((s) => s.status === "connecting")) await new Promise((r) => setTimeout(r, 100)); }

const SITE = process.env.MYTHOS_SITE_URL || "__SITE__";
const VERSION = "__CLI_VERSION__";
const PKG = "__CLI_PKG__";

// ---------- Auto-Update über npm ----------
// Beim Start (höchstens alle 6 h) die neueste Version auf npm prüfen. Ist eine neuere da,
// wird sie mit `npm i -g` installiert und Mythos startet direkt neu – ohne Zutun des Users.
// Abschalten: MYTHOS_NO_UPDATE=1 oder --no-update. Manuell: `mythos update`.
const newer = (a, b) => { const p = (v) => String(v).split(/[.+-]/).slice(0, 3).map((n) => parseInt(n, 10) || 0); const [x, y] = [p(a), p(b)]; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
async function latestVersion() {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 2500);
  try { const r = await fetch("https://registry.npmjs.org/" + PKG + "/latest", { signal: ctl.signal }); return r.ok ? (await r.json()).version : null; }
  catch { return null; } finally { clearTimeout(t); }
}
function installLatest(ver) {
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  try { execFileSync(npm, ["install", "-g", PKG + "@" + ver, "--no-audit", "--no-fund", "--loglevel=error"], { stdio: "inherit", shell: process.platform === "win32" }); return true; }
  catch { return false; }
}
async function autoUpdate(force = false) {
  if (VERSION.startsWith("__") || process.env.MYTHOS_UPDATED) return;
  if (!force && (process.env.MYTHOS_NO_UPDATE || process.argv.includes("--no-update"))) return;
  const c = load();
  if (!force && c.updateCheckedAt && Date.now() - c.updateCheckedAt < 6 * 3600e3) return;
  const latest = await latestVersion();
  save(Object.assign(load(), { updateCheckedAt: Date.now() }));
  if (!latest || !newer(latest, VERSION)) { if (force) console.log(C.g + "  ✓ Mythos Code ist aktuell (" + VERSION + ")" + C.x); return; }
  console.log(C.m + "  ↑ Update " + VERSION + " → " + latest + " wird installiert…" + C.x);
  if (!installLatest(latest)) { console.log(C.y + "  Update fehlgeschlagen. Manuell: npm i -g " + PKG + "@latest" + C.x); return; }
  console.log(C.g + "  ✓ Aktualisiert auf " + latest + " – starte neu…\n" + C.x);
  rl.close();
  const child = spawn(process.platform === "win32" ? "mythos.cmd" : "mythos", process.argv.slice(2), { stdio: "inherit", shell: process.platform === "win32", env: Object.assign({}, process.env, { MYTHOS_UPDATED: "1" }) });
  child.on("exit", (code) => process.exit(code ?? 0));
  child.on("error", () => process.exit(0));
  await new Promise(() => {}); // hier nicht weiterlaufen – der neue Prozess übernimmt
}

// ---------- Startbildschirm im Claude-Code-Stil: Maskottchen „Myth“ links, Infos rechts ----------
// Matte Farben wie in App und Website, 24-Bit-Farbe wenn möglich.
const TRUE = process.env.COLORTERM === "truecolor" || process.env.COLORTERM === "24bit" || process.platform === "win32" || !!process.env.WT_SESSION;
const rgb = (r, g, b) => (TRUE ? `\x1b[38;2;${r};${g};${b}m` : "\x1b[35m");
const BASE_GRAD = [[150, 146, 136], [228, 225, 218]]; // matt: Graphit bis Knochenweiß
let GRAD = BASE_GRAD;
// Modell-Animationseffekte: Farben der CLI folgen dem zuletzt gewählten Modell (kontoweit, wie Website & App).
const hexRgb = (h) => { const n = parseInt(String(h).replace("#", ""), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
function applyFxCli() {
  const fx = cfg.fx || {};
  const fam = fx.on ? modelInfo(fx.model || cfg.model).fam : null;
  GRAD = fam && fam.theme ? [hexRgb(fam.theme.a), hexRgb(fam.theme.b), hexRgb(fam.theme.a)] : BASE_GRAD;
}
async function pullFxCli() {
  if (!cfg.key) return applyFxCli();
  try { const j = await authPost({ action: "prefs", api_key: cfg.key }); if (j && j.fx && (j.fx.at || 0) > ((cfg.fx || {}).at || 0)) { cfg.fx = j.fx; save(cfg); } } catch { /* offline */ }
  applyFxCli();
}
async function pushFxCli(change) {
  cfg.fx = Object.assign({ on: false, model: "" }, cfg.fx, change, { at: Date.now() }); save(cfg); applyFxCli();
  if (cfg.key) try { await authPost({ action: "prefs", api_key: cfg.key, set: { on: cfg.fx.on, model: cfg.fx.model } }); } catch { /* offline */ }
}
/** Kurze Live-Animation beim Modellwechsel: Funken/Blitz/Glut in den Modellfarben. */
async function selectFxCli(fam) {
  if (!process.stdout.isTTY || !fam || !fam.theme) return;
  const a = hexRgb(fam.theme.a), b = hexRgb(fam.theme.b);
  const glyph = { sparks: "✦✧·", lightning: "⚡╱╲", ember: "•◦∙", orbit: "◜◝◞◟", ripple: "○◌◯" }[fam.theme.fx] || "✦·";
  const W = Math.min(46, (process.stdout.columns || 60) - 4);
  for (let fr = 0; fr < 14; fr++) {
    let line = "";
    for (let i = 0; i < W; i++) {
      const t = (i / W + fr / 14) % 1, mix = a.map((v, k) => Math.round(v + (b[k] - v) * t));
      const lit = Math.abs(i - fr * (W / 13)) < 3 || Math.random() < 0.08;
      line += rgb(...mix) + (lit ? glyph[(i + fr) % glyph.length] : " ");
    }
    process.stdout.write("\r\x1b[K  " + line + C.x);
    await new Promise((r) => setTimeout(r, 45));
  }
  process.stdout.write("\r\x1b[K");
}
const grad = (t) => { const x = Math.max(0, Math.min(1, t)) * (GRAD.length - 1), i = Math.min(GRAD.length - 2, Math.floor(x)), f = x - i; const [a, b] = [GRAD[i], GRAD[i + 1]]; return rgb(...a.map((v, k) => Math.round(v + (b[k] - v) * f))); };
// Die Mythos-Blüte in Punktschrift – 11 Zeichen breit, 5 Zeilen
const MASCOT = ["⠀⠀⠀⢀⣀⣶⣄⡀⠀⠀⠀", "⠀⠀⢤⣜⢿⣿⡿⣣⣤⠀⠀", "⠀⠶⣿⣿⡷⣉⢾⣿⣿⡶⠀", "⠀⠀⠚⢫⣾⣿⣷⡝⠛⠀⠀", "⠀⠀⠀⠈⠉⠿⠋⠁⠀⠀⠀"];
const paintMascot = (line, row) => [...line].map((ch, i) => (ch === " " ? ch : grad((i + row) / 13) + ch)).join("") + C.x;
const modelLabel = () => modelInfo(cfg.model).full;
function banner(info) {
  const tips = ["/hilfe zeigt alle Befehle", "Dateien mit @name anhängen", "Bilder einfach ins Terminal ziehen", "/goal <ziel> – Mythos bleibt dran, bis es fertig ist", "/modell wechselt das Modell"];
  const right = [
    C.b + "Mythos Code" + C.x + C.d + " v" + VERSION + C.x,
    C.d + modelLabel() + " · " + (cfg.name ? cfg.name : "Mythoscraft") + C.x,
    C.d + info.dir + C.x,
  ];
  const top = Math.floor((MASCOT.length - right.length) / 2);
  console.log("");
  MASCOT.forEach((m, i) => console.log(" " + paintMascot(m, i) + "   " + (right[i - top] || "")));
  console.log("");
  console.log(" " + grad(0.15) + "✦" + C.x + " " + C.d + tips[Math.floor(Math.random() * tips.length)] + (info.extra ? " · " + info.extra : "") + C.x + "\n");
}
// Eingabe wie bei Claude Code: Hinweis links + Modell rechts, Linie, dann „❯“.
// (Unter der Eingabe zeichnen geht nicht – readline löscht beim Tippen alles unterhalb.)
async function framedAsk(goal) {
  const w = Math.max(30, (process.stdout.columns || 80) - 1);
  const leftTxt = autoYes ? "▸▸ Vollzugriff an" : "? fragt vor Befehlen · /hilfe";
  const left = autoYes ? rgb(250, 204, 21) + leftTxt + C.x : C.d + leftTxt + C.x;
  const rightTxt = "● " + modelLabel() + " · /modell";
  const gap = Math.max(1, w - leftTxt.length - rightTxt.length);
  process.stdout.write("\n" + left + " ".repeat(gap) + C.d + rightTxt + C.x + "\n" + C.d + "─".repeat(w) + C.x + "\n");
  return ask((goal ? "🎯 " : "") + C.b + "❯ " + C.x);
}
const FN = process.env.MYTHOS_FN_URL || API.replace(/\/v1-messages$/, "");
const authPost = async (body) => (await fetch(FN + "/cli-auth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();

function openBrowser(url) {
  const cmd = process.platform === "win32" ? `start "" "${url}"` : process.platform === "darwin" ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

async function loginWithKey() {
  const k = (await ask("API-Key (sk-ant-mythos-...): ")).trim();
  if (!k.startsWith("sk-ant-mythos-")) { console.log(C.r + "Ungültiger Key." + C.x); process.exit(1); }
  // Auch beim Anmelden per Schlüssel: Die CLI gibt es nur mit Pro.
  let u = null; try { u = await authPost({ action: "usage", api_key: k }); } catch { /* unten */ }
  if (!u || u.error) { console.log(C.r + "Schlüssel ungültig oder Server nicht erreichbar." + C.x); process.exit(1); }
  if (!u.admin && u.tier !== "pro") { console.log(C.r + "Die CLI gibt es mit Mythos Pro – dein Konto hat kein Pro." + C.x); process.exit(1); }
  cfg.key = k; save(cfg); console.log(C.g + "✓ Angemeldet" + C.x);
}

// Anmeldung über die Website: Browser öffnet sich, dort auf "Authentifizieren" klicken.
async function login() {
  if (process.argv.includes("--key")) return loginWithKey();
  let s;
  try { s = await authPost({ action: "start", client: "cli" }); } catch { s = null; }
  if (!s?.code) { console.log(C.r + "Anmeldung gerade nicht möglich – versuch es gleich nochmal." + C.x); process.exit(1); }
  const url = s.url || (SITE + "/cli-auth?code=" + s.code);
  console.log(C.c + "\n  Anmeldung mit MythosAI" + C.x);
  console.log("  Dein Browser öffnet sich. Klicke dort auf " + C.b + "Authentifizieren" + C.x + ".");
  console.log(C.d + "  Code: " + s.code + "  ·  Falls sich nichts öffnet: " + url + C.x + "\n");
  openBrowser(url);
  const until = Date.now() + 15 * 60e3;
  process.stdout.write(C.d + "  Warte auf Bestätigung…" + C.x);
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 2000));
    let p; try { p = await authPost({ action: "poll", code: s.code, poll_secret: s.poll_secret }); } catch { continue; }
    if (p.status === "ok") { cfg.key = p.api_key; cfg.name = p.name; save(cfg); clearLine(); console.log(C.g + "  ✓ Angemeldet als " + p.name + C.x + "\n"); return; }
    if (p.status === "expired") break;
  }
  clearLine(); console.log(C.r + "  Anmeldung abgelaufen – starte nochmal mit: mythos login" + C.x); process.exit(1);
}

const fmt = (ms) => { const s = Math.floor(ms / 1000); return (s >= 60 ? Math.floor(s / 60) + "m " : "") + (s % 60) + "s"; };

// Live-Timer: läuft während der ganzen Aufgabe, pausiert für Ausgaben und Rückfragen.
let T0 = 0, tick = null, activity = "";
const clearLine = () => process.stdout.write("\r\x1b[K");
// Zeigt live, was Mythos gerade tut (z. B. „✍ schreibt src/main.js · 12 KB“) – auf Terminalbreite gekürzt.
const SPIN = ["✦", "✧", "✶", "✷", "✸", "✹", "✸", "✷", "✶", "✧"];
let spinI = 0;
const tickLine = () => {
  const what = activity ? activity.charAt(0).toUpperCase() + activity.slice(1) : "Arbeitet…";
  const s = what + " (" + fmt(Date.now() - T0) + " · Strg+C zum Stoppen)";
  const w = (process.stdout.columns || 100) - 4;
  return s.length > w ? s.slice(0, w - 1) + "…" : s;
};
const startTick = () => { if (tick || !working) return; tick = setInterval(() => { spinI = (spinI + 1) % SPIN.length; process.stdout.write("\r\x1b[K" + grad((spinI % 5) / 4) + SPIN[spinI] + C.x + " " + rgb(203, 213, 225) + tickLine() + C.x); }, 120); };
const stopTick = () => { if (tick) { clearInterval(tick); tick = null; } clearLine(); };
let adN = 0, adTier = null, adAdminDay = "";
async function maybeAd() {
  try {
    if (adTier == null) { const j = await (await fetch(API.replace(/\/v1-messages.*$/, "") + "/cli-auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "usage", api_key: cfg.key }) })).json(); adTier = j.admin ? "admin" : (j.tier || "free"); }
    let due = false; const today = new Date().toDateString();
    if (adTier === "admin") { due = adAdminDay !== today; adAdminDay = today; }
    else { const every = adTier === "free" ? 4 : adTier === "light" ? 10 : 0; due = every > 0 && (++adN % every === 0); }
    if (due) {
      const fnBase = API.replace(/\/v1-messages.*$/, "");
      let ads = []; try { ads = (await (await fetch(fnBase + "/ad-review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "list" }) })).json()).ads || []; } catch {}
      const pool = [{ house: true, weight: 3 }].concat(ads); let r = Math.random() * pool.reduce((t, a) => t + Math.max(1, a.weight), 0); let ad = pool[0];
      for (const a of pool) { r -= Math.max(1, a.weight); if (r <= 0) { ad = a; break; } }
      if (!ad.house) { console.log("\x1b[2m📣 Werbung\x1b[0m  \x1b[1m" + ad.product + "\x1b[0m – " + ad.ad_text + ": " + ad.link + "\n\x1b[2m   Buche deine eigene Werbung: __SITE__/werbung\x1b[0m\n"); return; }
    }
    if (due) console.log("\x1b[2m📣 Werbung\x1b[0m  \x1b[1m@at\x1b[0m – dein Feed voller Vibes: https://at-feed-vibes.lovable.app/\n\x1b[2m   Buche deine eigene Werbung: __SITE__/werbung\x1b[0m\n");
  } catch {}
}
const noEmoji = (s) => String(s == null ? "" : s).replace(/\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}]*\s?/gu, "");
const say = (s) => { const was = !!tick; stopTick(); console.log(noEmoji(s)); if (was) startTick(); };

// ---------- Stoppen mit Strg+C ----------
let working = false, stopped = false, ctl = null, child = null;
function killChild() {
  if (!child) return;
  try { if (process.platform === "win32") exec("taskkill /pid " + child.pid + " /T /F"); else child.kill("SIGTERM"); } catch {}
}
rl.on("SIGINT", () => {
  if (!working) { console.log(); rl.close(); process.exit(0); }
  if (stopped) return;
  stopped = true; killChild(); if (ctl) ctl.abort();
  say(C.r + "■ Wird gestoppt…" + C.x);
});

// ---------- Markdown im Terminal ----------
function mdLine(line, st) {
  if (/^\s*```/.test(line)) { st.code = !st.code; return C.d + (st.code ? "┌─ " + line.trim().slice(3) : "└─") + C.x; }
  if (st.code) return C.c + "│ " + line + C.x;
  // Markdown-Tabellen: Trennzeile als Linie, Zellen als ausgerichtete Spalten.
  if (/^\s*\|.*\|\s*$/.test(line)) {
    if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) return C.d + "  " + "─".repeat(52) + C.x;
    const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim().replace(/\*\*(.+?)\*\*/g, "$1"));
    return "  " + cells.map((c, i) => (i === 0 ? c.padEnd(22) : c.padStart(9))).join(" ");
  }
  const h = line.match(/^(#{1,6})\s+(.*)/);
  if (h) return C.b + C.m + h[2] + C.x;
  return line
    .replace(/^(\s*)[-*]\s+/, "$1• ")
    .replace(/\*\*(.+?)\*\*/g, C.b + "$1" + C.x)
    .replace(/`([^`]+)`/g, C.c + "$1" + C.x)
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1 " + C.d + "($2)" + C.x);
}

// Antwort live mitlesen: fertige Zeilen sofort formatiert ausgeben, <tool>-Blöcke ausblenden.
function streamPrinter() {
  let printed = 0, buf = "", started = false;
  const st = { code: false };
  const line = (l) => {
    stopTick();
    if (!started) { if (!l.trim()) { startTick(); return; } started = true; process.stdout.write(C.b + "Mythos: " + C.x); }
    console.log(mdLine(l, st));
    startTick();
  };
  return {
    push(full) {
      let vis = full;
      const k = vis.search(/<tool(?:_call|_use)?[\s>]/i);
      if (k >= 0) vis = vis.slice(0, k);
      else { const p = vis.match(/<(?:t(?:o(?:o(?:l(?:_(?:c(?:a(?:l(?:l)?)?)?|u(?:s(?:e)?)?)?)?)?)?)?)?$/i); if (p) vis = vis.slice(0, p.index); }
      if (vis.length <= printed) return;
      buf += vis.slice(printed); printed = vis.length;
      let i; while ((i = buf.indexOf("\n")) !== -1) { line(buf.slice(0, i)); buf = buf.slice(i + 1); }
    },
    end() { if (buf.trim()) line(buf); buf = ""; if (started) { stopTick(); console.log(); startTick(); } },
  };
}

// Sichtbare Gedanken (wie bei base44): laufen gedimmt Wort für Wort, bevor die eigentliche Antwort beginnt.
function thinkPrinter() {
  let printed = 0, started = false, ended = false;
  return {
    push(full) {
      if (ended) return;
      if (!started) { stopTick(); process.stdout.write(C.d + "💭 "); started = true; }
      if (full.length <= printed) return;
      process.stdout.write(full.slice(printed)); printed = full.length;
    },
    end() { if (ended) return; ended = true; if (started) process.stdout.write(C.x + "\n"); startTick(); },
  };
}

// ---------- Modell ----------
// Verlauf kürzen, damit lange Aufgaben nicht an zu großem Kontext scheitern. level 0 = mild, 2 = stark.
const shorten = (s, max) => s.length <= max ? s : s.slice(0, Math.floor(max * 0.7)) + "\n…[gekürzt]…\n" + s.slice(s.length - Math.floor(max * 0.3));
const withImages = (m, content) => m.images && m.images.length
  ? { role: m.role, content: [{ type: "text", text: content }].concat(m.images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.media_type, data: i.data } }))) }
  : { role: m.role, content };
function compact(history, level) {
  return compactCodingHistory(history, level).map((m) => withImages(m, m.content));
}

let tokens = { in: 0, out: 0 };
let currentTaskId = null;
let altRoute = null; // { system } solange eine zweite Meinung geholt wird
async function secondOpinion(history, lastResult) {
  try {
    say(C.d + "🧠 Zweite Meinung von einem anderen Modell …" + C.x);
    const tail = history.slice(-8).concat([{ role: "user", content: String(lastResult || "").slice(-3000) }]).map((m) => (m.role === "user" ? "WERKZEUG/NUTZER: " : "AGENT: ") + String(typeof m.content === "string" ? m.content : "").slice(0, 2500)).join("\n\n");
    altRoute = { system: "Du bist ein erfahrener Senior-Entwickler und hilfst einem Kollegen, der feststeckt. Du nutzt keine Werkzeuge, du analysierst nur." };
    const out = await once([{ role: "user", content: "Ein Coding-Agent steckt fest (mehrere Fehlschläge in Folge). Hier die letzten Schritte:\n\n" + tail + "\n\nAnalysiere: 1) Was ist die WAHRE Ursache (zitiere die entscheidende Fehlermeldung)? 2) Welche falsche Annahme macht der Agent? 3) Der konkrete nächste Schritt (Datei/Stelle, Änderung oder Befehl). Kurz, höchstens 12 Zeilen, keine Werkzeug-Blöcke." }], () => {}, () => {});
    const t = String(out || "").replace(TOOL_BLOCK_RE, "").trim();
    return t ? "\n\nZWEITE MEINUNG eines anderen Modells (prüfe sie kritisch am Code, dann handle danach):\n" + t.slice(0, 2500) : "";
  } catch { return ""; } finally { altRoute = null; }
}
const projectFiles = (dir) => {
  const out = [], walk = (d, deep) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { if (out.length >= 120 || /^(?:node_modules|\.git|\.venv|venv|__pycache__|dist|build)$/.test(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) { if (deep < 5) walk(p, deep + 1); } else out.push(p); } };
  try { walk(dir || ".", 0); } catch { /* Ordner nicht lesbar */ }
  return out;
};
/** Abnahme durch einen frischen Durchgang (anderes Modell, sieht nur Auftrag, Dateien und echte Ergebnisse). */
async function audit(history, tracker, answer, open, proof) {
  try {
    const wish = (goal ? "ZIEL: " + goal + "\n\n" : "") + kit.auditWish(history);
    say(C.d + "☑ Prüft jeden Punkt deines Auftrags …" + C.x);
    const files = tracker.files().map((p) => { try { return { path: p, text: fs.readFileSync(path.resolve(ROOT, p), "utf8") }; } catch { return null; } }).filter(Boolean);
    const list = projectFiles(tracker.projectDir());
    const shot = (system, text, i) => kit.oneShot(API, { method: "POST", headers: { "content-type": "application/json", "x-api-key": cfg.key, "anthropic-version": "2023-06-01", "x-mythos-client": "cli" } },
      { model: normModelId(cfg.model), effort: "high", route: i % 2 ? "alt" : undefined, task_id: currentTaskId, max_tokens: 32000, system, messages: [{ role: "user", content: text }] }, { wait: 15000, signal: AbortSignal.timeout(240000), usage: (u) => { tokens.in += u.input_tokens || 0; tokens.out += u.output_tokens || 0; } });
    // Erst unabhängige Prüffälle aus dem Auftrag, wirklich ausgeführt – dann das Urteil. Spätere Runden nehmen dieselben Fälle.
    if (!proof.calls) {
      proof.calls = await kit.proofCalls({ wish, files, list, dir: tracker.projectDir(), ask: shot }).catch(() => []);
    }
    const got = [];
    for (const t of proof.calls) {
      if (stopped) return null;
      const r = t.module ? await kit.contest({ call: t, write: proof.calls.find((w) => w.name === "write" && w.path === t.test), wish, files, model: cfg.model, ask: shot, stopped: () => stopped, say: (x) => say(C.b + "Mythos: " + C.x + x), tool: async (q) => { const a = await (q.name === "versuche" ? devTool(q, ROOT, {}) : runTool(q)); return typeof a === "string" ? a : a.text || a.result || ""; } }) : await runTool(t); if (t.name !== "write") got.push("[" + t.name + "] " + (t.cmd || t.url || t.path) + (t.steps ? " " + JSON.stringify(t.steps).slice(0, 500) : "") + "\n" + String(typeof r === "string" ? r : r.text).slice(0, 5000));
    }
    proof.text = got.join("\n\n");
    altRoute = { system: kit.AUDIT_SYSTEM };
    return kit.auditRead(await once([{ role: "user", content: kit.auditAsk({ wish, answer, files, evidence: tracker.evidence(), open, list, proof: proof.text }) }], () => {}, () => {}));
  } catch { return null; } finally { altRoute = null; }
}
async function once(messages, onText, onThink) {
  // Kommt 90 s kein erstes Wort oder stockt eine laufende Antwort 30 s, geht es an derselben Stelle mit einer neuen Anfrage weiter.
  const c = ctl = new AbortController(); let to = 0, out = "", ended = false; const alive = (ms) => { clearTimeout(to); to = setTimeout(() => c.abort(), ms); }; alive(90000);
  const system = altRoute ? altRoute.system : SYSTEM();
  try {
    // Kein Wort nach 15 s: dieselbe Frage zusätzlich auf dem anderen Weg, die erste mit Text gewinnt.
    const r = await kit.openStream(API, { method: "POST", headers: { "content-type": "application/json", "x-api-key": cfg.key, "anthropic-version": "2023-06-01", "x-mythos-client": "cli" } },
      { skills: skillsLive || undefined, model: normModelId(cfg.model), effort: ({ instant: "low", low: "low", normal: "normal", high: "high" })[modelInfo(cfg.model).eff.id] || "max", route: altRoute ? "alt" : undefined, task_id: currentTaskId, max_tokens: ({ instant: 2000, low: 4000, normal: 8000, high: 16000, ultra: 24000, ultracode: 28000 })[modelInfo(cfg.model).eff.id] || 32000, system, messages: kit.lastTurn(messages, { form3d: form3d() }), stream: true }, { wait: 15000, signal: c.signal, onLight });
    if (!r.ok) { const j = await r.json().catch(() => ({})); const e = new Error(j?.error?.message || ("HTTP " + r.status)); e.status = r.status; throw e; }
    const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = "", think = "", measured = null;
    let looped = false;
    while (!looped) {
      const { done, value } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith("data:")) continue;
        let p; try { p = JSON.parse(line.slice(5)); } catch { continue; }
        if (p.type === "error") { const e = new Error(p.error?.message || "Überlastet"); e.status = 529; throw e; }
        if (p.type === "mythos_task") currentTaskId = p.task_id;
        if (p.type === "message_stop") ended = true;
        if (p.type === "message_delta" && p.usage) measured = p.usage;
        if (p.delta?.text) {
          alive(30000); // Nur echter Text zählt, Lebenszeichen schickt der Server auch, wenn nichts mehr kommt.
          out += p.delta.text;
          const f = altRoute || out.length > 7000 ? "" : kit.rewriteOf(out, messages);
          if (f && !rewriteTold.has(f)) { rewriteTold.add(f); const e = new Error("Schreibt neu"); e.rewrite = f; reader.cancel().catch(() => {}); throw e; }
          // Das Modell hängt in einer Schleife: sofort aufhören und mit dem brauchbaren Teil weiterarbeiten.
          const good = kit.runaway(out); if (good != null) { out = good; ended = looped = true; reader.cancel().catch(() => {}); break; }
          if (onText) onText(out);
        }
      }
    }
    if (!out.trim()) throw new Error("Leere Antwort");
    if (measured?.measured) { tokens.in += measured.input_tokens || 0; tokens.out += measured.output_tokens || 0; }
    else tokens.unknown = (tokens.unknown || 0) + 1;
    if (!ended || kit.cutOff(out)) throw new Error("Antwort unterbrochen");
    return out;
  } catch (e) { if (out.trim() && !e.rewrite) e.partial = out; throw e; }
  finally { clearTimeout(to); }
}

let lightTold = false;
const onLight = (on) => { const t = kit.lightNote(modelInfo(cfg.model).fam.name, on, lightTold); lightTold = on; if (t) say(C.b + "Mythos: " + C.x + t); };
const rewriteTold = new Set(); // Dateien, bei denen in dieser Aufgabe schon „nicht neu schreiben“ gesagt wurde
async function call(history, onText, onThink) {
  // Eine Aufgabe gibt nie von selbst auf: warten und an derselben Stelle weiterschreiben (Strg+C stoppt).
  const pause = async (ms) => { const end = Date.now() + ms; while (!stopped && Date.now() < end) await new Promise((r) => setTimeout(r, 250)); };
  let got = "", joins = 0; const extra = [];
  for (let a = 0; ; a++) {
    if (stopped) throw new Error("Gestoppt");
    try {
      const msgs = compact(history, Math.min(2, Math.floor(a / 2))).concat(extra);
      const r = await once(got ? msgs.concat([{ role: "assistant", content: got }, { role: "user", content: kit.CONTINUE }]) : msgs, (t) => { if (onText) onText(got ? kit.joinCut(got, t) : t); }, onThink);
      return got ? kit.joinCut(got, r) : r;
    } catch (e) {
      if (stopped) throw e;
      if (e.rewrite) { extra.push({ role: "assistant", content: "Ich schreibe " + e.rewrite + " neu …" }, { role: "user", content: kit.rewriteFix(e.rewrite) }); got = ""; a = -1; continue; }
      if (e.partial && (e.partial.length > 200 || got)) {
        const next = kit.joinCut(got, e.partial), grew = next.length > got.length + 40; got = next;
        if (!kit.cutOff(got) || ++joins > 8) return got;
        if (grew) { a = 0; continue; }
      }
      if (e.status === 401) throw new Error("Anmeldung ungültig – bitte neu anmelden: mythos login");
      if (e.status === 403 || /mit Mythos Pro/i.test(e.message)) { const pe = new Error(e.message || "Die CLI gibt es mit Mythos Pro."); pe.limit = true; throw pe; }
      // Token-Limit: neue Aufgaben klar ablehnen, laufende warten und machen von selbst weiter.
      if (/Limit ist erreicht|Daily limit/i.test(e.message) && skillSteps > 0) { activity = "Limit erreicht – geht von selbst weiter, sobald es wieder frei ist"; await pause(300000); activity = "denkt nach…"; continue; }
      if (/Daily limit/i.test(e.message)) throw new Error("Tageslimit erreicht – mit Pro unbegrenzt.");
      if (/Limit ist erreicht/i.test(e.message)) { const le = new Error("Limit erreicht – " + e.message); le.limit = true; throw le; }
      // Konfigurationsproblem (Guthaben leer, kein Ausweich-Schlüssel) statt normaler Überlastung -> nicht sinnlos wiederholen.
      if (/nicht konfiguriert/i.test(e.message) && a > 3) throw e;
      if (a > 1) activity = "Gerade nicht erreichbar – geht gleich weiter";
      await pause(Math.min(60000, 2000 * (a + 1))); activity = "denkt nach…";
    }
  }
}

// ---------- Werkzeuge ----------
function diffText(d) {
  const shown = d.lines.slice(0, 80).map(([op, l]) =>
    op === "+" ? C.g + "  + " + l + C.x : op === "-" ? C.r + "  - " + l + C.x : op === "@" ? C.d + "  " + l + C.x : C.d + "    " + l + C.x);
  if (d.lines.length > 80) shown.push(C.d + "  … (" + (d.lines.length - 80) + " weitere Zeilen)" + C.x);
  return shown.join("\n");
}

// Befehl ausführen und die Ausgabe live im Terminal zeigen.
function runLive(cmd) {
  stopTick();
  return new Promise((res) => {
    let out = "";
    child = spawn(cmd, { shell: true, cwd: ROOT, env: process.env });
    const on = (decode) => (d) => { const s = decode(d); out += s; if (out.length > 200000) out = out.slice(-100000); process.stdout.write(C.d + s + C.x); };
    child.stdout.on("data", on(outputDecoder())); child.stderr.on("data", on(outputDecoder()));
    const to = setTimeout(() => { out += "\n[Nach 10 Minuten abgebrochen]"; killChild(); }, 600000);
    child.on("error", (e) => { out += "\nFEHLER: " + e.message; });
    child.on("close", (code) => {
      clearTimeout(to); child = null;
      if (out && !out.endsWith("\n")) process.stdout.write("\n");
      startTick();
      res(clipOutput(out + (code ? "\nExit: " + code : ""), 12000) || "(keine Ausgabe)");
    });
  });
}

// start/logs/stop/serve/verify/check – check zusätzlich mit echtem Browser (Chrome/Edge headless), falls installiert.
async function cliDevTool(t) {
  stopTick();
  const live = t.name === "start" || t.name === "verify" ? (s) => process.stdout.write(C.d + s + C.x) : null;
  const r = await devTool(t, ROOT, { github: t.name === "github" ? cfg.github || "" : "", onChunk: live, track: (p) => { child = p; } });
  child = null;
  let text = r.result, image = null, images = null;
  if (t.name === "check" && wantsRender(r)) {
    say(C.d + "   🌐 Browser-Test (spielt Spiele auch durch) …" + C.x);
    // Erst mit DevTools-Protokoll (klickt, drückt Tasten, Screenshots im Spiel), sonst einfacher Headless-Lauf.
    const h = (await cdpRender(r.url, { keys: t.keys, steps: t.steps }).catch(() => null)) || (await headlessRender(r.url).catch(() => null));
    if (h && h.ok) {
      text = checkReport(r.url, r.http, renderVerdict(h)); image = h.image;
      const extra = h.play && h.play.shots ? h.play.shots.map((s) => s.image).filter(Boolean) : [];
      if (extra.length) images = [h.image].concat(extra).filter(Boolean).slice(0, 5);
    }
    else text = checkReport(r.url, r.http, null, "ℹ Kein Chrome/Edge gefunden – nur HTTP-Prüfung (Pfad mit MYTHOS_CHROME setzen).");
  }
  startTick();
  const show = text.split("\n").filter((l) => /^[✓✗⚠ℹ]|^ERGEBNIS|^Prüfbericht|^Seitenprüfung|^Läuft|^Befehl|^FEHLER/.test(l)).slice(0, 14);
  say(show.map((l) => (/✗|FEHLER/.test(l) ? C.r : /✓/.test(l) ? C.g : C.d) + "   " + l + C.x).join("\n"));
  return image ? { text, image, images } : text;
}

// Mythos Cloud: Backend + KI-Gateway für die gebaute App verbinden und mythos-cloud.js anlegen.
async function cloudConnect(t) {
  try {
    const r = await fetch(FN + "/app-cloud", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "connect", api_key: cfg.key, name: String(t.app || path.basename(ROOT)) }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.client_js) return "FEHLER: Mythos Cloud: " + (j.error || "HTTP " + r.status);
    const res = fileTool({ name: "write", path: (t.path = t.path || j.file), content: j.client_js }, ROOT);
    say(C.g + "   ☁ Mythos Cloud verbunden (" + j.app + ")" + C.x);
    return res.result + "\n\n" + j.guide;
  } catch (e) { return "FEHLER: Mythos Cloud nicht erreichbar: " + e.message; }
}

async function runTool(t) {
  if (t.name === "todo") {
    const items = normalizeTodos(t);
    if (!items.length) return 'FEHLER: "items" fehlt – sende die komplette Liste.';
    const done = items.filter((x) => x.done).length;
    say(C.c + C.b + "📋 Aufgabenliste " + done + "/" + items.length + C.x + "\n" + items.map((x) => (x.done ? C.g + "  ☑ " + C.d : "  ☐ ") + x.text + C.x).join("\n"));
    return todoSummary(items);
  }
  if (t.name === "skill") return skillTool(t);
  // Server & Watcher enden nie → automatisch im Hintergrund starten, statt die Aufgabe zu blockieren.
  if (t.name === "run" && looksLikeServer(t.cmd)) { say(C.d + "↪ " + t.cmd + " läuft dauerhaft – wird im Hintergrund gestartet" + C.x); t = { name: "start", cmd: t.cmd }; }
  const label = t.name === "run" ? "run " + t.cmd
    : t.name === "start" ? "start (Hintergrund) " + t.cmd
    : t.name === "serve" ? "serve " + (t.path || ".")
    : t.name === "check" ? "check " + (t.url || t.path || "")
    : t.name === "github" ? "github " + (t.do || "clone") + " " + (t.repo || t.message || t.path || "")
    : t.name === "verify" ? "verify (Build, Typecheck, Tests …)"
    : t.name === "logs" || t.name === "stop" ? t.name + " " + (t.id || "")
    : t.name === "glob" ? "glob " + (t.pattern || "*")
    : t.name === "search" ? "search /" + t.pattern + "/" + (t.glob ? " " + t.glob : "")
    : t.name === "write" ? "write " + t.path + " (" + String(t.content || "").length + " Zeichen)"
    : t.name === "websearch" ? "websearch " + t.query
    : t.name === "fetch" ? "fetch " + t.url
    : t.name === "cloud" ? "cloud verbinden: " + (t.app || "App")
    : t.name === "mcp" ? t.server + " / " + t.tool
    : t.name === "image" ? "bild: " + String(t.prompt || "").slice(0, 120)
    : t.name + " " + (t.path || "");
  say(C.y + "⚙  " + label + C.x);
  // Sicherheitsnetz: gefährliche Befehle fragen immer nach (auch mit --yes) und werden bei /goal blockiert.
  const why = t.name === "run" || t.name === "start" ? dangerCheck(t.cmd) : null;
  if (why) {
    say(C.r + "🛡 Sicherheitsnetz: dieser Befehl " + why + "." + C.x);
    if (goal) return "BLOCKIERT vom Sicherheitsnetz: Der Befehl " + why + ". Der Nutzer ist nicht da und kann das nicht bestätigen – finde einen sichereren Weg ohne diesen Befehl.";
    stopTick();
    const a = (await ask(C.r + "   Wirklich ausführen? [j/N] " + C.x)).trim().toLowerCase();
    startTick();
    if (a !== "j" && a !== "y") return "Vom Nutzer abgelehnt (Sicherheitsnetz). Finde einen sichereren Weg.";
  }
  if ((["run", "start", "verify", "write", "edit", "cloud", "mcp", "image"].includes(t.name) || t.name === "github" && /^(?:clone|push|pull|pr)$/.test(t.do || "clone")) && !autoYes && !why) {
    stopTick();
    const a = (await ask(C.d + "   Erlauben? [j/N/a=immer] " + C.x)).trim().toLowerCase();
    startTick();
    if (a === "a") autoYes = true; else if (a !== "j" && a !== "y") return "Vom Nutzer abgelehnt.";
  }
  if (t.name === "run") return runLive(t.cmd);
  if (t.name === "mcp") {
    const r = await mcp.call(t.server, t.tool, t.args || {}, t.pics && ((a) => kit.fillArgs(a, t.pics)));
    say((r.error ? C.r : C.d) + "   " + r.output.replace(/\s+/g, " ").slice(0, 160) + C.x);
    return r.images && r.images.length ? { text: r.output.slice(0, 30000), image: r.images[0], images: r.images, shotNote: true } : r.output.slice(0, 30000);
  }
  if (t.name === "cloud") return cloudConnect(t);
  if (t.name === "image") {
    if (!t.path) t = { ...t, path: "mythos-bild-" + Date.now() + ".png" };
    const r = await kitnode.imageTool(t, { root: ROOT, inside: insideRoot });
    if (r.saved) { lastImage = path.resolve(ROOT, r.saved); goalSeen.image = true; say(C.g + "   ✓ " + r.saved + C.x); }
    return r.result.replace(", der Nutzer sieht es schon im Chat", "");
  }
  if (t.name === "publish") {
    const b = bundleSite(process.cwd(), t.path || ".");
    if (b.error) return "FEHLER: " + b.error;
    const key = cfg.key;
    const slug = String(t.slug || require("path").basename(require("path").resolve(t.path || ".")) || "meine-app");
    const j = await authPost({ action: "publish_app", api_key: key, slug, title: t.title || slug, html: b.html }).catch((e) => ({ error: e.message }));
    if (!j.url) return "FEHLER beim Veröffentlichen: " + (j.error || "unbekannt") + " – sag ehrlich, dass es NICHT online ist.";
    say(C.g + "   🌐 " + j.url + C.x);
    return "✓ Veröffentlicht: " + j.url + (b.notes && b.notes.length ? "\nHinweise: " + b.notes.join("; ") : "");
  }
  if (isDevTool(t)) return cliDevTool(t);
  if (isWebTool(t)) {
    const r = await webTool(t);
    say(C.d + "   " + r.result.split("\n").filter(Boolean).slice(0, 3).join(" · ").slice(0, 160) + C.x);
    return r.result;
  }
  const r = fileTool(t, ROOT);
  if (r.diff && r.diff.lines.length) say(diffText(r.diff));
  return r.result;
}

// ---------- Eine Aufgabe (auch /goal) ----------
// Ziel-Modus: was seit dem letzten Anstoß wirklich passiert ist und was schon gesagt wurde.
let goalSeen = { step: 1, tools: 0, image: false, before: [], weak: 0, claims: 0 };
// Laufende Aufgabe sichern: Nach Absturz oder Neustart im selben Ordner geht es dort weiter.
const RUNFILE = path.join(os.homedir(), ".mythos", "laeuft-" + Buffer.from(ROOT).toString("base64url").slice(-80) + ".json");
function saveRun(history) {
  try { fs.mkdirSync(path.dirname(RUNFILE), { recursive: true }); fs.writeFileSync(RUNFILE, JSON.stringify({ at: Date.now(), goal, history: history.map(({ images, shot, ...m }) => m) }), { mode: 0o600 }); } catch { /* dann eben ohne */ }
}
const clearRun = () => { try { fs.unlinkSync(RUNFILE); } catch { /* keine da */ } };
function lastRun() { try { const r = JSON.parse(fs.readFileSync(RUNFILE, "utf8")); return Date.now() - r.at < 7 * 864e5 && Array.isArray(r.history) && r.history.length ? r : null; } catch { return null; } }
// Zwischennachricht während der Arbeit: einfach tippen und Enter. Ein kleines schnelles Modell antwortet sofort, die Arbeit läuft weiter.
let inbox = [], sideWishText = "", sideDone = [];
async function sideTalk(q) {
  const direct = kit.sideWish(q); if (direct) inbox.push(q);
  const c = new AbortController(), to = setTimeout(() => c.abort(), 10000); let out = "";
  try {
    const r = await fetch(API, { method: "POST", signal: c.signal, headers: { "content-type": "application/json", "x-api-key": cfg.key, "anthropic-version": "2023-06-01", "x-mythos-client": "cli" },
      body: JSON.stringify({ model: "v1:instant", effort: "low", max_tokens: 400, system: kit.sideRules({ wish: sideWishText, doing: activity, done: sideDone }), messages: [{ role: "user", content: q }] }) });
    if (r.ok) out = ((await r.json()).content || []).map((x) => x.text || "").join("");
  } catch { /* dann die kurze feste Antwort */ } finally { clearTimeout(to); }
  const said = kit.sideSplit(out, q); if (said.task && !direct) inbox.push(q);
  say(C.b + "Mythos: " + C.x + said.text);
}
rl.on("line", (l) => { const q = l.trim(); if (working && !stopped && q && !q.startsWith("/")) sideTalk(q); });
const takeInbox = (history) => { const l = inbox; inbox = []; if (l.length) history.push({ role: "user", content: kit.sideNote(l).trim() }); return l.length; };
async function turnInner(history) {
  const max = goal ? 4000 : 1000;
  let nudges = 0, rounds = 0, left = [], proof = {}, fresh = 0, queue = [], batch = 0, out = ""; goalSeen = { step: 1, tools: 0, image: false, before: [], weak: 0, claims: 0 };
  const tracker = verifyTracker(); inbox = []; sideDone = [];
  const question = sideWishText = String((history.filter((m) => m.role === "user").pop() || {}).content || "");
  if (!/^(?:Werkzeug-Ergebnis|Bevor du fertig)/.test(question)) autoSkills(question);
  for (let i = 0; i < max && !stopped; i++) {
    skillSteps = i; if (i) saveRun(history);
    let pb; const queued = queue.length > 0;
    if (queued) pb = Object.assign({ text: "" }, queue.shift());
    else {
      if (i) takeInbox(history);
      foldResults(history);
      const pr = streamPrinter();
      let think = null;
      activity = "denkt nach…";
      const raw = await call(history,
        (full) => { if (think) think.end(); activity = streamActivity(full); pr.push(full); },
        (t) => { if (!think) think = thinkPrinter(); think.push(t); });
      if (think) think.end();
      pr.end(); activity = "";
      if (stopped) break;
      const all = parseToolBlocks(kit.closeTool(raw)); out = all.said;
      history.push({ role: "assistant", content: out });
      pb = Object.assign({ tool: null, error: "" }, all.calls[0], { text: all.text }); queue = all.calls.slice(1); batch = all.calls.length; if (all.text) sideDone = sideDone.concat(all.text).slice(-4);
    }
    const label = (t) => "Werkzeug-Ergebnis" + (batch > 1 && t ? " [" + (batch - queue.length) + "/" + batch + " " + t.name + " " + String(t.path || t.cmd || t.url || "").slice(0, 60) + "]" : "") + ":\n";
    const drop = () => { const n = queue.length; queue = []; return n ? "\n(Die " + n + " weiteren Schritte aus deiner Antwort sind deshalb NICHT gelaufen. Behebe zuerst das hier und schick sie danach neu.)" : ""; };
    if (!pb.tool && !pb.error) {
      if (takeInbox(history)) continue;
      const nudge = tracker.nudge(out, question, rounds < 3 && kit.auditNeeded(kit.auditWish(history), tracker.lines()) ? 1 : 6);
      if (nudge) { say(C.d + "🔎 Mythos prüft seine Arbeit …" + C.x); history.push({ role: "user", content: nudge + (tracker.projectDir() ? "\nDein Projektordner ist „" + tracker.projectDir() + "“ – verify mit {\"path\":\"" + tracker.projectDir() + "\"}." : "") + "\nWICHTIG: check ✓ heißt nur „lädt ohne Fehler“ – ob es gut aussieht und funktioniert, siehst du am Screenshot und Tastatur-Test. Danach KEIN neuer langer Abschlussbericht, nur 1–3 Sätze, was sich geändert hat." }); continue; }
      const due = tracker.promised || tracker.lines().length ? "" : kit.promised(question, out);
      if (due) { tracker.promised = true; history.push({ role: "user", content: due }); continue; }
      if (tracker.pending() && rounds >= 3) { say(C.y + "⚠ Prüfungen noch offen – nicht fertig. Mit /weiter fortsetzen." + C.x); return "unverified"; }
      // Abnahme: Punkt für Punkt gegen echte Belege, höchstens dreimal.
      if ((!goal || /ZIEL ERREICHT/.test(out)) && rounds < 3 && kit.auditNeeded(kit.auditWish(history), tracker.lines())) {
        const r = await audit(history, tracker, out, left, proof); if (stopped) break;
        rounds++; left = r ? r.open : [];
        if (left.length) { say(C.y + "☐ Noch offen: " + left.map((x) => x.what).join(" · ") + C.x); history.push({ role: "user", content: kit.auditTask(r, proof.text) }); tracker.renew(); continue; }
        if (r) say(C.g + "☑ Alle " + r.yes + " Punkte erfüllt" + C.x);
        rounds = 3;
      }
      if (!goal) return "done";
      const gc = kit.goalCheck(out.replace(/\[?ZIEL ERREICHT\]?/g, "[ZIEL ERREICHT]"), { step: goalSeen.step, before: goalSeen.before, image: goalSeen.image, tool: goalSeen.tools > 0 });
      if (/ZIEL ERREICHT/.test(out) && !(gc.nudge && goalSeen.claims++ < 3)) return "reached";
      goalSeen.weak = gc.weak ? goalSeen.weak + 1 : 0; goalSeen.before = goalSeen.before.concat(out).slice(-4);
      if (++nudges > 40 || goalSeen.weak >= 10) { say(C.y + "🎯 Mythos kommt beim Ziel nicht weiter – schau es dir bitte an (/weiter macht weiter)." + C.x); return "stuck"; }
      history.push({ role: "user", content: kit.goalStep(goal, ++goalSeen.step, gc) + "\n" + GOAL_NUDGE }); goalSeen.tools = 0; goalSeen.image = false;
      continue;
    }
    nudges = 0; goalSeen.weak = 0; if (pb.tool) goalSeen.tools++;
    if (pb.error) { history.push({ role: "user", batch: queued, content: "Werkzeug-Ergebnis:\nFEHLER: " + pb.error + " " + (/^(?:write|edit)|JSON|abgeschnitten|edit fehlt/.test(pb.error) ? RAW_HINT : "Sende den Block vollständig noch einmal") + "." + drop() }); continue; }
    let t = pb.tool; const bad = toolProblem(t, mcpExtra());
    if (t && t.name === "verify" && !t.path && tracker.projectDir()) t = Object.assign({}, t, { path: tracker.projectDir() });
    if (bad) { history.push({ role: "user", batch: queued, content: label(t) + bad + drop() }); continue; }
    const pics = /mythos-bild-\d/.test(JSON.stringify(t)) ? kit.gamePics(history) : [];
    const res = await runTool(pics.length ? { ...t, pics } : t), resText = typeof res === "string" ? res : res.text;
    let loopHint = (tracker.note(t, resText) || "") + (queued ? "" : tracker.said(pb.text));
    if (stopsBatch(t, resText)) loopHint = drop() + loopHint;
    const stuckWhy = goal ? "" : tracker.stuck();
    if (stuckWhy && fresh++ < 1) { tracker.renew(); loopHint = drop() + "\n\n(" + stuckWhy + " So kommst du nicht ans Ziel. Lies die Datei jetzt einmal komplett frisch, such die Ursache und schreib den betroffenen Teil sauber neu, statt weiter zu flicken.)" + await secondOpinion(history, resText); }
    else if (stuckWhy) {
      history.push({ role: "user", content: "Werkzeug-Ergebnis:\n" + String(resText).slice(0, 4000) });
      say(C.y + "⏸ " + stuckWhy + " Sag mir kurz, was genau nicht passt – oder „mach weiter“ für einen ganz anderen Ansatz." + C.x);
      history.push({ role: "assistant", content: "(Angehalten: " + stuckWhy + " Ich habe den Nutzer gefragt, was genau nicht passt.)" });
      return "done";
    }
    if (/Fehlschläge in Folge/.test(loopHint) && !stopped) loopHint += await secondOpinion(history, resText);
    // Screenshot nur in der neuesten Prüfung mitschicken (spart Tokens).
    if (res.image) history.forEach((m) => { if (m.shot) { delete m.images; delete m.shot; } });
    history.push(res.image ? { role: "user", batch: queued, content: label(t) + resText + (res.shotNote ? "\n\n(Bild anbei – sieh es dir genau an: Passt es zu dem, was der Nutzer will? Sonst verbessern.)" : "\n\n(Screenshot der Seite anbei – sieh ihn dir an: Ist das Layout so, wie der Nutzer es will?)"), images: res.images || [res.image], shot: true } : { role: "user", batch: queued, content: label(t) + resText + loopHint });
  }
  if (!stopped) say(C.y + "Schrittlimit (" + max + ") erreicht – mit /weiter macht Mythos weiter." + C.x);
  return stopped ? "stopped" : "limit";
}

async function summarize(history) {
  history.push({ role: "user", content: SUMMARY_PROMPT });
  say(C.m + C.b + "📋 Zusammenfassung" + C.x);
  const pr = streamPrinter();
  let think = null;
  const out = await call(history,
    (full) => { if (think) think.end(); pr.push(full); },
    (t) => { if (!think) think = thinkPrinter(); think.push(t); });
  if (think) think.end();
  pr.end();
  history.push({ role: "assistant", content: out });
  return out;
}

async function turn(history, input, images) {
  currentTaskId = null;
  if (input != null) history.push({ role: "user", content: input, images });
  T0 = Date.now(); working = true; stopped = false; startTick();
  const tok0 = tokens.in + tokens.out;
  const wasGoal = goal;
  let status = "error", summary = "";
  try {
    status = await turnInner(history);
    if (wasGoal && status !== "stopped" && !stopped) summary = await summarize(history);
  } catch (e) { if (!stopped) say(C.r + "⚠ " + e.message + C.x); }
  if (stopped) { status = "stopped"; if (history[history.length - 1]?.role === "user") history.push({ role: "assistant", content: "(Vom Nutzer gestoppt.)" }); }
  working = false; stopTick(); clearRun();
  const took = fmt(Date.now() - T0);
  console.log((stopped ? C.r + "■ Gestoppt nach " + took : C.g + "✓ Mythos hat " + took + " gearbeitet") + C.x +
    C.d + "  · " + fmtTokens(tokens.in + tokens.out - tok0) + " MythosAI Tokens (Sitzung " + fmtTokens(tokens.in + tokens.out) + ")" + (tokens.unknown ? " · Anbieterwerte teils unbekannt" : "") + C.x + "\n");
  if (!stopped && status !== "error") await maybeAd();
  if (inbox.length && !stopped) { const more = inbox; inbox = []; return turn(history, more.join("\n")); }
  if (status === "reached") { console.log(C.g + "🎯 Ziel erreicht: " + wasGoal + C.x + "\n"); goal = ""; }
  // Handy-Benachrichtigung bei /goal oder längeren Aufgaben.
  if (cfg.notify && (wasGoal || Date.now() - T0 > 60000)) {
    const title = status === "reached" ? "🎯 Ziel erreicht" : status === "done" ? "✓ Mythos ist fertig" : status === "stopped" ? "■ Gestoppt" : "⚠ Mythos braucht dich";
    pushNotify(cfg.notify, "Mythos Code – " + path.basename(ROOT), title + " (" + took + ")" + (summary ? "\n\n" + summary.slice(0, 1500) : ""));
  }
}

// ---------- Git ----------
const git = (args) => {
  try { return { ok: true, out: execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1e7 }) }; }
  catch (e) { return { ok: false, out: ((e.stdout || "") + (e.stderr || "")) || e.message }; }
};
const gitBranch = () => { const b = git(["rev-parse", "--abbrev-ref", "HEAD"]); return b.ok ? b.out.trim() : ""; };

async function commit(msg) {
  const st = git(["status", "--porcelain"]);
  if (!st.ok) return say(C.r + "Kein Git-Repository: " + st.out.trim() + C.x);
  if (!st.out.trim()) return say(C.d + "Nichts zu committen – alles sauber." + C.x);
  if (!msg) {
    const diff = git(["diff", "HEAD"]).out || git(["diff"]).out;
    process.stdout.write(C.d + "Mythos schreibt die Commit-Nachricht…" + C.x);
    stopped = false;
    try {
      msg = (await call([{ role: "user", content: "Schreibe eine kurze Git-Commit-Nachricht auf Deutsch für diese Änderungen: erste Zeile max. 72 Zeichen, optional Leerzeile + Stichpunkte. Antworte NUR mit der Nachricht, ohne Werkzeuge, ohne Codeblock.\n\n" + st.out + "\n" + diff.slice(0, 20000) }]))
        .replace(TOOL_BLOCK_RE, "").replace(/^```\w*\n?|```$/g, "").trim();
    } catch (e) { clearLine(); return say(C.r + "⚠ " + e.message + C.x); }
    clearLine();
  }
  console.log(C.b + "Commit-Nachricht:" + C.x + "\n" + C.c + msg + C.x);
  if (!autoYes && !/^[jy]/i.test((await ask(C.d + "Committen? [j/N] " + C.x)).trim())) return say("Abgebrochen.");
  git(["add", "-A"]);
  const c = git(["commit", "-m", msg]);
  say((c.ok ? C.g : C.r) + c.out.trim() + C.x);
}

// ---------- Bilder: Pfade zu Bilddateien in der Eingabe (z. B. per Drag & Drop ins Terminal) ----------
const IMG = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
function extractImages(input) {
  const images = [];
  const text = input.replace(/"([^"]+\.(png|jpe?g|gif|webp))"|'([^']+\.(png|jpe?g|gif|webp))'|(\S+\.(png|jpe?g|gif|webp))/gi, (all, a, _1, b, _2, c) => {
    const p = path.resolve(ROOT, a || b || c);
    try {
      const st = fs.statSync(p);
      if (!st.isFile() || st.size > 5e6 || images.length >= 5) return all;
      images.push({ media_type: IMG[p.split(".").pop().toLowerCase()], data: fs.readFileSync(p).toString("base64") });
      return "[Bild: " + path.basename(p) + "]";
    } catch { return all; }
  });
  return { text, images };
}

const HELP = [
  ["/goal <ziel>", "Mythos arbeitet selbstständig, bis das Ziel erreicht ist (+ Zusammenfassung)"],
  ["/goal stop", "Ziel beenden"],
  ["/connectoren", "Verbundene Connectoren anzeigen, neue verbinden (z. B. /connectoren notion)"],
  ["/weiter", "Unterbrochene Arbeit fortsetzen"],
  ["/merken <text>", "Etwas ins Projekt-Gedächtnis (MYTHOS.md) schreiben"],
  ["/gedaechtnis", "Projekt-Gedächtnis anzeigen"],
  ["/git", "Git-Status anzeigen"],
  ["/commit [nachricht]", "Alles committen (ohne Nachricht schreibt Mythos sie)"],
  ["/push", "git push"],
  ["/handy <url>", "Handy-Benachrichtigung (ntfy.sh-Thema oder Discord-Webhook) · /handy test · /handy aus"],
  ["/vollzugriff an|aus", "Ohne Nachfragen arbeiten"],
  ["/modell [name]", "Modell anzeigen oder wechseln (Pebble, Spark, Bolt, Amber, Atlas)"],
  ["/aufwand [stufe]", "Aufwand anzeigen oder wechseln (Instant … Giga Code)"],
  ["/effekte an|aus", "Modell-Animationseffekte (gilt auch für Website und App)"],
  ["/tokens", "Gemessenen MythosAI-Verbrauch dieser Sitzung anzeigen"],
  ["/neu", "Neuen Chat beginnen (Verlauf leeren)"],
  ["/anpassen [text]", "Eigene Anweisungen für Mythos – gelten auf Website, iPhone und hier"],
  ["/einladen", "Freunde einladen: 7 Tage Light für sie, 7 Tage Pro für dich"],
  ["/rückblick", "Dein Mythos-Jahresrückblick: dein Jahr in Zahlen, Themen und Rekorden"],
  ["/einstellungen", "Einstellungen auf der Website öffnen"],
  ["/review [schwerpunkt]", "Code-Review der Git-Änderungen (ändert nichts)"],
  ["/github", "GitHub verbinden (Fine-grained Token): Repos klonen, darin arbeiten, hochladen"],
  ["/pr [branch]", "Branch pushen und Pull Request erstellen"],
  ["/stats", "Projektstatistik: Dateien, Zeilen, Sprachen"],
  ["/export [datei]", "Chat als Markdown-Datei speichern"],
  ["/kompakt", "Langen Chat zusammenfassen und Tokens sparen"],
  ["@pfad/datei", "Datei in der Nachricht erwähnen – ihr Inhalt geht mit"],
  ["/befehle", "Eigene Befehle (.mythos/commands/*.md) anzeigen"],
  ["/image <beschreibung>", "KI-Bild erstellen und hier speichern (mit JPG-Datei: das Foto bearbeiten)"],
  ["/music <stil>", "Song komponieren und hier als WAV speichern, z. B. /music entspannter Lo-Fi"],
  ["/skills [github <repo>]", "Eigene Skills anzeigen, aus GitHub laden, an/aus/löschen – gelten auf allen Geräten"],
  ["/skill-neu <name>", "Skill für dieses Projekt anlegen (.mythos/skills)"],
  ["/<connector> <aufgabe>", "Direkt mit einem verbundenen Connector arbeiten, z. B. /notion Seiten von heute"],
  ["/hilfe", "Alle Befehle anzeigen"],
  ["/exit", "Beenden"],
];

/** @pfad in der Eingabe → Dateien im Projekt, die es gibt (max. 8, je 60.000 Zeichen). */
function mentionedFiles(text) {
  const paths = [...new Set([...text.matchAll(/(?:^|\s)@([^\s@]+)/g)].map((m) => m[1].replace(/[.,;:!?)]+$/, "")))].slice(0, 8);
  const out = [];
  for (const p of paths) {
    const full = path.resolve(ROOT, p);
    if (path.relative(ROOT, full).startsWith("..")) continue;
    try { if (fs.statSync(full).isFile()) { const c = readText(full); if (c != null && !c.includes("\u0000")) out.push({ name: p, content: c.slice(0, 60000) }); } } catch { /* gibt es nicht */ }
  }
  return out;
}
const COMMAND_DIRS = [path.join(os.homedir(), ".mythos", "commands"), path.join(ROOT, ".mythos", "commands")];
const mdLines = (md) => { const st = { code: false }; return md.split("\n").map((l) => mdLine(l, st)).join("\n"); };
async function pullRequest(name) {
  const head = git(["rev-parse", "--abbrev-ref", "HEAD"]);
  if (!head.ok) return console.log(C.r + "Kein Git-Repository." + C.x + "\n");
  if (git(["status", "--porcelain"]).out.trim()) return console.log(C.y + "Es gibt noch nicht committete Änderungen – erst /commit, dann /pr." + C.x + "\n");
  if (!git(["remote", "get-url", "origin"]).out.trim()) return console.log(C.y + "Kein Remote „origin“ eingerichtet – verbinde das Projekt zuerst mit GitHub (git remote add origin <url>)." + C.x + "\n");
  let branch = head.out.trim();
  if (!autoYes && !/^[jy]/i.test((await ask(C.d + "Branch pushen und Pull Request erstellen? [j/N] " + C.x)).trim())) return console.log("Abgebrochen.\n");
  if (/^(main|master)$/.test(branch)) {
    branch = name ? name.replace(/\s+/g, "-") : "mythos/" + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
    const co = git(["checkout", "-b", branch]); if (!co.ok) return console.log(C.r + co.out + C.x);
  }
  const push = git(["push", "-u", "origin", branch]); if (!push.ok) return console.log(C.r + push.out.trim() + C.x + "\n");
  try { const out = execFileSync("gh", ["pr", "create", "--fill"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); return console.log(C.g + "🔀 " + out.trim() + C.x + "\n"); }
  catch (e) {
    const m = git(["remote", "get-url", "origin"]).out.trim().match(/github\.com[:/](.+?)(?:\.git)?$/);
    if (!m) return console.log(C.r + ((e.stderr || "") + "" || "Kein GitHub-Remote gefunden.") + C.x + "\n");
    const url = "https://github.com/" + m[1] + "/compare/" + branch + "?expand=1";
    openBrowser(url);
    return console.log(C.g + "🔀 Branch „" + branch + "“ gepusht. PR-Seite im Browser: " + url + C.x + (e.code === "ENOENT" ? C.d + "\n   (Mit der GitHub-CLI „gh“ würde der PR direkt erstellt.)" + C.x : "") + "\n");
  }
}

// Eigene Anweisungen aus dem Konto (wie „Anpassen“ auf Website, iPhone und in Mythos Code).
async function syncInstructions(value) {
  if (!cfg.key) return false;
  const at = cfg.instructionsAt || 0;
  const body = value === undefined ? { kind: "state_get" } : { kind: "state_put", settings: { instructions: { value, at: Date.now() } } };
  try {
    const r = await fetch(API.replace(/\/v1-messages.*$/, "") + "/remote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, api_key: cfg.key }), signal: AbortSignal.timeout(6000) });
    const e = r.ok ? ((await r.json()).settings || {}).instructions : null;
    if (e && typeof e.value === "string" && e.at > at) { cfg.instructions = e.value.slice(0, 3000); cfg.instructionsAt = e.at; save(cfg); }
    return r.ok;
  } catch { return false; }
}

/** /connectoren [verzeichnis | an|aus|entfernen <name> | <name oder https-Adresse>] */
async function connectorCommand(arg) {
  await syncConnectors(true); await mcpReady(6000);
  const hint = connError ? C.y + "Der Abgleich mit deinem Konto geht gerade nicht – die Connectoren gelten nur auf diesem Gerät." + C.x + "\n" : "";
  const [, verb, rest] = arg.match(/^(an|aus|entfernen)\s+(.+)$/i) || [];
  const servers = conn.servers(), find = (n) => Object.keys(servers).find((k) => k.toLowerCase() === n.trim().toLowerCase());
  if (verb) {
    const name = find(rest);
    if (!name) return console.log("Diesen Connector gibt es hier nicht: " + rest + "\n");
    if (/entfernen/i.test(verb)) conn.remove(name);
    else { const e = { ...servers[name] }; if (/aus/i.test(verb)) e.disabled = true; else delete e.disabled; conn.add(name, e); }
    await conn.flush(); mcp.configure(conn.servers());
    return console.log(hint + C.g + "✓ " + name + (/entfernen/i.test(verb) ? " entfernt" : /aus/i.test(verb) ? " ausgeschaltet" : " eingeschaltet") + C.x + "\n");
  }
  if (/^(verzeichnis|alle)$/i.test(arg)) return console.log(CONNECTORS.map((c) => "  " + C.c + c.name.padEnd(22) + C.x + c.desc).join("\n") + "\n\n" + C.d + "Verbinden: /connectoren <name>" + C.x + "\n");
  if (!arg) {
    const label = { connected: C.g + "verbunden" + C.x, auth: C.y + "Anmeldung nötig" + C.x, error: C.r + "nicht erreichbar" + C.x, connecting: "verbindet noch" }, st = mcp.status();
    const lines = Object.keys(servers).map((n) => { const s = st.find((x) => x.name === n); return "  " + n.padEnd(22) + (s ? (label[s.status] || s.status) + (s.status === "connected" ? C.d + " · " + s.tools.length + " Werkzeuge" + C.x : "") : C.d + "aus" + C.x); });
    return console.log(hint + (lines.length ? lines.join("\n") : "Noch keine Connectoren verbunden.") + "\n\n" + C.d + "Verbinden: /connectoren <name oder https-Adresse> · Auswahl: /connectoren verzeichnis · /connectoren an|aus|entfernen <name>" + C.x + "\n");
  }
  // Verbinden: Name aus dem Verzeichnis, schon vorhandener Connector oder eigene Adresse.
  const low = arg.toLowerCase().replace(/^blender ?mcp$/, "blender").replace(/^(?:bild(?: zu)? 3d|image to 3d)$/, "bild3d"), entry = CONNECTORS.find((c) => c.id === low || c.name.toLowerCase() === low) || CONNECTORS.find((c) => c.name.toLowerCase().startsWith(low) || connKey(c.url) === connKey(arg));
  const url = entry ? entry.url : /^https:\/\//i.test(arg) ? arg : null;
  let name = find(arg) || (url && Object.keys(servers).find((n) => servers[n].url && connKey(servers[n].url) === connKey(url)));
  if (!name) {
    if (!url) return console.log("Nicht gefunden: " + arg + ". Die Auswahl zeigt /connectoren verzeichnis.\n");
    if (entry && entry.mode === "local") {
      const r = await localApps[entry.id].setup((m) => console.log(C.d + "  " + m + C.x));
      if (r.ok) { conn.add(entry.name, r.entry); mcp.configure(conn.servers()); }
      return console.log((r.ok ? C.g + "✓ " : C.y) + r.message.replace("auf „Verbinden“", "/connectoren blender eingeben") + (r.url ? " " + r.url : "") + C.x + "\n");
    }
    if (entry && entry.app === "google") return console.log("Verbinde " + entry.name + " einmal in der iPhone-App von Mythos. Danach funktioniert es automatisch auch hier.");
    if (entry && entry.mode === "manual") { openBrowser(SITE + "/app"); return console.log(entry.name + " verbindest du auf der Website unter Connectoren, danach ist es auch hier da.\n"); }
    const def = { type: "http", url };
    if (entry && entry.mode === "token") {
      const key = (await ask((entry.tokenHint || "Zugangs-Token") + (entry.tokenUrl ? " (" + entry.tokenUrl + ")" : "") + ": ")).trim();
      if (!key) return console.log("Abgebrochen.\n");
      def.headers = { Authorization: /^bearer /i.test(key) ? key : "Bearer " + key };
    }
    name = conn.add(entry ? entry.name : new URL(url).hostname.replace(/^(mcp|api|www)\./, ""), def);
    if (!name) return console.log("Dieser Connector konnte nicht gespeichert werden.\n");
    mcp.configure(conn.servers()); await mcpReady(15000);
  }
  const state = () => mcp.status().find((s) => s.name === name) || {};
  if (state().status === "auth") {
    console.log("Melde dich im Browser bei " + name + " an …");
    try { await mcp.login(name); await mcpReady(20000); } catch (e) { return console.log(C.r + "Anmeldung nicht geklappt: " + e.message + C.x + "\n"); }
  }
  await conn.flush();
  const s = state();
  console.log(hint + (s.status === "connected" ? C.g + "✓ " + name + " verbunden" + C.x + " · " + s.tools.length + " Werkzeuge\n" : C.r + name + " antwortet nicht: " + (s.error || "keine Verbindung") + C.x + "\n"));
}

async function command(q, history) {
  const cmd = q.split(/\s+/)[0].toLowerCase(), arg = q.slice(cmd.length).trim();
  if (cmd === "/hilfe" || cmd === "/help") return console.log(HELP.map(([c, d]) => "  " + C.c + c.padEnd(22) + C.x + d).join("\n") + "\n");
  if (cmd === "/anpassen" || cmd === "/anweisungen") {
    if (!arg) return console.log(cfg.instructions ? cfg.instructions + "\n\n" + C.d + "Ändern: /anpassen <text> · Entfernen: /anpassen aus" + C.x + "\n" : "Sag Mythos, was es immer beachten soll: /anpassen <text>\n");
    cfg.instructions = /^(aus|leer|löschen)$/i.test(arg) ? "" : arg.slice(0, 3000); save(cfg);
    const ok = await syncInstructions(cfg.instructions);
    return console.log(C.g + (cfg.instructions ? "✓ Gespeichert" : "✓ Entfernt") + C.x + (ok ? " – gilt auch auf Website, iPhone und in Mythos Code.\n" : " – vorerst nur hier, das Konto war nicht erreichbar.\n"));
  }
  const page = { "/einladen": "/settings/einladen", "/rückblick": "/wrapped", "/rueckblick": "/wrapped", "/einstellungen": "/settings" }[cmd];
  if (page) { openBrowser(SITE + page); return console.log("Im Browser geöffnet: " + SITE + page + "\n"); }
  if (cmd === "/connectoren" || cmd === "/connectors" || cmd === "/mcp") return connectorCommand(arg);
  if (cmd === "/clear" || cmd === "/neu") { history.length = 0; goal = ""; skillsOn = []; return console.log("Verlauf geleert.\n"); }
  if (cmd === "/goal" || cmd === "/ziel") {
    if (!arg) return console.log(goal ? "🎯 Aktuelles Ziel: " + goal : "So geht's: /goal <was Mythos erreichen soll>");
    if (/^(stop|aus|ende|beenden)$/i.test(arg)) { goal = ""; return console.log("🎯 Ziel beendet.\n"); }
    if (!autoYes) { autoYes = true; console.log(C.d + "Vollzugriff für /goal eingeschaltet – Mythos fragt nicht mehr nach." + C.x); }
    goal = arg;
    console.log(C.m + C.b + "🎯 Ziel angenommen: " + C.x + arg + C.d + "\n   Mythos plant jetzt und arbeitet selbstständig – der Fortschritt erscheint hier. Stoppen: Strg+C" + C.x);
    return turn(history, "Neues Ziel: " + arg + "\nArbeite jetzt komplett selbstständig daran, bis es erreicht und geprüft ist.");
  }
  if (cmd === "/weiter") {
    if (!history.length) return console.log("Hier gibt es noch nichts zum Weitermachen.");
    return turn(history, history[history.length - 1].role === "assistant" ? "Mach bitte genau dort weiter, wo du aufgehört hast." : null);
  }
  if (cmd === "/merken") { if (!arg) return console.log("So geht's: /merken <text>"); addMemory(ROOT, arg); return console.log(C.g + "✓ In " + MEMORY_FILE + " gemerkt." + C.x + "\n"); }
  if (cmd === "/gedaechtnis" || cmd === "/gedächtnis") return console.log(readMemory(ROOT) || "Noch kein Projekt-Gedächtnis. Mit /merken <text> anlegen.", "\n");
  if (cmd === "/git") { const s = git(["status", "--short", "--branch"]); return console.log((s.ok ? s.out : C.r + s.out + C.x).trim() + "\n"); }
  if (cmd === "/commit") return commit(arg);
  if (cmd === "/push") { const p = git(["push"]); return console.log((p.ok ? C.g : C.r) + p.out.trim() + C.x + "\n"); }
  if (cmd === "/handy") {
    if (/^(aus|off)$/i.test(arg)) { delete cfg.notify; save(cfg); return console.log("Handy-Benachrichtigung aus.\n"); }
    if (/^test$/i.test(arg)) return console.log(cfg.notify && await pushNotify(cfg.notify, "Mythos Code", "Test – Benachrichtigungen funktionieren ✓") ? C.g + "✓ Gesendet." + C.x : C.r + "Senden fehlgeschlagen – URL prüfen." + C.x);
    if (!/^https:\/\//i.test(arg)) return console.log("So geht's: App „ntfy“ aufs Handy, Thema abonnieren, dann:\n  /handy https://ntfy.sh/dein-geheimes-thema\nOder einen Discord-Webhook-Link angeben.\n");
    cfg.notify = arg; save(cfg);
    return console.log(C.g + "✓ Gespeichert. Bei /goal und Aufgaben über 1 Minute bekommst du eine Nachricht. Test: /handy test" + C.x + "\n");
  }
  if (cmd === "/modell" || cmd === "/model") {
    const cur = modelInfo(cfg.model);
    if (!arg) return console.log(MODEL_FAMILIES.map((f) => { const [r, g, bb] = hexRgb(f.theme.a); return (f.id === cur.fam.id ? C.g + "● " : "  ") + rgb(r, g, bb) + "◆ " + C.x + C.b + famLabel(f) + C.x + (f.minTier === "pro" ? C.m + " Pro" + C.x : "") + C.d + " – " + f.desc + C.x; }).join("\n") + "\n\nWechseln: /modell <name> (z. B. /modell atlas) · Aufwand: /aufwand <stufe> · Effekte: /effekte an|aus\n");
    const q = arg.toLowerCase().replace(/^mythos\s*/, "");
    const f = MODEL_FAMILIES.find((x) => x.id === q || x.name.toLowerCase() === q || q.startsWith(x.name.toLowerCase()));
    if (!f) return console.log(C.r + "Unbekanntes Modell. Verfügbar: " + MODEL_FAMILIES.map((x) => x.name).join(", ") + C.x + "\n");
    cfg.model = normModelId(f.id + ":" + cur.eff.id); save(cfg);
    await selectFxCli(f); pushFxCli({ model: cfg.model });
    return console.log(C.g + "✓ Modell: " + modelLabel() + C.x + "\n");
  }
  if (cmd === "/aufwand" || cmd === "/effort") {
    const cur = modelInfo(cfg.model), list = cur.fam.efforts || [];
    if (!arg) return console.log(list.map((e) => (e.id === cur.eff.id ? C.g + "● " : "  ") + (EFFORT_INFO[e.id] || {}).label + C.d + " – " + (EFFORT_INFO[e.id] || {}).hint + C.x).join("\n") + "\n\nWechseln mit /aufwand <stufe>\n");
    const q = arg.toLowerCase().replace(/\s+/g, "");
    const e = list.find((x) => x.id === q || String((EFFORT_INFO[x.id] || {}).label).toLowerCase().replace(/\s+/g, "") === q);
    if (!e) return console.log(C.r + "Gibt es bei " + cur.label + " nicht. Verfügbar: " + list.map((x) => (EFFORT_INFO[x.id] || {}).label).join(", ") + C.x + "\n");
    cfg.model = cur.fam.id + ":" + e.id; save(cfg); pushFxCli({ model: cfg.model });
    return console.log(C.g + "✓ " + modelLabel() + C.x + "\n");
  }
  if (cmd === "/effekte" || cmd === "/effects") {
    const on = !/^(aus|off|0)$/i.test(arg);
    await pushFxCli({ on, model: normModelId(cfg.model) });
    if (on) await selectFxCli(modelInfo(cfg.model).fam);
    return console.log((on ? C.g + "✓ Modell-Animationseffekte an – gilt auch auf Website und in der App." : "Modell-Animationseffekte aus.") + C.x + "\n");
  }
  if (cmd === "/tokens") return console.log(fmtTokens(tokens.in) + " Eingabe + " + fmtTokens(tokens.out) + " Ausgabe = " + fmtTokens(tokens.in + tokens.out) + " MythosAI Tokens" + (tokens.unknown ? " · " + tokens.unknown + " Aufrufe ohne Anbieterwerte" : "") + "\n");
  if (cmd === "/vollzugriff") { autoYes = !/^(aus|off)$/i.test(arg); return console.log(autoYes ? "Vollzugriff an.\n" : "Vollzugriff aus – Mythos fragt vor Befehlen nach.\n"); }
  if (cmd === "/review") {
    const st = git(["status", "--porcelain"]);
    if (!st.ok) return console.log(C.r + "Kein Git-Repository." + C.x + "\n");
    const diff = (git(["diff", "HEAD"]).out || git(["diff"]).out).trim();
    if (!diff && !st.out.trim()) return console.log("🔍 Keine Änderungen – nichts zu prüfen.\n");
    return turn(history, REVIEW_PROMPT + (arg ? "\n\nBesonders beachten: " + arg : "") + "\n\n" + st.out + "\n```diff\n" + diff.slice(0, 60000) + "\n```");
  }
  if (cmd === "/github") return connectGithub(arg);
  if (cmd === "/pr") return pullRequest(arg);
  if (cmd === "/kompakt") {
    if (history.length < 4) return console.log("🗜 Der Chat ist noch kurz – Komprimieren lohnt sich erst später.\n");
    const before = Math.ceil(history.reduce((a, m) => a + String(m.content).length, 0) / 4);
    if (before < 1500) return console.log("🗜 Der Verlauf hat erst ≈ " + fmtTokens(before) + " Tokens – Komprimieren lohnt sich ab etwa 1,5k.\n");
    const transcript = history.map((m) => (m.role === "user" ? "NUTZER/WERKZEUG: " : "MYTHOS: ") + String(m.content).slice(0, 3000)).join("\n\n").slice(-60000);
    process.stdout.write(C.d + "🗜 Fasse den Chat zusammen…" + C.x);
    stopped = false;
    let sum = "";
    try {
      sum = (await call([{ role: "user", content: "Fasse den bisherigen Verlauf dieses Coding-Chats so zusammen, dass ein Agent nahtlos weiterarbeiten kann: **Ziel**, **Stand**, **Wichtige Dateien & Entscheidungen**, **Offene Punkte**. Maximal 25 Zeilen, ohne Werkzeuge.\n\nVERLAUF:\n" + transcript }]))
        .replace(TOOL_BLOCK_RE, "").trim();
    } catch (e) { clearLine(); return console.log(C.r + "⚠ " + e.message + C.x + "\n"); }
    clearLine();
    history.length = 0;
    history.push({ role: "user", content: "Zusammenfassung des bisherigen Chats (komprimiert):\n\n" + sum }, { role: "assistant", content: "Verstanden – ich arbeite auf Basis dieser Zusammenfassung weiter." });
    return console.log(mdLines(sum) + "\n" + C.g + "🗜 Komprimiert: ≈ " + fmtTokens(before) + " → ≈ " + fmtTokens(Math.ceil(sum.length / 4)) + " Tokens" + C.x + "\n");
  }
  if (cmd === "/stats") { const b = gitBranch(); return console.log(mdLines(projectStats(ROOT) + (b ? "\n**Git:** Branch `" + b + "`" : "")) + "\n"); }
  if (cmd === "/export") {
    const file = path.resolve(ROOT, arg || "mythos-chat-" + new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-") + ".md");
    const msgs = history.map((m) => ({ role: /^Werkzeug-Ergebnis/.test(m.content) ? "tool" : m.role, text: String(m.content).replace(TOOL_BLOCK_RE, "").slice(0, 20000) })).filter((m) => m.text.trim());
    fs.writeFileSync(file, chatToMarkdown("Mythos-Chat – " + path.basename(ROOT), msgs));
    return console.log(C.g + "✓ Gespeichert: " + file + C.x + "\n");
  }
  if (cmd === "/skills" || cmd === "/skill") return skillsCommand(arg);
  if (cmd === "/skill-neu") {
    if (!arg) return console.log("So geht's: /skill-neu <name>, z. B. /skill-neu Referate\n");
    const safe = arg.toLowerCase().replace(/[^a-z0-9äöüß_-]+/g, "-").replace(/^-+|-+$/g, "") || "mein-skill", dir = path.join(ROOT, ".mythos", "skills", safe), file = path.join(dir, "SKILL.md");
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(file)) fs.writeFileSync(file, SKILL_TEMPLATE(arg.trim().slice(0, 60)));
    return console.log(C.g + "✓ Skill angelegt: " + file + C.x + "\n");
  }
  if (cmd === "/befehle") {
    const list = loadCommands(COMMAND_DIRS);
    return console.log(list.length ? list.map((c) => "  " + C.c + c.name.padEnd(20) + C.x + c.desc).join("\n") + "\n" : "Noch keine eigenen Befehle. Leg eine Markdown-Datei in .mythos/commands/ an, z. B. tests.md → /tests.\nErste Zeile = Beschreibung, Rest = Anweisung an Mythos, $ARGUMENTS = was du dahinter schreibst.\n");
  }
  const own = loadCommands(COMMAND_DIRS).find((c) => c.name === cmd);
  if (own) return turn(history, fillCommand(own, arg));
  const { text: said, images } = extractImages(q), wish = kit.imageWish(said, { photo: images.length > 0 });
  if (wish) return makeImage(wish, images, history, q);
  const tune = images.length ? null : kit.musicWish(q, !!lastSong);
  if (tune) return makeSong(tune, history, q);
  const mine = kit.skillCommand(q, kitnode.mySkills());
  if (mine) return turn(history, "Nutze dafür den Skill „" + mine.skill.name + "“:\n\n" + mine.skill.text + "\n\nAufgabe: " + (mine.task || "Frag kurz nach, falls dir etwas fehlt."));
  const task = kit.connectorTask(q, connCommands());
  if (task) return turn(history, task.prompt);
  const near = connCommands().filter((c) => c.cmd.startsWith(cmd)).slice(0, 12);
  if (near.length) return console.log(near.map((c) => "  " + C.c + c.cmd + C.x + "  " + c.desc).join("\n") + "\n");
  console.log("Unbekannter Befehl: " + cmd + " – /hilfe zeigt alle Befehle.\n");
}

async function main() {
  skillsProbe();
  const args = process.argv.slice(2).filter((a) => a !== "--yes" && a !== "--key" && a !== "--no-update");
  if (args[0] === "login" || !cfg.key) await login();
  if (args[0] === "login") process.exit(0);
  if (args[0] === "logout") {
    // Connectoren bleiben am Konto, ihre Zugänge aber nicht auf diesem Gerät liegen (nur, wenn der Abgleich geklappt hat).
    await syncConnectors(true).catch(() => {});
    if (cfg.key && !connError) for (const n of ["mcp", "mcp-oauth", "mcp-sync"]) fs.rmSync(connFile(n), { force: true });
    save({}); console.log("Abgemeldet."); process.exit(0);
  }
  if (args[0] === "update") { await autoUpdate(true); process.exit(0); }
  if (args[0] === "--version" || args[0] === "-v") { console.log(VERSION); process.exit(0); }
  await autoUpdate();
  const branch = gitBranch();
  await Promise.race([Promise.all([pullFxCli(), syncInstructions(), syncSkills().catch(() => {}), syncConnectors(true).then(() => mcpReady(1500)).catch(() => {})]), new Promise((r) => setTimeout(r, 1500))]);
  banner({ dir: "📁 " + path.basename(ROOT) + (branch ? "  ⎇ " + branch : ""), extra: (cfg.name ? "angemeldet als " + cfg.name : "by Mythoscraft") + (readMemory(ROOT) ? " · Gedächtnis ✓" : "") + " · Strg+C stoppt" });
  const history = [], open = lastRun();
  if (open && !args.length) {
    history.push(...open.history); goal = open.goal || "";
    console.log(C.y + "▶ Hier lief noch eine Aufgabe – Mythos macht weiter (Strg+C stoppt)." + C.x);
    await turn(history, history[history.length - 1].role === "assistant" ? "Mythos Code wurde zwischendurch neu gestartet. Prüfe kurz den Stand der Dateien und mach genau dort weiter, wo du aufgehört hast." : null);
  }
  if (args.length) { const { text, images } = extractImages(args.join(" ")); await turn(history, text, images); }
  while (true) {
    let q = (await framedAsk(goal)).trim();
    if (!q) continue;
    if (q === "/exit") break;
    // Ein eingefügter GitHub-Token wird gespeichert und geht nie mit der Nachricht raus.
    if (!/^\/github\b/.test(q)) { const secret = kit.takeToken(q); if (secret.token) { q = secret.text; await keepGithub(secret.token); } }
    if (q.startsWith("/")) { await command(q, history); continue; }
    const { text, images } = extractImages(q);
    rewriteTold.clear(); lightTold = false;
    // „Mach mir ein Bild von …“ ohne Bezug zum Projekt: direkt erstellen.
    const tune = goal || images.length ? null : kit.musicWish(text, lastSong && /^Hier ist dein Track/.test(String((history[history.length - 1] || {}).content)));
    if (tune) { await makeSong(tune, history, text); continue; }
    const wish = goal ? null : kit.imageWish(text, { photo: images.length > 0, last: !!lastImage && /^\(Bild-Werkzeug/.test(String((history[history.length - 1] || {}).content)) });
    if (wish && !/(?<!\p{L})(?:app|webseite|website|seite|projekt|datei|ordner|spiel|game|code|html|css|einbau\p{L}*|einbind\p{L}*|einfüg\p{L}*|speicher\p{L}*)(?!\p{L})/iu.test(text)) { await makeImage(wish, images, history, text); continue; }
    if (images.length) console.log(C.d + "🖼 " + images.length + " Bild(er) angehängt" + C.x);
    const files = mentionedFiles(text);
    if (files.length) console.log(C.d + "📎 " + files.map((f) => f.name).join(", ") + C.x);
    await turn(history, text + files.map((f) => "\n\n### " + f.name + "\n```\n" + f.content + "\n```").join(""), images);
  }
  await Promise.race([conn.flush(), new Promise((r) => setTimeout(r, 2000))]);
  rl.close();
  process.exit(0); // beendet auch Hintergrund-Server (process.on("exit") in den Werkzeugen)
}
for (const sig of ["SIGTERM", "SIGHUP"]) process.on(sig, () => process.exit(0));
main();
