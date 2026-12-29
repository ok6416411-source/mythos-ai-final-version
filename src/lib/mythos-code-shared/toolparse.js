// ---------- Werkzeug-Blöcke robust lesen (CLI, Desktop-App: Haupt- und Fensterprozess) ----------
// Wird roh über den Platzhalter TOOL_PARSE eingefügt. Keine Abhängigkeiten.
// Modelle schreiben Aufrufe nicht immer sauber: fehlendes </tool>, <tool_call> statt <tool>, ```json-Zäune,
// {"name":…,"arguments":{…}} statt flacher Felder, echte Zeilenumbrüche in Strings oder abgeschnittenes JSON.
// Nichts davon darf als Rohtext im Chat landen.

const TOOL_NAMES = ["run", "start", "logs", "stop", "serve", "check", "verify", "publish", "read", "edit", "write", "search", "glob", "ls", "websearch", "fetch", "cloud", "todo", "video", "skill", "image", "github"];
const TOOL_OPEN_RE = /<(tool_call|tool_use|tool)(?:\s[^>]*)?>/i;
// Ein ganzer Block – auch nicht geschlossen (dann bis zum Textende).
const TOOL_BLOCK_RE = /<(tool_call|tool_use|tool)(?:\s[^>]*)?>[\s\S]*?(?:<\/\1\s*>|$)/gi;

/** Alle Werkzeug-Blöcke und verwaiste End-Tags entfernen. */
function stripToolBlocks(text) {
  return String(text || "").replace(TOOL_BLOCK_RE, "").replace(/<\/(?:tool_call|tool_use|tool)\s*>/gi, "");
}

/** Erstes JSON-Objekt im Text herausschneiden. Rohe Zeilenumbrüche in Strings werden escaped,
 *  abgeschnittenes JSON wird geschlossen. → { json, complete } oder null. */
function jsonObjectAt(s) {
  const start = s.indexOf("{");
  if (start < 0) return null;
  let out = "", inStr = false, esc = false;
  const stack = [];
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) { esc = false; out += ch; continue; }
      if (ch === "\\") { esc = true; out += ch; continue; }
      if (ch === '"') { inStr = false; out += ch; continue; }
      out += ch === "\n" ? "\\n" : ch === "\r" ? "\\r" : ch === "\t" ? "\\t" : ch;
      continue;
    }
    if (ch === '"') { inStr = true; out += ch; continue; }
    if (ch === "{" || ch === "[") stack.push(ch === "{" ? "}" : "]");
    else if (ch === "}" || ch === "]") { stack.pop(); out += ch; if (!stack.length) return { json: out, complete: true, end: i + 1 }; continue; }
    out += ch;
  }
  // Abgeschnitten: offenen String und Klammern schließen, hängendes Komma/Doppelpunkt weg.
  if (esc) out = out.slice(0, -1);
  if (inStr) out += '"';
  out = out.replace(/[,:]\s*$/, "");
  while (stack.length) out += stack.pop();
  return { json: out, complete: false };
}

// ---------- Dateien roh schreiben ----------
// <tool name="write" path="a.js"> … Inhalt genau so, wie er in der Datei stehen soll … </tool>
// Code als JSON-Text zu verpacken kostete ganze Dateien (ein ungeschütztes " genügte) und machte aus '\n' im Code echte Umbrüche.
const RAW_HINT = "Schick ihn noch einmal vollständig. Dateien schreibst du roh, ohne JSON: <tool name=\"write\" path=\"datei.js\">, darunter der Inhalt, dann </tool>. Änderungen: <tool name=\"edit\" path=\"datei.js\"> mit <<<<<<< ALT, =======, >>>>>>> NEU. Alle anderen Werkzeuge als gültiges JSON in <tool>…</tool>";
const RAW_EDIT_RE = /^[ \t]*<{5,9}[^\n]*\n([\s\S]*?)^[ \t]*={5,9}[ \t]*\r?\n([\s\S]*?)^[ \t]*>{5,9}[^\n]*$/gm;
const RAW_CHUNK_RE = /^[ \t]*<{5,9}[^\n]*\n([\s\S]*?)^[ \t]*>{5,9}[^\n]*$/gm;
/** Blöcke eines edit lesen. Mit überzähligen Trennzeilen (ALT ======= ALT ======= NEU) ist der letzte Teil der neue Text;
    welcher der übrigen der alte ist, entscheidet editFile an der echten Datei. Trennzeilen landen so nie im Code. */
