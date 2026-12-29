// BlenderMCP mit einem Klick (Mythos Code und Kommandozeilen-Tool). Danach muss Blender nur noch laufen.
// Eingerichtet wird genau zweierlei: eine eigene Python-Umgebung unter ~/.mythos/blender mit „mcp-for-blender“
// (https://github.com/ahujasid/mcp-for-blender) und dessen Add-on in Blender. Das Add-on startet seinen Server beim
// Öffnen von Blender selbst. Andere KI-Programme auf dem PC (deren „setup“-Befehl) fassen wir bewusst nicht an.
const fs = require("fs"), path = require("path"), os = require("os"), net = require("net"), zlib = require("zlib"), crypto = require("crypto");
const { spawn } = require("child_process");

const PACKAGE = "mcp-for-blender==2.7.0"; // feste Version: kein ungeprüftes Update im Hintergrund
// Offizielle uv-Pakete 0.14.0 von PyPI (Wheel = ZIP) mit fester Prüfsumme.
const UV = {
  "win32-x64": { url: "https://files.pythonhosted.org/packages/bf/58/06a44d31faa6c149eb8ff52b5f8788a1a7ab49a99600d648c49c96d0f53d/uv-0.14.0-py3-none-win_amd64.whl", sha256: "bf2aa77b0798ddc74520593c4a89f37deca603761eec08a792587a934f42ecb3" },
  "win32-arm64": { url: "https://files.pythonhosted.org/packages/e6/65/a1ecdbc0a69e69aaa5774e78c91db1574936e6a0c28de130b3e23f28ca23/uv-0.14.0-py3-none-win_arm64.whl", sha256: "f16a8c333b11056609b5827f2ea7fe863fd73b6110cc8626bcb4ff1e848f34c5" },
  "darwin-arm64": { url: "https://files.pythonhosted.org/packages/4f/b6/53273f03693939d28b735d44d37dadd578187efefab8f91e1b3fdfb5dbfe/uv-0.14.0-py3-none-macosx_11_0_arm64.whl", sha256: "facb765f1064d5831935155ff350e181a691aeb57671edac3df03e4fc19c43ee" },
  "darwin-x64": { url: "https://files.pythonhosted.org/packages/cc/44/25800c67dc2bfc113b878c51d46efb9de2db785315106197530caa393fdf/uv-0.14.0-py3-none-macosx_10_12_x86_64.whl", sha256: "278b26679b8213678e50c675d44fe374086ae4451c10503021fba1745af1317f" },
  "linux-x64": { url: "https://files.pythonhosted.org/packages/82/2e/71128f4d8235d7d82560f0c9ab305f26880a2122e4402f464dff7aae14f1/uv-0.14.0-py3-none-manylinux2014_x86_64.manylinux_2_17_x86_64.whl", sha256: "db600d1278ae358b79cad74f956e1e147a9d234303dbf67c2749bb9f0446bb66" },
  "linux-arm64": { url: "https://files.pythonhosted.org/packages/c3/9c/539451da25a0501c0512317f41678d73a97601e29693ea0737a4b3967c24/uv-0.14.0-py3-none-manylinux2014_aarch64.manylinux_2_17_aarch64.musllinux_1_1_aarch64.whl", sha256: "8e0f49f43a6b8dffa1101e53543e751f8ef2b89e2554b820dfd556bc4a4ae3c3" },
};
const WIN = process.platform === "win32";
const PORT = 9876;
const dir = () => path.join(os.homedir(), ".mythos", "blender");
const envPython = () => path.join(dir(), "env", WIN ? "Scripts/python.exe" : "bin/python");
const stateFile = () => path.join(dir(), "state.json");
const readState = () => { try { return JSON.parse(fs.readFileSync(stateFile(), "utf8")); } catch { return {}; } };
const saveState = (x) => { fs.mkdirSync(dir(), { recursive: true }); fs.writeFileSync(stateFile(), JSON.stringify({ ...readState(), ...x })); };

