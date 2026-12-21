// Connectoren am Konto (wie auf der Website): einmal verbunden, überall verbunden.
// Derselbe Abgleich für Mythos Code (main.js) und das Kommandozeilen-Tool (bin/connsync.cjs).
// Abgeglichen werden Connectoren mit https-Adresse aus der eigenen mcp.json; lokale Programme (command)
// bleiben auf dem Gerät. Der Schnappschuss des letzten Stands liegt in syncFile.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const readJsonFile = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return fallback; } };
const connKey = (u) => { try { const x = new URL(String(u).trim()); return x.protocol + "//" + x.host.toLowerCase() + x.pathname.replace(/\/+$/, "") + x.search; } catch { return String(u).trim().replace(/\/+$/, ""); } };
function connStable(v) {
  if (Array.isArray(v)) return v.map(connStable);
  if (v && typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v).sort()) { const x = connStable(v[k]); if (x === undefined || x === null || x === "" || (typeof x === "object" && !Array.isArray(x) && !Object.keys(x).length)) continue; o[k] = x; }
    return o;
  }
  return v;
}
const connCanon = (c) => JSON.stringify(connStable({ enabled: !!c.enabled, config: c.config || {}, oauth: c.oauth || null }));

/** configFile/syncFile: Pfade als Funktion · readTokens/writeTokens: { Adresse: OAuth-Daten } (App verschlüsselt sie). */
function createConnSync({ configFile, syncFile, readTokens, writeTokens }) {
  let connAcct = null, connTimer = null, connBusy = Promise.resolve();
  // Kann Zugangsschlüssel enthalten: nur für den eigenen Benutzer lesbar.
  const writeJson = (f, v, indent) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, indent), { mode: 0o600 }); };
  async function connCall(body) {
    if (!connAcct) throw new Error("nicht angemeldet");
    const r = await fetch(connAcct.fn + "/cli-auth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "connectors", api_key: connAcct.key, ...body }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j.error || "HTTP " + r.status);
    return j;
  }
  const connList = async () => (await connCall({ op: "list" })).connectors || [];
  function connLocal() {
    const out = [];
    for (const [name, e] of Object.entries(readJsonFile(configFile(), {}).mcpServers || {})) {
      if (!e || !e.url || !/^https:\/\//i.test(e.url) || /\$\{/.test(JSON.stringify(e))) continue;
      const headers = { ...(e.headers || {}) }; let auth;
      for (const h of Object.keys(headers)) if (h.toLowerCase() === "authorization") { auth = headers[h]; delete headers[h]; }
      const o = e.oauth || {};
      out.push({ name, url: e.url, enabled: !e.disabled, config: { auth, headers, authMode: e.authMode, clientMode: o.client, clientId: o.clientId, clientSecret: o.clientSecret }, oauth: readTokens()[e.url] || null });
    }
    return out;
  }
  /** Stand vom Konto in mcp.json und Token-Speicher schreiben (ohne erneut hochzuladen). */
  function connApply(rows, removeUrls) {
    const j = readJsonFile(configFile(), {}); j.mcpServers = j.mcpServers || {};
    const tokens = readTokens();
    const findName = (url) => Object.keys(j.mcpServers).find((n) => j.mcpServers[n] && j.mcpServers[n].url && connKey(j.mcpServers[n].url) === connKey(url));
    for (const u of removeUrls) { const n = findName(u); if (n) { delete tokens[j.mcpServers[n].url]; delete j.mcpServers[n]; } }
    for (const r of rows) {
      const c = r.config || {}; let n = findName(r.url);
      if (!n) {
        const base = String(r.name || "").replace(/[^\w .-]/g, "").replace(/\s+/g, " ").trim().slice(0, 40) || "Connector";
        n = base; for (let i = 2; j.mcpServers[n]; i++) n = base + " " + i;
      }
      const prev = j.mcpServers[n] || {};
      if (prev.url && prev.url !== r.url) delete tokens[prev.url];
      const headers = { ...(c.headers || {}) }; if (c.auth) headers.Authorization = c.auth;
      const oauth = c.clientMode ? { ...(prev.oauth || {}), client: c.clientMode, clientId: c.clientId, clientSecret: c.clientSecret } : prev.oauth && prev.oauth.auth ? { auth: prev.oauth.auth } : undefined;
      j.mcpServers[n] = connStable({ type: "http", url: r.url, headers, oauth, authMode: c.authMode, disabled: r.enabled ? undefined : true });
      if (r.oauth) tokens[r.url] = r.oauth; else delete tokens[r.url];
    }
    writeJson(configFile(), j, 2); writeTokens(tokens);
  }
  async function connPush() {
    if (!connAcct) return;
    const snap = readJsonFile(syncFile(), { acct: connAcct.id, map: {} });
    if (snap.acct !== connAcct.id) return;
    const keys = new Set();
    for (const c of connLocal()) {
      const k = connKey(c.url), C = connCanon(c); keys.add(k);
      if (snap.map[k] && snap.map[k].c === C) continue;
      const url = (snap.map[k] && snap.map[k].url) || c.url;
      try { await connCall({ op: "put", url, name: c.name, enabled: c.enabled, config: connStable(c.config), oauth: c.oauth }); snap.map[k] = { c: C, url }; } catch { /* nächstes Mal */ }
    }
    for (const [k, v] of Object.entries(snap.map)) {
      if (keys.has(k)) continue;
      try { await connCall({ op: "delete", url: v.url }); delete snap.map[k]; } catch { /* nächstes Mal */ }
    }
    writeJson(syncFile(), snap);
  }
  async function connPull() {
    if (!connAcct) return false;
    const rows = await connList();
    const old = readJsonFile(syncFile(), { acct: null, map: {} });
    const snapMap = old.acct === connAcct.id ? old.map || {} : {};
    const remote = new Map(rows.map((r) => [connKey(r.url), r]));
    const local = connLocal(), localKeys = new Set(local.map((l) => connKey(l.url)));
    const apply = [], remove = [], map = {};
    for (const l of local) {
      const k = connKey(l.url), r = remote.get(k), S = snapMap[k];
      if (r) {
        remote.delete(k);
        const L = connCanon(l), R = connCanon(r);
        if (L === R) map[k] = { c: R, url: r.url };
        else if (S && S.c !== L && S.c === R) map[k] = S; // nur hier geändert -> hochladen
        else { apply.push(r); map[k] = { c: R, url: r.url }; } // Konto gewinnt
      } else if (S) remove.push(l.url); // woanders gelöscht
    }
    for (const [k, r] of remote) {
      if (snapMap[k] && !localKeys.has(k)) map[k] = snapMap[k]; // hier gelöscht -> beim Hochladen löschen
      else { apply.push(r); map[k] = { c: connCanon(r), url: r.url }; }
    }
    if (apply.length || remove.length) connApply(apply, remove);
    writeJson(syncFile(), { acct: connAcct.id, map });
    await connPush();
    return apply.length > 0 || remove.length > 0;
  }
  function connSchedule() { if (!connAcct) return; clearTimeout(connTimer); connTimer = setTimeout(() => { connBusy = connBusy.then(connPush, connPush).catch(() => {}); }, 800); }
  /** Konto setzen (oder abmelden) und sofort abgleichen. */
  async function sync(fn, key) {
    if (!fn || !key) { connAcct = null; return { ok: true, changed: false }; }
    connAcct = { fn: String(fn), key: String(key), id: crypto.createHash("sha256").update(String(key)).digest("hex").slice(0, 16) };
    let changed = false, error = null;
    const pull = async () => { changed = await connPull(); };
    connBusy = connBusy.then(pull, pull).catch((e) => { error = e.message; });
    await connBusy;
    return { ok: !error, changed, error };
  }
  function add(name, entry) {
    const n = String(name || "").trim().replace(/[^\w .-]/g, "").slice(0, 40);
    if (!n || !entry || (!entry.url && !entry.command)) return "";
    const j = readJsonFile(configFile(), {}); j.mcpServers = j.mcpServers || {}; j.mcpServers[n] = entry;
    writeJson(configFile(), j, 2); connSchedule(); return n;
  }
  function remove(name) {
    const j = readJsonFile(configFile(), {}); if (!j.mcpServers || !j.mcpServers[name]) return false;
    const gone = j.mcpServers[name].url; delete j.mcpServers[name]; writeJson(configFile(), j, 2);
    if (gone) tokens.del(gone); else connSchedule();
    return true;
  }
  const tokens = {
    get: (url) => readTokens()[url] || null,
    // Jede Änderung (Anmeldung, Erneuerung, Abmeldung) wandert ans Konto, damit Website & Co. sie auch haben.
    set: (url, v) => { const a = readTokens(); a[url] = v; writeTokens(a); connSchedule(); },
    del: (url) => { const a = readTokens(); delete a[url]; writeTokens(a); connSchedule(); },
    // Vor dem Erneuern: hat ein anderes Gerät schon ein frisches Token hinterlegt?
    latest: async (url) => { const r = (await connList().catch(() => [])).find((c) => connKey(c.url) === connKey(url)); return (r && r.oauth) || null; },
  };
  const servers = () => readJsonFile(configFile(), {}).mcpServers || {};
  /** Offene Änderungen sofort hochladen (vor dem Beenden des Kommandozeilen-Tools). */
  async function flush() { clearTimeout(connTimer); connBusy = connBusy.then(connPush, connPush).catch(() => {}); await connBusy; }
  return { sync, add, remove, tokens, servers, flush, account: () => connAcct };
}

module.exports = { createConnSync, connKey };