function rawEdits(body, path) {
  const cut = (x) => x.replace(/\r?\n$/, "");
  if (/\.(?:md|mdx|markdown|rst|txt|adoc)$/i.test(path)) return [...body.matchAll(RAW_EDIT_RE)].map((m) => ({ old: cut(m[1]), new: cut(m[2]) }));
  return [...body.matchAll(RAW_CHUNK_RE)].map((m) => {
    const parts = m[1].split(/^[ \t]*={5,9}[ \t]*(?:\r?\n|$)/m); if (parts.length < 2) return null;
    const e = { old: cut(parts[0]), new: cut(parts[parts.length - 1]) };
    if (parts.length > 2) e.alts = parts.slice(1, -1).map(cut);
    return e;
  }).filter(Boolean);
}
const tagAttr = (tag, key) => { const m = new RegExp("\\b" + key + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", "i").exec(tag); return m ? (m[1] !== undefined ? m[1] : m[2]) : ""; };
/** Echte Umbrüche im JSON-Text heißen: Das Modell hat den Code roh hineingeschrieben. Dann gehören \n und \d zum Code. */
function rawInside(s) {
  if (/[^\\]"/.test(s)) return s; // Auch Anführungszeichen stehen roh da: nichts anfassen.
  const lone = /(?:^|[^\\])\\[^"\\/]/.test(s);
  return s.replace(/\\(["\\])/g, (m, c) => (c === "\\" && lone ? m : c));
}
const mostlyRaw = (s) => { const real = (s.match(/\n/g) || []).length; return real > 0 && real > (s.match(/(?:^|[^\\])\\n/g) || []).length; };
/** Roh geschriebener Aufruf ab `rest` (Text hinter dem öffnenden Tag). → { tool, error, end } oder null (dann ist es normales JSON). */
function rawCallAt(tag, rest) {
  const close = /<\/tool\s*>(?=[ \t]*(?:\r?\n|$|<tool[\s>]))/i.exec(rest) || /<\/tool\s*>/i.exec(rest), end = close ? close.index + close[0].length : 0;
  let body = close ? rest.slice(0, close.index) : rest;
  let name = tagAttr(tag, "name").toLowerCase(), path = tagAttr(tag, "path") || tagAttr(tag, "file"), all = tagAttr(tag, "all");
  // Gemischt: Kopf als JSON ohne Inhalt, der Inhalt roh dahinter.
  const head = path ? null : /^\s*(\{\s*"name"\s*:\s*"(?:write|edit)"\s*,\s*"path"\s*:\s*"(?:[^"\\]|\\.)+"\s*(?:,\s*"all"\s*:\s*true\s*)?\})[ \t]*/.exec(body);
  if (head) { const j = JSON.parse(head[1]); name = j.name; path = j.path; all = j.all ? "true" : ""; body = body.slice(head[0].length); if (close && !body.trim()) return { tool: null, error: "Im " + name + " für " + path + " fehlt der Inhalt.", end }; }
  // Halb JSON, halb roh: {"name":"write","path":"a.js","content":const x = 1; …  oder  {"name":"edit","path":"a.js" <<<<<<< ALT …
  if (!path) {
    const w = /^\s*\{\s*"name"\s*:\s*"write"\s*,\s*"path"\s*:\s*"((?:[^"\\]|\\.)+)"\s*,\s*"content"\s*:[ \t]*(?=[^\s"])/.exec(body), e = /^\s*\{\s*"name"\s*:\s*"edit"\s*,\s*"path"\s*:\s*"((?:[^"\\]|\\.)+)"\s*(,\s*"all"\s*:\s*"?true"?\s*)?[,}]?\s*(?=<{5,9})/.exec(body);
    if (w && close && !/^(?:null|true|false|\d+)\s*\}?\s*$/.test(body.slice(w[0].length))) {
      let code = body.slice(w[0].length).replace(/\s+$/, "\n"); const opens = (code.match(/\{/g) || []).length, closes = (code.match(/\}/g) || []).length;
      if (closes === opens + 1) code = code.replace(/\s*\}\s*$/, "\n"); // die Klammer gehört zur JSON-Hülle
      return { tool: { name: "write", path: w[1].replace(/\\\\/g, "\\"), content: code }, error: "", end };
    }
    if (e) { name = "edit"; path = e[1].replace(/\\\\/g, "\\"); all = e[2] ? "true" : ""; body = body.slice(e[0].length); }
  }
  if (path && (name === "write" || name === "edit")) {
    if (/^\s*\{\s*"(?:name|content|old|edits)"\s*:/.test(body)) { try { const j = JSON.parse(body); if (j.content !== undefined || j.old !== undefined || j.edits) return { tool: Object.assign({ name, path }, j), error: "", end }; } catch { /* dann ist es Dateiinhalt */ } }
    if (!close) return { tool: null, error: "Der Werkzeug-Aufruf " + name + " ist abgeschnitten.", end: 0 };
    body = body.replace(/^[ \t]*\r?\n/, "").replace(/\n[ \t]+$/, "\n");
    if (!/\.(?:md|mdx|markdown)$/i.test(path)) { const f = /^\s*```[\w+#.-]*[ \t]*\n([\s\S]*?\n)```\s*$/.exec(body); if (f) body = f[1]; }
    if (name === "write") return { tool: { name, path, content: body }, error: "", end };
    const from = parseInt(tagAttr(tag, "from"), 10), to = parseInt(tagAttr(tag, "to"), 10) || from, edits = rawEdits(body, path);
    // Zeilen ersetzen: <tool name="edit" path="…" from="12" to="15">neuer Text</tool>
    if (!edits.length && from > 0 && !/^[ \t]*(?:<{5,9}|={5,9}|>{5,9})/m.test(body)) return { tool: { name, path, from, to, new: body.replace(/\r?\n$/, "") }, error: "", end };
    if (!edits.length) return { tool: null, error: "Im edit fehlt der Block mit altem und neuem Text (<<<<<<< ALT, =======, >>>>>>> NEU).", end };
    const t = edits.length > 1 || edits[0].alts ? { name, path, edits } : { name, path, old: edits[0].old, new: edits[0].new };
    if (/^(?:true|1|ja)$/i.test(all)) t.all = true;
    return { tool: t, error: "", end };
  }
  // JSON-Hülle, aber der Code steht roh darin.
  if (!close) return null;
  const w = /^\s*(?:```[a-z]*\s*)?\{\s*"name"\s*:\s*"write"\s*,\s*"path"\s*:\s*"((?:[^"\\]|\\.)+)"\s*,\s*"content"\s*:\s*"([\s\S]*)"\s*\}\s*(?:```\s*)?$/.exec(body);
  if (w && mostlyRaw(w[2])) return { tool: { name: "write", path: w[1].replace(/\\\\/g, "\\"), content: rawInside(w[2]) }, error: "", end };
  const e = /^\s*(?:```[a-z]*\s*)?\{\s*"name"\s*:\s*"edit"\s*,\s*"path"\s*:\s*"((?:[^"\\]|\\.)+)"\s*,\s*"old"\s*:\s*"([\s\S]*?)"\s*,\s*"new"\s*:\s*"([\s\S]*)"\s*(?:,\s*"all"\s*:\s*(true|false)\s*)?\}\s*(?:```\s*)?$/.exec(body);
  if (e && !/"\s*,\s*"(?:old|new)"\s*:\s*"/.test(e[3]) && mostlyRaw(e[2] + e[3])) {
    // Alt und neu stammen aus derselben Hand: gemeinsam entscheiden, wie sie geschützt sind.
    const both = rawInside(e[2] + "\u0000" + e[3]).split("\u0000"), t = { name: "edit", path: e[1].replace(/\\\\/g, "\\"), old: both[0], new: both[1] };
    if (e[4] === "true") t.all = true; return { tool: t, error: "", end };
  }
  return null;
}
/** Der gerade offene Aufruf einer laufenden Antwort (für die Live-Anzeige) oder null. */
function openCall(full) {
  const s = String(full || ""), open = [...s.matchAll(/<(tool(?:_call|_use)?)(?:\s[^>]*)?>/gi)].pop();
  if (!open || s.indexOf("</" + open[1] + ">", open.index) >= 0) return null;
  const body = s.slice(open.index + open[0].length), get = (k) => { const m = body.match(new RegExp('"' + k + '"\\s*:\\s*"([^"\\\\]{0,120})')); return tagAttr(open[0], k) || (m ? m[1] : ""); };
  return { name: get("name"), path: get("path"), cmd: get("cmd"), size: body.length };
}