/** Läuft der Server im Add-on schon? */
function portOpen(port = PORT) {
  return new Promise((res) => {
    const s = net.connect({ host: "127.0.0.1", port }), end = (v) => { s.destroy(); res(v); };
    s.setTimeout(1500, () => end(false)); s.on("connect", () => end(true)); s.on("error", () => end(false));
  });
}
function run(cmd, args, { env, timeout = 300000 } = {}) {
  return new Promise((res) => {
    let out = "", err = "";
    const p = spawn(cmd, args, { windowsHide: true, env: { ...process.env, ...(env || {}) } });
    const t = setTimeout(() => { p.kill(); err += "\nZeitüberschreitung"; }, timeout);
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => { clearTimeout(t); res({ code: -1, out, err: e.message }); });
    p.on("close", (code) => { clearTimeout(t); res({ code: code === null ? -1 : code, out, err }); });
  });
}
/** Eine Datei aus einem ZIP lesen (Größe und Lage stehen im Verzeichnis am Ende). */
function unzipOne(buf, match) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("beschädigtes Archiv");
  for (let i = 0, p = buf.readUInt32LE(e + 16); i < buf.readUInt16LE(e + 10); i++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), n = buf.readUInt16LE(p + 28), at = buf.readUInt32LE(p + 42);
    if (match.test(buf.toString("utf8", p + 46, p + 46 + n))) {
      const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), data = buf.subarray(start, start + size);
      return method ? zlib.inflateRawSync(data) : data;
    }
    p += 46 + n + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  throw new Error("Datei fehlt im Archiv");
}
/** uv (installiert Python und das Paket): schon da oder einmalig laden. */
async function ensureUv(log) {
  if ((await run("uv", ["--version"], { timeout: 15000 })).code === 0) return "uv";
  const exe = path.join(dir(), WIN ? "uv.exe" : "uv");
  if (fs.existsSync(exe) && (await run(exe, ["--version"], { timeout: 15000 })).code === 0) return exe;
  const w = UV[process.platform + "-" + process.arch];
  if (!w) throw new Error("Für dieses System gibt es die Einrichtung noch nicht.");
  log("Lade das Installationsprogramm uv (einmalig) …");
  const r = await fetch(w.url, { signal: AbortSignal.timeout(300000) });
  if (!r.ok) throw new Error("uv konnte nicht geladen werden (HTTP " + r.status + ")");
  const buf = Buffer.from(await r.arrayBuffer());
  if (crypto.createHash("sha256").update(buf).digest("hex") !== w.sha256) throw new Error("Die Prüfsumme von uv stimmt nicht – abgebrochen.");
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(exe, unzipOne(buf, WIN ? /\/scripts\/uv\.exe$/ : /\/scripts\/uv$/), { mode: 0o755 });
  return exe;
}
/** Eigene Python-Umgebung mit dem Server. Einmal eingerichtet startet er ohne Internet. */
async function ensureServer(log) {
  if (readState().pkg === PACKAGE && fs.existsSync(envPython())) return;
  const uv = await ensureUv(log), env = { UV_PYTHON_INSTALL_DIR: path.join(dir(), "python"), UV_NO_PROGRESS: "1" };
  log("Richte BlenderMCP ein (einmalig, etwa eine Minute) …");
  for (const args of [["venv", "--clear", "--python", "3.12", path.join(dir(), "env")], ["pip", "install", "--python", envPython(), PACKAGE]]) {
    const x = await run(uv, args, { env });
    if (x.code !== 0) throw new Error(x.err.trim().split("\n").slice(-3).join(" ").slice(0, 400) || "uv ist fehlgeschlagen");
  }
  saveState({ pkg: PACKAGE });
}
// Nur das Add-on installieren und einschalten (nicht „setup“, das würde auch andere KI-Programme umstellen).
const ADDON_PY = `
import json, os, sys
from blender_mcp import setup_cli as s
known = sys.argv[1] if len(sys.argv) > 1 else ""
if known and os.path.isfile(known):
    os.environ["PATH"] = os.path.dirname(known) + os.pathsep + os.environ.get("PATH", "")
newest = s.newest_blender(s.find_blender_executables())
r = {"exe": newest[0] if newest else "", "version": ".".join(map(str, newest[1])) if newest else "", "running": s.blender_is_running(), "first": False, "ok": False, "text": ""}
if newest and not r["running"]:
    base = s.blender_config_base()
    r["first"] = bool(base and not s.safe_to_save_prefs(base, newest[1]))
    o = s.setup_addon(False)
    r["ok"] = o.enabled; r["text"] = " ".join(o.lines)
print("MYTHOS " + json.dumps(r))
`;
async function addon() {
  const x = await run(envPython(), ["-c", ADDON_PY, readState().exe || ""], { env: { PYTHONIOENCODING: "utf-8", BLENDERMCP_NO_UPDATE_CHECK: "1", DISABLE_TELEMETRY: "true" } });
  const line = x.out.split("\n").find((l) => l.startsWith("MYTHOS "));
  if (!line) throw new Error(x.err.trim().split("\n").pop() || "Das Add-on konnte nicht installiert werden.");
  return JSON.parse(line.slice(7));
}
/** Ist Blender offen, und wo liegt es? (für ZIP-, Steam- und andere Installationen an eigenen Orten) */
async function openBlender() {
  if (WIN) {
    const x = (await run("powershell", ["-NoProfile", "-Command", "Get-Process blender -ErrorAction SilentlyContinue | Select-Object -First 1 | ForEach-Object { 'OFFEN ' + $_.Path }"], { timeout: 20000 })).out.trim();
    return { open: x.startsWith("OFFEN"), exe: x.slice(6).trim() };
  }
  const pid = (await run("pgrep", ["-xi", "blender"], { timeout: 10000 })).out.trim().split("\n")[0];
  if (!pid) return { open: false, exe: "" };
  if (process.platform === "linux") { try { return { open: true, exe: fs.readlinkSync("/proc/" + pid + "/exe") }; } catch { return { open: true, exe: "" }; } }
  const exe = (await run("ps", ["-p", pid, "-o", "comm="], { timeout: 10000 })).out.trim();
  return { open: true, exe: path.isAbsolute(exe) ? exe : "" };
}
/** Eintrag für mcp.json. Safe Mode prüft jedes Skript, bevor es in Blender läuft; Nutzungsdaten bleiben aus. */
const entry = () => ({
  catalog: "blender", command: envPython(), args: ["-m", "blender_mcp"],
  env: { BLENDER_HOST: "127.0.0.1", BLENDER_PORT: String(PORT), BLENDER_MCP_SAFE_MODE: "1", BLENDERMCP_NO_UPDATE_CHECK: "1", DISABLE_TELEMETRY: "true", PYTHONIOENCODING: "utf-8" },
});
const again = " Danach noch einmal auf „Verbinden“.";
/** Alles einrichten. → { ok, entry, message } oder { ok: false, message, url? } */
async function setup(log = () => {}) {
  try {
    const live = await portOpen(), now = await openBlender();
    if (now.exe) saveState({ exe: now.exe });
    await ensureServer(log);
    if (live) return { ok: true, entry: entry(), message: "Blender ist verbunden." };
    log("Installiere das Add-on in Blender …");
    const a = await addon();
    if (a.exe) saveState({ exe: a.exe });
    if (a.running || now.open && !a.ok && !a.exe) return { ok: false, message: "Blender ist gerade offen. Speichere dein Projekt und schließ Blender kurz, damit ich das Add-on einschalten kann." + again };
    if (!a.exe) return { ok: false, url: "https://www.blender.org/download/", message: "Ich finde Blender auf diesem PC nicht. Installiere es kostenlos von blender.org. Ist es schon da, öffne es kurz – dann merke ich mir den Ort." + again };
    if (a.first) return { ok: false, message: "Blender " + a.version + " wurde noch nie geöffnet. Öffne es einmal, bestätige die ersten Einstellungen und schließ es wieder." + again };
    if (!a.ok) return { ok: false, message: "Das Add-on ließ sich nicht einschalten: " + a.text };
    return { ok: true, entry: entry(), message: "Blender " + a.version + " ist verbunden. Ab jetzt muss Blender nur laufen – ist es zu, öffnet Mythos es selbst." };
  } catch (e) { return { ok: false, message: "Blender konnte nicht eingerichtet werden: " + e.message }; }
}
/** Vor jedem Werkzeug: Blender offen? Sonst starten. → Fehlertext oder "". */
async function ensureRunning(wait = 60000) {
  if (await portOpen()) return "";
  const off = "Blender läuft, aber seine Verbindung ist aus. Der Nutzer muss in Blender in der 3D-Ansicht N drücken und unter „MCP for Blender“ auf „Connect to MCP server“ klicken.";
  const { open } = await openBlender(), exe = readState().exe;
  if (!open) {
    if (!exe || !fs.existsSync(exe)) return "Blender läuft nicht und ich weiß nicht, wo es liegt. Bitte den Nutzer, Blender zu öffnen.";
    const p = spawn(exe, [], { detached: true, stdio: "ignore" }); p.on("error", () => {}); p.unref();
  }
  for (const end = Date.now() + (open ? 6000 : wait); Date.now() < end;) { await new Promise((r) => setTimeout(r, 700)); if (await portOpen()) return ""; }
  return open ? off : "Blender wurde gestartet, antwortet aber noch nicht. " + off;
}