/** Ersten Werkzeug-Aufruf aus einer Antwort lesen.
 *  → { tool: {name, …} | null, error: string | "", text: sichtbarer Text ohne Werkzeug-Blöcke } */
function parseToolBlock(out) {
  out = String(out || "");
  const text = stripToolBlocks(out).trim();
  const m = TOOL_OPEN_RE.exec(out);
  if (!m) {
    // Manche Modelle vergessen die <tool>-Marke und schreiben nur das JSON – dann trotzdem ausführen statt anzeigen.
    const kit = typeof globalThis !== "undefined" && globalThis.MythosKit, c = kit && kit.findCall(out, TOOL_NAMES.concat("mcp", "pc", "bild_erstellen"));
    if (!c || !c.name) return { tool: null, error: "", text };
    return Object.assign(parseToolBlock("<tool>" + out.slice(c.start, c.end).replace(/```[a-z_-]*/gi, "") + "</tool>"), { text: (out.slice(0, c.start) + out.slice(c.end)).trim() });
  }
  let body = out.slice(m.index + m[0].length);
  const direct = rawCallAt(m[0], body); if (direct) return { tool: direct.tool, error: direct.error, text };
  // Nur ein Zaun VOR dem JSON kommt weg: In einer geschriebenen README gehören ``` und auch „</tool>“ zum Inhalt.
  body = body.replace(/^\s*```[a-z]*\s*/i, "");
  let raw = jsonObjectAt(body);
  if (!raw || !raw.complete) { const end = body.search(/<\/(?:tool_call|tool_use|tool)\s*>/i); if (end >= 0) raw = jsonObjectAt(body.slice(0, end)); }
  if (!raw) return { tool: null, error: "Im Werkzeug-Block steht kein JSON-Objekt.", text };
  let t;
  try { t = JSON.parse(raw.json); } catch (e) { return { tool: null, error: "Werkzeug-JSON ungültig (" + e.message + ").", text }; }
  if (!t || typeof t !== "object" || Array.isArray(t)) return { tool: null, error: "Werkzeug-JSON muss ein Objekt sein.", text };
  // Name auch aus <tool name="…"> oder anderen üblichen Feldern.
  const attr = m[0].match(/\bname\s*=\s*["']([^"']+)["']/i);
  if (typeof t.name !== "string") t.name = String(t.tool_name || t.function || (attr && attr[1]) || (/<(?:tool_name|name|function)>\s*([\w.-]+)\s*</i.exec(body) || [])[1] || "");
  // {"name":"x","arguments":{…}} / "input" / "parameters" / "args" flach machen (bei MCP: nach "args").
  for (const k of ["arguments", "input", "parameters", "args"]) {
    const a = t[k];
    if (!a || typeof a !== "object" || Array.isArray(a)) continue;
    if (t.name === "mcp") { if (k !== "args") { delete t[k]; if (!t.args) t.args = a; } continue; }
    delete t[k]; for (const x of Object.keys(a)) if (!(x in t)) t[x] = a[x];
  }
  // mcp__server__tool (Hook-Schreibweise) → MCP-Aufruf.
  const mm = t.name.match(/^mcp__(.+?)__(.+)$/);
  if (mm) { const { name, ...rest } = t; t = { name: "mcp", server: mm[1], tool: mm[2], args: rest.args || rest }; }
  t.name = t.name.trim();
  if (t.name === "bild_erstellen") t.name = "image";
  if (!t.name) return { tool: null, error: "Im Werkzeug-Block fehlt \"name\".", text };
  // Abgeschnittene Aufrufe nicht ausführen (sonst z. B. halbe Dateien) – außer harmlose wie todo.
  if (!raw.complete && t.name !== "todo") return { tool: null, error: "Der Werkzeug-Aufruf " + t.name + " ist abgeschnitten.", text };
  return { tool: t, error: "", text };
}

/** Alle Aufrufe einer Antwort in Reihenfolge. Modelle schreiben oft mehrere Schritte auf einmal (Datei, Datei, starten).
 *  Früher lief nur der erste, der Rest ging verloren und das Modell hielt ihn für erledigt.
 *  → { calls: [{tool|null, error}], text: nur was VOR dem letzten Werkzeug steht, said: gekürzte Antwort für den Verlauf }
 *  Text hinter dem letzten Aufruf („Alles getestet ✓“) ist geschrieben, bevor es ein Ergebnis gab: weder zeigen noch merken. */
function parseToolBlocks(out) {
  out = String(out || "");
  const first = parseToolBlock(out);
  if (!first.tool && !first.error) return { calls: [], text: first.text, said: out };
  if (!TOOL_OPEN_RE.test(out)) return { calls: [first], text: first.text, said: out };
  const calls = [], says = []; let at = 0;
  while (calls.length < 16) {
    const rest = out.slice(at), m = TOOL_OPEN_RE.exec(rest);
    if (!m) break;
    says.push(rest.slice(0, m.index));
    const from = m.index + m[0].length, direct = rawCallAt(m[0], rest.slice(from));
    if (direct) { calls.push({ tool: direct.tool, error: direct.error }); at += direct.end ? from + direct.end : rest.length; if (direct.error) break; continue; }
    const raw = jsonObjectAt(rest.slice(from));
    // Ende hinter dem JSON suchen: „</tool>“ darf auch IN einer geschriebenen Datei vorkommen.
    const after = from + (raw && raw.end ? raw.end : 0), close = /<\/(?:tool_call|tool_use|tool)\s*>/i.exec(rest.slice(after));
    const next = TOOL_OPEN_RE.exec(rest.slice(after)), end = close && (!next || close.index < next.index) ? after + close.index + close[0].length : next ? after + next.index : raw && raw.end ? after : rest.length;
    if (raw && raw.end) { const c = parseToolBlock(m[0] + rest.slice(from, after)); calls.push({ tool: c.tool, error: c.error }); }
    else calls.push({ tool: null, error: parseToolBlock(rest.slice(m.index)).error || "Der Werkzeug-Aufruf ist abgeschnitten." });
    at += Math.max(end, m.index + 1);
    if (calls[calls.length - 1].error) break;
  }
  return { calls, text: stripToolBlocks(says.join("\n")).replace(/\n{3,}/g, "\n\n").trim(), said: out.slice(0, at) };
}
/** Muss nach diesem Ergebnis erst nachgedacht werden, bevor die nächsten Schritte derselben Antwort laufen? */
const stopsBatch = (t, result) => /^\s*(?:FEHLER|BLOCKIERT|Vom Nutzer abgelehnt)/.test(String(result || "")) || /^(?:check|verify)$/.test(t.name) && /ERGEBNIS: ✗/.test(result) || t.name === "run" && /(?:^|\n)\(?(?:Exit|Exit-Code|exit code)[: ]+[1-9]/i.test(String(result || "").slice(-400));
/** Ergebnisse derselben Antwort zu einer Nachricht zusammenfassen. */
function foldResults(history) {
  for (let i = history.length - 1; i > 0; i--) {
    const b = history[i], a = history[i - 1], is = (m) => m.role === "user" && typeof m.content === "string" && m.content.startsWith("Werkzeug-Ergebnis");
    if (!is(b)) { if (i === history.length - 1) return; break; }
    if (!is(a) || !b.batch) break;
    a.content += "\n\n" + b.content; if (b.images) { a.images = b.images; a.shot = b.shot; } history.splice(i, 1);
  }
  history.forEach((m) => { delete m.batch; });
}

/** Prüfen, ob es das Werkzeug wirklich gibt. extra = { mcp: [{ server, tools: [Namen] }], browser: bool }.
 *  → "" wenn ok, sonst eine Erklärung fürs Modell (mit der Liste, was es gibt). */
function toolProblem(t, extra) {
  extra = extra || {};
  const mcp = extra.mcp || [];
  const avail = TOOL_NAMES.concat(mcp.length ? ["mcp"] : [], extra.browser ? ["browser"] : [], extra.pc ? ["pc"] : []);
  const list = "Verfügbar sind nur: " + avail.join(", ") + (mcp.length ? " · MCP: " + mcp.map((s) => s.server + " (" + s.tools.join(", ") + ")").join("; ") : " · keine MCP-Connectoren verbunden") + ".";
  const tail = " Erfinde keine Werkzeuge. Wenn etwas damit nicht geht, sag das dem Nutzer kurz und mach mit dem Rest weiter.";
  if (t.name === "mcp") {
    const s = mcp.find((x) => x.server === t.server) || mcp.find((x) => String(x.server).toLowerCase() === String(t.server || "").toLowerCase());
    if (!s) return "FEHLER: MCP-Server „" + (t.server || "?") + "“ ist nicht verbunden. " + list + tail;
    t.server = s.server;
    if (!s.tools.includes(t.tool)) return "FEHLER: MCP-Werkzeug „" + t.tool + "“ gibt es bei " + s.server + " nicht. " + list + tail;
    return "";
  }
  if (t.name === "pc") return extra.pc ? "" : "FEHLER: Die PC-Steuerung gibt es nur in Mythos Code unter Windows. " + list + tail;
  if (t.name === "browser") return extra.browser ? "" : "FEHLER: Das Browser-Plugin ist nicht verbunden. " + list + tail;
  return TOOL_NAMES.includes(t.name) ? "" : "FEHLER: Werkzeug „" + t.name + "“ gibt es nicht. " + list + tail;
}

// Befehle, die nicht von selbst enden (Dev-Server, Watcher, Bots) → im Hintergrund statt mit run.
const SERVER_RES = [
  /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:dev|start|serve|preview|watch)\b(?!\s*:?\s*(?:build|test))/i,
  /\b(?:npx\s+|bunx\s+)?vite(?:\s+(?:dev|serve|preview))?(?:\s+--?\w[\w-]*(?:[ =]\S+)?)*\s*(?:$|[;&|])/i,
  /\b(?:next|nuxt|nuxi|astro|remix|gatsby)\s+(?:dev|start|develop|preview)\b/i,
  /\b(?:webpack(?:-dev-server|\s+serve)|react-scripts\s+start|ng\s+serve|vue-cli-service\s+serve|parcel(?!\s+build)\b)/i,
  /\b(?:live-server|http-server|lite-server|browser-sync)\b|\bnpx\s+serve\b|\bserve\s+(?:-[sl]\b|\.|\S*dist|\S*build|\S*public)/i,
  /\b(?:nodemon|ts-node-dev|tsx\s+watch|node\s+--watch)\b|\s--watch\b/i,
  /\bpython\d?(?:\.exe)?\s+-m\s+http\.server\b|\bphp\s+-S\b|\bflask\s+run\b|\buvicorn\b|\bgunicorn\b|\bmanage\.py\s+runserver\b|\brails\s+s(?:erver)?\b|\b(?:jekyll|hugo)\s+serve(?:r)?\b/i,
  /\bnode\s+(?:\S*[\\/])?(?:server|app|index|bot)\.(?:c|m)?js\b/i,
  /\belectron\s+\./i,
];
const looksLikeServer = (cmd) => SERVER_RES.some((re) => re.test(String(cmd || "")));

/** Antwort sieht aus wie eine Schritt-für-Schritt-Anleitung zum Selbermachen (statt erledigter Arbeit)? */
function looksLikeTutorial(text) {
  const t = String(text || "");
  const steps = (t.match(/^\s*(?:\d+[.)]|schritt\s*\d+|step\s*\d+)/gim) || []).length;
  const shell = /```(?:bash|sh|shell|cmd|powershell|ps1|bat|console)?\s*\n\s*(?:npm|npx|pip|pip3|python|py|pyinstaller|node|yarn|pnpm|git|cargo|go|dotnet|mvn|gradle|winget|choco|cd|mkdir|electron-builder)\b/i.test(t);
  const youDo = /\b(?:führe|öffne|installiere|gib|tippe|kopiere|speichere|erstelle|lade)\b[^.\n]{0,60}\b(?:aus|ein|dann|folgende|den befehl|im terminal|die datei)\b|\bdu (?:musst|kannst|solltest)\b/i.test(t);
  return (shell && (steps >= 2 || youDo)) || (steps >= 3 && youDo);
}
// Gegen oberflächliche Arbeit: Hat Mythos nach seinen Änderungen wirklich geprüft?
const WEB_FILE_RE = /\.(?:html?|css|s[ac]ss|jsx?|tsx?|mjs|vue|svelte)$/i;
// Reine Textdateien (Notizen, Listen) lassen sich nicht bauen oder testen und brauchen keine Selbstprüfung.
const DOC_FILE_RE = /\.(?:md|markdown|txt|csv|rtf|srt|vtt)$/i;
const FERTIG_RE = /^[\s[(*]*fertig[\s\])*.!✓]*$/i;
const FERTIG_HINWEIS = "\nIst schon alles erledigt und hast du seitdem nichts geändert, antworte NUR mit [FERTIG]: Deine letzte Antwort steht schon im Chat, wiederhole sie nicht.";
function verifyTracker() {
  const st = { changed: false, web: false, verified: false, checked: false, nudges: 0, acted: false, tutorNudged: false, edits: new Map(), tweaks: new Map(), lastPath: "", log: [], lines: 0 };
  // Nur Zahlen geändert? (z. B. Kamera 8 → 12 → 6 …) – Zeichen für Raten statt Rechnen.
  const numbersOnly = (a, b) => { const strip = (x) => String(x || "").replace(/-?\d+(?:\.\d+)?/g, "#").replace(/\s+/g, " ").trim(); return !!a && !!b && a !== b && strip(a) === strip(b); };
  const editPairs = (t) => (Array.isArray(t.edits) ? t.edits : [{ old: t.old, new: t.new }]).filter((e) => e && typeof e.old === "string");
  return {
    /** Oberster Projektordner der zuletzt geänderten Datei, relativ zum Arbeitsordner (z. B. "MeinSpiel") – oder "". */
    projectDir() { const p = String(st.lastPath || "").replace(/\\/g, "/").replace(/^\.\//, ""); return /^[^/:]+\/./.test(p) && !/^\.\.?\//.test(p) ? p.split("/")[0] : ""; },
    /** Dreht Mythos an derselben Datei im Kreis? → "" oder Grund zum Anhalten. */
    stuck() {
      for (const [p, n] of st.tweaks) if (n >= 8) return "Ich habe " + n + "-mal nur Zahlen in " + p + " verstellt, ohne dass es sicher besser wurde.";
      for (const [p, n] of st.edits) if (n >= 16) return "Ich habe " + p + " jetzt " + n + "-mal geändert.";
      return "";
    },
    /** Für die Abnahme: geänderte Dateien (neueste zuerst), Umfang und echte Ergebnisse. */
    files() { return [...st.edits.keys()].reverse().filter((p) => !/(?:^|[\\/])mythos-(?:spiel|film|web)\.js$|\.(?:png|jpe?g|webp|gif|mp3|mp4|wav|zip|exe|ico|woff2?)$/i.test(p)).slice(0, 14); },
    lines() { return st.lines; },
    evidence() { return st.log.slice(-26); },
    /** Hat Mythos vor dem Werkzeug etwas gesagt? Nach zwei stummen Schritten daran erinnern, damit der Nutzer immer weiß, was passiert. */
    said(text) {
      st.quiet = String(text || "").replace(/\s+/g, " ").trim().length > 12 ? 0 : (st.quiet || 0) + 1;
      return st.quiet && st.quiet % 2 === 0 ? "\n\n(Der Nutzer sieht gerade nur Werkzeuge. Schreib vor den nächsten Block ein bis zwei Sätze, wie ein Kollege, der laut mitdenkt: Was zeigt dieses Ergebnis, mit Zahl oder Stelle, und was tust du deshalb jetzt?)" : "";
    },
    /** Merkt sich den Schritt. Gibt einen Hinweis zurück, wenn Mythos sich im Kreis dreht (sonst ""). */
    note(t, result) {
      if (t.name !== "todo") st.acted = true;
      if (!/^(?:todo|skill|ls|glob|search|read)$/.test(t.name)) {
        const what = t.cmd || t.url || t.path || t.query || t.tool || "", r = String(result || "").trim(), big = /^(?:run|check|verify|logs|mcp)$/.test(t.name) ? 1800 : 260;
        st.log.push("[" + t.name + "] " + String(what).slice(0, 300) + (t.steps ? " steps: " + JSON.stringify(t.steps).slice(0, 400) : "") + "\n→ " + (r.length <= big ? r : r.slice(0, Math.floor(big * .35)) + " … " + r.slice(-Math.floor(big * .65))));
        const n = (x) => String(x || "").split("\n").length;
        if (t.name === "write") st.lines += n(t.content); else if (t.name === "edit") st.lines += t.from ? n(t.new) : editPairs(t).reduce((a, e) => a + n(e.new), 0);
      }
      let hint = "";
      try {
        const key = JSON.stringify(t).slice(0, 2000), bad = /^(?:FEHLER|BLOCKIERT)|(?:^|\n)Exit: [1-9]|ERGEBNIS: ✗|⚠ SYNTAXFEHLER/.test(String(result || ""));
        st.seen = st.seen || new Map();
        // Lesen zwischen zwei Fehlschlägen ist kein Fortschritt: Der Zähler bleibt stehen.
        st.fails = bad ? (st.fails || 0) + 1 : /^(?:read|ls|glob|search|todo|skill)$/.test(t.name) ? st.fails || 0 : 0;
        const n = (st.seen.get(key) || 0) + 1; st.seen.set(key, n);
        if (t.name !== "todo" && t.name !== "logs" && n === 3) hint = "\n\n(Hinweis: Genau diesen Aufruf hast du jetzt 3-mal gemacht – das Ergebnis ändert sich nicht. Ändere deinen Ansatz: andere Datei/Stelle ansehen, anders suchen oder die Ursache neu überdenken.)";
        else if (n > 4 && t.name !== "todo" && t.name !== "logs") hint = "\n\n(STOPP: Du wiederholst denselben Aufruf. Tu jetzt etwas ANDERES.)";
        else if (bad && t.name === "edit" && st.fails === 3) hint = "\n\n(Hinweis: 3 Änderungen an dieser Stelle sind gescheitert. Such nicht weiter nach passendem Text: Lies die Stelle einmal mit read und ersetze sie nach Zeilennummern: <tool name=\"edit\" path=\"" + t.path + "\" from=\"12\" to=\"30\">, darunter nur der neue Text, dann </tool>.)";
        else if (bad && st.fails === 4) hint = "\n\n(Hinweis: 4 Fehlschläge in Folge. Halte kurz an: Was genau sagt die Fehlermeldung? Welche Annahme ist falsch? Lies die betroffene Datei frisch mit read, such die Fehlermeldung ggf. per websearch und wähle einen grundlegend anderen Weg.)";
        // Dieselbe Meldung überlebt mehrere Änderungen: Dann stimmt oft die Erwartung im eigenen Test nicht.
        if (bad && t.name === "run") {
          st.same = st.same || new Map();
          const lines = [...new Set(String(result).split("\n").map((l) => l.trim()).filter((l) => l.length > 8 && /FEHLER|Fail|✗|✖|not ok|AssertionError|Expected|erwartet|Error:/i.test(l)))].slice(0, 12);
          for (const l of lines) {
            const k = l.slice(0, 160), c = (st.same.get(k) || 0) + 1; st.same.set(k, c);
            if (hint || (c !== 2 && c !== 4)) continue;
            hint = c === 2 ? "\n\n(Hinweis: Diese Meldung ist trotz deiner Änderung geblieben: „" + k + "“. Nicht weiter dieselben Dateien lesen. Rechne genau diesen Fall einmal Schritt für Schritt nach dem Auftrag nach und vergleiche: Ist der CODE falsch oder die ERWARTUNG im Test? Es gilt der Auftrag. Ändere dann nur das, was falsch ist.)"
              : "\n\n(STOPP: Zum 4. Mal dieselbe Meldung: „" + k + "“. Lass dir für genau diesen Fall die Zwischenwerte ausgeben (kleiner Befehl mit console.log oder print), schreib in einem Satz, an welcher Stelle der Wert zum ersten Mal vom Auftrag abweicht, und behebe nur diese Stelle, im Code oder im Test.)";
          }
        }
      } catch { /* nie stören */ }
      st.lastHint = hint;
      const report = String(result || "");
      const failed = /(?:^|\n)(?:FEHLER|BLOCKIERT|Vom Nutzer|Exit: [1-9])|ERGEBNIS: ✗|⚠ SYNTAXFEHLER/.test(report);
      const ok = !!report.trim() && !failed;
      if ((t.name === "write" || t.name === "edit") && ok) {
        if (!DOC_FILE_RE.test(String(t.path || ""))) { st.changed = true; st.verified = false; } if (WEB_FILE_RE.test(String(t.path || ""))) { st.web = true; st.checked = false; }
        const p = String(t.path || ""); st.lastPath = p;
        st.edits.set(p, (st.edits.get(p) || 0) + 1); if (st.seen) for (const k of [...st.seen.keys()]) if (/"name":"(?:run|read|check|verify)"/.test(k)) st.seen.delete(k); // Nach einer Änderung ist derselbe Aufruf keine Wiederholung.
        const pairs = t.name === "edit" ? editPairs(t) : [];
        if (pairs.length && pairs.every((e) => numbersOnly(e.old, e.new))) {
          const n = (st.tweaks.get(p) || 0) + 1; st.tweaks.set(p, n);
          if (n === 3) hint += "\n\n(Hinweis: Du verstellst in " + p + " jetzt zum 3. Mal nur Zahlen. Raten führt hier selten zum Ziel. Lies die Datei komplett, RECHNE die Werte aus (Größe der Welt, Bildschirm-Seitenverhältnis, Mittelpunkt, Abstände) und setze sie dann EINMAL richtig – oder baue den Teil sauber neu auf.)";
          if (n === 6) hint += "\n\n(STOPP mit dem Zahlen-Raten: 6 Versuche. Ändere jetzt den Ansatz grundlegend – z. B. Werte aus den echten Daten berechnen (Bounding-Box, Kartengröße) statt fester Zahlen – oder frag den Nutzer mit einem Screenshot, was genau nicht stimmt.)";
        }
      }
      if (t.name === "verify") st.verified = ok && /ERGEBNIS: ✓/.test(report);
      if (t.name === "run" && /\b(?:build|test|tsc|lint|pytest|cargo|go\s+(?:build|test)|mvn)\b/i.test(String(t.cmd || ""))) st.verified = ok && /(?:^|\n)Exit: 0\b/.test(report);
      if (t.name === "check") st.checked = ok && /ERGEBNIS: ✓/.test(report) && /Browser-Test \(echt gerendert\)|Seite lädt ohne Fehler und zeigt Inhalt/.test(report);
      return hint;
    },
    /** Neue Runde nach der Abnahme: wieder ans Prüfen erinnern, Zähler für „dreht sich im Kreis“ zurücksetzen. */
    renew() { st.nudges = 0; st.fails = 0; st.tweaks.clear(); for (const k of st.edits.keys()) st.edits.set(k, 1); },
    pending() { return st.changed && !st.verified || st.web && !st.checked; },
    /** Hinweise sind keine bestandenen Prüfungen. */
    /** max = so oft erinnern; vor der unabhängigen Abnahme reicht einmal, die sagt danach genau, was fehlt. */
    nudge(answer, question, max) {
      // Anleitung statt Tat: Antwort ohne ein einziges Werkzeug, die dem Nutzer Befehle/Schritte zum Selbermachen gibt
      // (außer der Nutzer hat ausdrücklich nach einer Erklärung gefragt).
      const wantsHowTo = /\b(?:wie (?:geht|mache|kann ich|funktioniert)|erklär|anleitung|tutorial|zeig mir wie|how to|explain)\b/i.test(String(question || ""));
      if (!st.acted && !st.tutorNudged && answer && !wantsHowTo && looksLikeTutorial(answer)) {
        st.tutorNudged = true;
        return "Du hast eine Anleitung geschrieben, statt es selbst zu tun. Der Nutzer will das ERGEBNIS, keine Anleitung – du hast vollen Zugriff auf seinen PC. Führe die Schritte jetzt selbst mit deinen Werkzeugen aus (Dateien anlegen, Pakete installieren, bauen, z. B. die .exe erzeugen), prüfe das Ergebnis (Datei existiert, startet) und antworte dann im Antwortformat mit dem Pfad zum fertigen Ergebnis.";
      }
      if (st.nudges >= (max || 6)) return "";
      if (st.changed && !st.verified) { st.nudges++; return "Bevor du fertig bist: Du hast Dateien geändert, aber keine erfolgreiche Prüfung vorgelegt. Führe jetzt verify aus (oder passende Build-/Test-Befehle), behebe jedes ✗ und prüfe erneut. Fehlende Tests oder ein Prüfhinweis sind kein Erfolg."; }
      if (st.web && !st.checked) { st.nudges++; return "Bevor du fertig bist: Die Webseite wurde noch nicht erfolgreich im Browser geprüft. Starte sie (serve für statische Seiten, start für Dev-Server) und prüfe mit check. Nur HTTP 200 reicht nicht. Prüfe Screenshot, Hauptinteraktion und bei Spielen Start, Steuerung, Neustart; bei 3D Kamera, sichtbares Objekt und Bewegung. Ohne Browser oder bei Fehlern ehrlich als ungeprüft melden."; }
      return "";
    },
  };
}

/** Same context policy in app and CLI: keep the request and actual recent evidence. */
/** Was in den weggekürzten Nachrichten geschah, eine Zeile je Schritt: Werkzeug, Ziel, Ergebnis. */
function stepJournal(list) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const m = list[i]; if (m.role !== "assistant") continue;
    let calls = []; try { calls = parseToolBlocks(String(m.content || "")).calls.map((b) => b.tool).filter(Boolean); } catch { /* nur Gedächtnis */ }
    if (!calls.length) continue;
    const answer = String((list[i + 1] || {}).content || "").replace(/^Werkzeug-Ergebnis:\s*/, "").split("\n").filter((l) => /^(?:OK|FEHLER|Exit|ERGEBNIS|✗|⚠|BLOCKIERT|Bestanden|Fehlgeschlagen)|Error:|\d+\s*(?:passed|failed|von \d+)/.test(l.trim())).slice(0, 2).join(" · ");
    for (const t of calls) if (!/^(?:todo|read|ls|glob|skill)$/.test(t.name)) out.push("- " + t.name + " " + String(t.path || t.cmd || t.url || t.query || t.tool || "").replace(/\s+/g, " ").slice(0, 110) + (answer ? " → " + answer.slice(0, 170) : ""));
  }
  return out.length ? "(FRÜHERE SCHRITTE dieser Aufgabe, gekürzt. Schon Erledigtes nicht wiederholen, Gescheitertes anders angehen.)\n" + out.slice(-24).join("\n") : "";
}
function compactCodingHistory(history, level) {
  let keep = [16, 12, 8][Math.min(2, level || 0)];
  // Viele kleine Schritte passen gut hinein: erst nach Umfang kürzen, nicht nach Anzahl. Sonst vergisst Mythos, was schon gescheitert ist.
  if (!level) { let size = 0; for (let i = history.length - 1; i >= 0 && keep < 60; i--) { size += String(history[i].content || "").length; if (size > 70000) break; keep = Math.max(keep, history.length - i); } }
  const cut = Math.max(0, history.length - keep);
  const pinned = history.slice(0, cut).filter((m) => m.role === "user" && !/^(?:Werkzeug-Ergebnis|ARBEITSWEISE|Bevor du fertig|Die Tests|Es sind noch|\(|ZWISCHENNACHRICHT)/.test(String(m.content || ""))).slice(-3);
  const past = stepJournal(history.slice(0, cut)), selected = pinned.concat(past ? [{ role: "user", content: past }] : [], history.slice(cut));
  return selected.map((m, i) => {
    const max = i >= selected.length - 4 || pinned.includes(m) ? 32000 : 12000;
    const text = String(m.content || "");
    const content = text.length <= max ? text : text.slice(0, Math.floor(max * 0.65)) + "\n…[gekürzt – fehlenden Dateiausschnitt vor Änderungen erneut mit read laden]…\n" + text.slice(-Math.floor(max * 0.35));
    return { ...m, content };
  });
}