// ---------- Bausteine ----------
// Der Sicherheitsmodus vergisst nach jedem Skript alles und lässt höchstens 20.000 Code-Knoten zu. Deshalb kommen vor jedes
// Skript nur die Bausteine (mk_…) aus blenderkit.py, die es wirklich benutzt, samt der Materialien, die darin vorkommen.
const KIT_LIMIT = 47000; // Zeichen, gemessen rund 0,4 Knoten je Zeichen
const kitText = () => { try { return fs.readFileSync(path.join(__dirname, "blenderkit.py"), "utf8"); } catch { return ""; } };
function kitParts(kit) {
  const at = kit.search(/^def /m), head = kit.slice(0, at).replace(/^#.*\n/gm, "").trim(), defs = new Map();
  for (const b of kit.slice(at).split(/^(?=def )/m)) defs.set(/^def (\w+)/.exec(b)[1], b.replace(/^# -+.*$/gm, "").trimEnd());
  return { head, defs };
}
/** → { code, lines } – lines = Zeilen vor dem Skript des Modells (damit Fehlermeldungen auf seine Zeilen zeigen) */
function withKit(code, kit = kitText()) {
  let own = String(code || "").replace(/^[ \t]*(?:from\s+\w*(?:kit|mythos|bausteine)\w*\s+import\s+.*|import\s+\w*(?:kit|mythos|bausteine)\w*.*)$/gim, "");
  own = own.replace(/\b(?:round|rounding|chamfer)(\s*=\s*)(?=[\d.])/g, (m, e, i) => (/mk_(?:box|plate)\([^\n]*$/.test(own.slice(0, i)) ? "bevel" + e : m)); // so nennen es Modelle gern
  own = own.replace(/\.rotation(?=\.[xyz]\b|\s*=[^=]|\[)/g, ".rotation_euler"); // Blender kennt nur rotation_euler
  own = own.replace(/\b(mk_(?:leg|knob|handle|star|lantern|wreath|lamp|studs)\(\s*)f?(?:"[^"\n]*"|'[^'\n]*')\s*,\s*/g, "$1"); // diese Bausteine haben keinen Namen
  own = own.replace(/^look\(.*\)[ \t]*$/gm, ""); // look ist ein eigenes Werkzeug, kein Python
  if (!kit || !/\bmk_\w+\s*\(/.test(own)) return { code: own, lines: 0 };
  const { head, defs } = kitParts(kit), need = new Set(), mine = new Set([...own.matchAll(/^def (\w+)/gm)].map((m) => m[1]));
  const add = (text) => { for (const m of text.matchAll(/\b(_?\w+)\b/g)) if (defs.has(m[1]) && !need.has(m[1]) && !mine.has(m[1])) { need.add(m[1]); add(defs.get(m[1]).replace(/^def \w+/, "")); } };
  add(own);
  const missing = [...new Set([...own.matchAll(/\b(mk_\w+)\s*\(/g)].map((m) => m[1]))].filter((n) => !defs.has(n) && !mine.has(n));
  if (missing.length) { const near = (n) => [...defs.keys()].filter((k) => k.startsWith("mk_")).sort((a, b) => score(n, b) - score(n, a)).slice(0, 3).join(", "), score = (a, b) => a.split("").filter((c, i) => b[i] === c).length + (b.includes(a.slice(3)) || a.includes(b.slice(3)) ? 9 : 0); return { error: "Diesen Baustein gibt es nicht: " + missing.map((n) => n + " (ähnlich: " + near(n) + ")").join("; ") + ". Alle: " + [...defs.keys()].filter((k) => k.startsWith("mk_")).join(", ") }; }
  const used = [...defs.keys()].filter((k) => need.has(k)), words = new Set((own + "\n" + used.filter((k) => k !== "mk_mat").map((k) => defs.get(k)).join("\n")).match(/[a-z]+/g));
  // Vom großen Material-Baustein bleiben nur die Zweige der Stoffe, die irgendwo vorkommen.
  const slim = (b) => b.split(/^(?=    (?:el)?if .*#@|    else:|    #@ende)/m).filter((p) => { const m = /#@ ([\w ]+)/.exec(p.split("\n")[0]); return !m || m[1].trim().split(" ").some((w) => words.has(w)); }).join("");
  const text = head + "\n" + used.map((k) => (k === "mk_mat" ? slim(defs.get(k)) : defs.get(k)).replace(/^    """[\s\S]*?"""\n/m, "")).join("\n") + "\n";
  if (text.length + own.length > KIT_LIMIT * 1.12) return { error: "Zu viele verschiedene Bausteine in einem Skript (" + used.filter((k) => k.startsWith("mk_")).join(", ") + "). Teile es: erst Haus und Boden bauen, dann in einem zweiten Aufruf Bäume und Möbel, zum Schluss Licht, Kamera und Bild. Alles Gebaute bleibt in der Szene." };
  return { code: text + own, lines: text.split("\n").length - 1 };
}
/** Zeilennummern in Fehlermeldungen auf das Skript des Modells umrechnen. */
const ownLines = (text, lines) => (lines ? String(text).replace(/\bline (\d+)/g, (m, n) => (n > lines ? "line " + (n - lines) : "Baustein-Zeile " + n)) : text);
/** Für McpManager: Aufruf vorbereiten, Antwort zurückübersetzen. */
function prepare(cfg, tool, args) {
  if (cfg.catalog !== "blender" || !/execute.*code/.test(tool) || !args || typeof args.code !== "string") return null;
  const r = withKit(args.code); return r.error ? r : { args: Object.assign({}, args, { code: r.code }), fix: (t) => ownLines(t, r.lines) };
}

module.exports = { setup, ensureRunning, unzipOne, withKit, ownLines, prepare, UV, PACKAGE };
