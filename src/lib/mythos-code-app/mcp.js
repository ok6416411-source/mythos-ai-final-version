// Mythos Code – MCP-Client (stdio + Streamable HTTP), kompatibel mit dem .mcp.json-Format von Claude Code.
const { spawn, execFile } = require("child_process");
const http = require("http");
const crypto = require("crypto");

const PROTOCOL = "2025-06-18";
const CLIENT = { name: "mythos-code", version: "1" };
const TIMEOUT = 60000;

function expandEnv(v) {
  if (typeof v === "string") return v.replace(/\$\{([A-Za-z0-9_]+)(?::-([^}]*))?\}/g, (_, k, d) => process.env[k] ?? d ?? "");
  if (Array.isArray(v)) return v.map(expandEnv);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, expandEnv(x)]));
  return v;
}

function contentToText(result) {
  if (!result) return "";
  const parts = (result.content || []).map((c) => {
    if (c.type === "text") return c.text;
    if (c.type === "image") return `[Bild ${c.mimeType || ""}]`;
    if (c.type === "audio") return `[Audio ${c.mimeType || ""}]`;
    if (c.type === "resource") return c.resource?.text ?? `[Ressource ${c.resource?.uri || ""}]`;
    if (c.type === "resource_link") return `[Link ${c.uri}]`;
    return JSON.stringify(c);
  });
  if (result.structuredContent && !parts.length) parts.push(JSON.stringify(result.structuredContent, null, 2));
  return parts.join("\n");
}

// ---------- Anmeldung per OAuth (wie im Web-Chat): Server-Infos suchen, Mythos registrieren, Login im Browser mit PKCE ----------
class AuthNeeded extends Error { constructor(msg) { super(msg || "Anmeldung nötig"); this.auth = true; } }

async function getJson(url) {
  try { const r = await fetch(url, { headers: { Accept: "application/json" } }); return r.ok ? await r.json() : null; } catch { return null; }
}
/** Sucht die OAuth-Infos des Servers. found = echte Metadaten gefunden (nicht nur geraten). */
async function discover(mcpUrl, wwwAuth) {
  const u = new URL(mcpUrl), p = u.pathname.replace(/\/$/, "");
  const hinted = wwwAuth && (wwwAuth.match(/resource_metadata="([^"]+)"/) || [])[1];
  let prm = null;
  for (const c of [hinted, p && `${u.origin}/.well-known/oauth-protected-resource${p}`, `${u.origin}/.well-known/oauth-protected-resource`].filter(Boolean)) { prm = await getJson(c); if (prm) break; }
  const iss = new URL((prm && prm.authorization_servers && prm.authorization_servers[0]) || u.origin), ip = iss.pathname.replace(/\/$/, "");
  let meta = null;
  for (const c of [`${iss.origin}/.well-known/oauth-authorization-server${ip}`, `${iss.origin}/.well-known/openid-configuration${ip}`, ip && `${iss.origin}${ip}/.well-known/openid-configuration`].filter(Boolean)) {
    meta = await getJson(c); if (meta && meta.authorization_endpoint && meta.token_endpoint) break; meta = null;
  }
  const found = !!(meta || prm);
  if (!meta) meta = { authorization_endpoint: `${iss.origin}/authorize`, token_endpoint: `${iss.origin}/token`, registration_endpoint: `${iss.origin}/register` };
  return { meta, found, prm: !!prm, resource: (prm && prm.resource) || mcpUrl, scope: scopeOf(prm, meta) };
}
// Scopes aus der Ressourcen-Beschreibung, sonst vom Anmeldeserver (Miro/Tavily brauchen sie schon bei der Registrierung).
function scopeOf(prm, meta) {
  const list = prm && Array.isArray(prm.scopes_supported) && prm.scopes_supported.length ? prm.scopes_supported : meta && Array.isArray(meta.scopes_supported) ? meta.scopes_supported : [];
  return list.length ? list.join(" ") : undefined;
}
/** Verbindet sich einmal mit dem Server (wie Claude beim Hinzufügen) und erkennt, welche Anmeldung er braucht. */
async function probe(mcpUrl, headers) {
  let r;
  try {
    r = await fetch(mcpUrl, {
      method: "POST", signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": PROTOCOL, ...(headers || {}) },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: CLIENT } }),
    });
  } catch (e) { throw new Error("Server nicht erreichbar: " + (e.cause && e.cause.message || e.message)); }
  try { if (r.body) r.body.cancel(); } catch { /* egal */ }
  const needsAuth = r.status === 401 || r.status === 403;
  if (!needsAuth && !r.ok && r.status !== 202) throw new Error("Server antwortet mit HTTP " + r.status);
  const d = await discover(mcpUrl, r.headers.get("www-authenticate")).catch(() => null);
  // Ohne 401 gilt ein Server nur als „Anmeldung möglich“, wenn er sich selbst als geschützte Ressource beschreibt.
  const oauth = !!(d && (needsAuth ? d.found : d.prm));
  // Wie Claude: automatisch registrieren, wo es geht (CIMD braucht unsere veröffentlichte Client-Datei).
  const client = !oauth ? "dcr" : d.meta.registration_endpoint ? "dcr" : d.meta.client_id_metadata_document_supported ? "cimd" : "custom";
  return { auth: needsAuth ? "now" : oauth ? "ondemand" : "none", client, oauth };
}
// Öffentliche Client-Beschreibung (CIMD) von Mythos Code und feste Rückleitungsadresse für eigene OAuth-Clients.
const CIMD_URL = "https://ai.mythoscraft.net/oauth/mythos-code.json";
const REDIRECT_PORT = 33418;
const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function tokenRequest(o, params) {
  const form = new URLSearchParams({ ...params, client_id: o.clientId, resource: o.resource });
  if (o.clientSecret) form.set("client_secret", o.clientSecret);
  const r = await fetch(o.tokenEndpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: form.toString() });
  const text = await r.text(); let j = {};
  try { j = JSON.parse(text); } catch { j = Object.fromEntries(new URLSearchParams(text)); }
  if (!r.ok || !j.access_token) throw new Error(j.error_description || j.error || "Token-Fehler (HTTP " + r.status + ")");
  return { accessToken: j.access_token, refreshToken: j.refresh_token || undefined, expiresAt: j.expires_in ? Date.now() + Number(j.expires_in) * 1000 : undefined };
}
// Konto für die Mythos-App (Slack, Google, GitHub …): main.js setzt es nach dem Anmelden.
let appAccount = null;
function setAppAccount(acct) { appAccount = acct || null; }

/** Anmeldung über die Server-Funktion connector-app: Secret bleibt auf dem Server, Rückleitung an 127.0.0.1. */
async function appLogin(mcpUrl, openExternal) {
  if (!appAccount) throw new Error("Bitte zuerst in Mythos Code anmelden.");
  const server = http.createServer();
  const listen = (port) => new Promise((res, rej) => { server.once("error", rej); server.listen(port, "127.0.0.1", res); });
  try { await listen(REDIRECT_PORT); } catch { await listen(0); }
  try {
    const state = b64url(crypto.randomBytes(16));
    const r = await fetch(appAccount.fn + "/connector-app", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "start", url: mcpUrl, client: "code", port: server.address().port, state, api_key: appAccount.key }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Error(j.error || "Anmeldung konnte nicht gestartet werden (HTTP " + r.status + ").");
    const raw = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Anmeldung abgebrochen")), 10 * 60000);
      server.on("request", (req, res) => {
        const u = new URL(req.url, "http://127.0.0.1");
        if (u.pathname !== "/callback") { res.writeHead(404); return res.end(); }
        const ok = u.searchParams.get("state") === state && u.searchParams.get("app");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(`<body style="font-family:system-ui;background:#0b0b10;color:#eee;display:grid;place-items:center;height:100vh"><h2>${ok ? "✓ Verbunden – du kannst dieses Fenster schließen." : "Anmeldung fehlgeschlagen."}</h2></body>`);
        clearTimeout(timer);
        if (ok) resolve(u.searchParams.get("app"));
        else reject(new Error(u.searchParams.get("error") || "Anmeldung fehlgeschlagen"));
      });
      openExternal(j.url);
    });
    const got = JSON.parse(Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    if (!got || !got.oauth || !got.oauth.accessToken) throw new Error("Anmeldung fehlgeschlagen");
    return got.oauth;
  } finally { server.close(); }
}

/** Öffnet den Login im Standard-Browser und wartet auf die Rückleitung an 127.0.0.1. */
async function oauthLogin(mcpUrl, openExternal, opts) {
  const o = opts || {};
  if (o.client === "app") return appLogin(mcpUrl, openExternal);
  if (o.client === "google") throw new Error("Verbinde diesen Connector einmal in der iPhone-App von Mythos. Danach funktioniert er automatisch auch hier.");
  const { meta, resource, scope } = await discover(mcpUrl);
  const server = http.createServer();
  const listen = (port) => new Promise((res, rej) => { server.once("error", rej); server.listen(port, "127.0.0.1", res); });
  // Feste Adresse (für CIMD und eigene Clients nötig), sonst ein freier Port.
  try { await listen(REDIRECT_PORT); } catch { await listen(0); }
  const redirect = `http://127.0.0.1:${server.address().port}/callback`;
  try {
    let rj;
    if (o.client === "custom") {
      if (!o.clientId) throw new Error("Bitte eine Client-ID angeben.");
      rj = { client_id: o.clientId, client_secret: o.clientSecret || undefined };
    } else if (o.client === "cimd") {
      rj = { client_id: CIMD_URL };
    } else {
      const canCimd = meta.client_id_metadata_document_supported && redirect === `http://127.0.0.1:${REDIRECT_PORT}/callback`;
      if (!meta.registration_endpoint && !canCimd) throw new Error("Dieser Server erlaubt keine automatische Registrierung – wähle „Eigenen OAuth-Client verwenden“.");
      const reg = meta.registration_endpoint ? await fetch(meta.registration_endpoint, {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ client_name: "Mythos Code", client_uri: "https://ai.mythoscraft.net", redirect_uris: [redirect], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", ...(scope ? { scope } : {}) }),
      }).catch(() => null) : null;
      if (reg && reg.ok) rj = await reg.json();
      // Keine Registrierung erlaubt (z. B. Dropbox), aber Client-Dokumente: veröffentlichte Identität von Mythos Code.
      else if (canCimd) rj = { client_id: CIMD_URL };
      else throw new Error(reg ? "Registrierung fehlgeschlagen (HTTP " + reg.status + "). Dieser Anbieter lässt nur freigegebene Apps zu." : "Registrierung nicht erreichbar.");
    }
    const verifier = b64url(crypto.randomBytes(48)), state = b64url(crypto.randomBytes(16));
    const auth = new URL(meta.authorization_endpoint);
    const q = { response_type: "code", client_id: rj.client_id, redirect_uri: redirect, code_challenge: b64url(crypto.createHash("sha256").update(verifier).digest()), code_challenge_method: "S256", state, resource };
    if (scope) q.scope = scope;
    for (const [k, v] of Object.entries(q)) auth.searchParams.set(k, v);
    const code = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Anmeldung abgebrochen")), 5 * 60000);
      server.on("request", (req, res) => {
        const u = new URL(req.url, redirect);
        if (u.pathname !== "/callback") { res.writeHead(404); return res.end(); }
        const ok = u.searchParams.get("state") === state && u.searchParams.get("code");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(`<body style="font-family:system-ui;background:#0b0b10;color:#eee;display:grid;place-items:center;height:100vh"><h2>${ok ? "✓ Verbunden – du kannst dieses Fenster schließen." : "Anmeldung fehlgeschlagen."}</h2></body>`);
        clearTimeout(timer);
        if (ok) resolve(u.searchParams.get("code"));
        else reject(new Error(u.searchParams.get("error_description") || u.searchParams.get("error") || "Anmeldung fehlgeschlagen"));
      });
      openExternal(auth.toString());
    });
    const base = { tokenEndpoint: meta.token_endpoint, clientId: rj.client_id, clientSecret: rj.client_secret, resource };
    return { ...base, ...(await tokenRequest(base, { grant_type: "authorization_code", code, redirect_uri: redirect, code_verifier: verifier })) };
  } finally { server.close(); }
}

class StdioTransport {
  constructor(cfg, cwd, onMessage, onClose) {
    const win = process.platform === "win32";
    // Mit shell:true (nötig für npx.cmd & Co.) müssen Argumente mit Leerzeichen selbst gequotet werden.
    const args = (cfg.args || []).map((a) => (win && /[\s"&|<>^]/.test(a) ? `"${String(a).replace(/"/g, '\\"')}"` : a));
    // Auch der Programmpfad selbst kann Leerzeichen haben (C:\Users\Max Muster\…).
    const command = win && /[\s&^]/.test(cfg.command) && !/^"/.test(cfg.command) ? `"${cfg.command}"` : cfg.command;
    this.proc = spawn(command, args, {
      cwd: cwd || undefined, env: { ...process.env, ...(cfg.env || {}) }, shell: win, windowsHide: true,
    });
    this.stderr = "";
    let buf = "";
    this.proc.stdout.setEncoding("utf8");
    this.proc.stdout.on("data", (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line) continue;
        try { onMessage(JSON.parse(line)); } catch { /* keine JSON-Zeile */ }
      }
    });
    this.proc.stderr.on("data", (d) => { this.stderr = (this.stderr + d).slice(-4000); });
    this.proc.on("close", (code) => onClose("Prozess beendet (Code " + code + ")" + (this.stderr ? ": " + this.stderr.trim().split("\n").pop() : "")));
    this.proc.on("error", (e) => onClose(e.message));
  }
  send(msg) { this.proc.stdin.write(JSON.stringify(msg) + "\n"); }
  close() {
    if (this.proc.exitCode !== null) return;
    if (process.platform === "win32") execFile("taskkill", ["/pid", String(this.proc.pid), "/T", "/F"], { windowsHide: true }, () => {});
    else this.proc.kill();
  }
}

class HttpTransport {
  constructor(cfg, onMessage, store) { this.url = cfg.url; this.headers = cfg.headers || {}; this.onMessage = onMessage; this.session = null; this.store = store; }
  // Eigener Authorization-Header hat Vorrang, sonst das gespeicherte OAuth-Token (läuft es bald ab, wird es erneuert).
  async authHeaders() {
    if (Object.keys(this.headers).some((k) => k.toLowerCase() === "authorization") || !this.store) return {};
    let o = this.store.get(this.url); if (!o) return {};
    if (o.expiresAt && o.expiresAt - 60000 < Date.now() && o.refreshToken) o = await this.refresh(o);
    return { Authorization: "Bearer " + o.accessToken };
  }
  async refresh(o) {
    if (!o || !o.refreshToken) throw new AuthNeeded();
    // Hat die Website (oder ein anderer PC) schon erneuert? Dann deren Token nehmen – sonst verbrauchen
    // zwei Geräte dasselbe Refresh-Token und eines fliegt raus.
    if (this.store.latest) {
      const other = await this.store.latest(this.url).catch(() => null);
      if (other && other.accessToken && other.accessToken !== o.accessToken && (!other.expiresAt || other.expiresAt - 60000 > Date.now())) { this.store.set(this.url, other); return other; }
    }
    try { const t = await tokenRequest(o, { grant_type: "refresh_token", refresh_token: o.refreshToken }); const n = { ...o, ...t, refreshToken: t.refreshToken || o.refreshToken }; this.store.set(this.url, n); return n; }
    catch { throw new AuthNeeded("Anmeldung abgelaufen"); }
  }
  async send(msg, retried) {
    const r = await fetch(this.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": PROTOCOL, ...(this.session ? { "Mcp-Session-Id": this.session } : {}), ...this.headers, ...(await this.authHeaders()) },
      body: JSON.stringify(msg),
    });
    if (r.status === 401) {
      const o = this.store && this.store.get(this.url);
      if (!retried && o && o.refreshToken) { await this.refresh(o); return this.send(msg, true); }
      throw new AuthNeeded();
    }
    const sid = r.headers.get("mcp-session-id"); if (sid) this.session = sid;
    if (r.status === 202 || r.status === 204) return;
    if (!r.ok) throw new Error("HTTP " + r.status + ": " + (await r.text()).slice(0, 300));
    // Benachrichtigungen und Antworten erwarten nichts zurück. Manche Server (z. B. DeepWiki) halten den
    // Stream trotzdem offen – darauf zu warten ließ den Connector ewig bei „Verbinde …“ hängen.
    if (msg.id === undefined || !msg.method) { try { if (r.body) await r.body.cancel(); } catch { /* egal */ } return; }
    const type = r.headers.get("content-type") || "";
    if (type.includes("text/event-stream")) {
      const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        buf = (buf + dec.decode(value, { stream: true })).replace(/\r\n/g, "\n");
        let i;
        while ((i = buf.indexOf("\n\n")) !== -1) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const data = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
          if (!data) continue;
          let m; try { m = JSON.parse(data); } catch { continue; }
          this.onMessage(m);
          // Antwort da: Stream schließen, statt auf ein Ende zu warten, das evtl. nie kommt.
          if (m && m.id === msg.id && !m.method) { reader.cancel().catch(() => {}); return; }
        }
      }
    } else {
      const text = await r.text();
      if (text.trim()) { const j = JSON.parse(text); (Array.isArray(j) ? j : [j]).forEach((m) => this.onMessage(m)); }
    }
  }
  close() {
    if (this.session) this.authHeaders().catch(() => ({})).then((a) => fetch(this.url, { method: "DELETE", headers: { "Mcp-Session-Id": this.session, ...this.headers, ...a } })).catch(() => {});
  }
}

class McpClient {
  constructor(name, cfg, scope, cwd, onChange, store) {
    this.name = name; this.cfg = cfg; this.scope = scope; this.cwd = cwd; this.onChange = onChange; this.store = store;
    this.status = "connecting"; this.error = null; this.tools = []; this.pending = new Map(); this.nextId = 1;
  }
  async start() {
    try {
      const cfg = expandEnv(this.cfg);
      const onMessage = (m) => this.handle(m);
      const isHttp = cfg.type === "http" || cfg.type === "streamable-http" || cfg.type === "sse" || (!cfg.command && cfg.url);
      if (!isHttp && !cfg.command) throw new Error("command fehlt");
      if (isHttp && !cfg.url) throw new Error("url fehlt");
      this.transport = isHttp ? new HttpTransport(cfg, onMessage, this.store) : new StdioTransport(cfg, this.cwd, onMessage, (why) => this.fail(why));
      const init = await this.request("initialize", { protocolVersion: PROTOCOL, capabilities: { roots: { listChanged: false } }, clientInfo: CLIENT });
      this.serverInfo = init && init.serverInfo;
      await this.notify("notifications/initialized");
      await this.loadTools();
      this.status = "connected"; this.onChange();
    } catch (e) { this.fail(e.message, e.auth); }
  }
  async loadTools() {
    const all = []; let cursor;
    do {
      const r = await this.request("tools/list", cursor ? { cursor } : {});
      all.push(...((r && r.tools) || [])); cursor = r && r.nextCursor;
    } while (cursor);
    this.tools = all;
  }
  fail(why, auth) {
    if (this.status === "stopped") return;
    this.status = auth ? "auth" : "error"; this.error = why;
    for (const p of this.pending.values()) p.reject(new Error(why));
    this.pending.clear(); this.onChange();
  }
  handle(m) {
    if (m.id != null && (m.result !== undefined || m.error)) {
      const p = this.pending.get(m.id); if (!p) return;
      this.pending.delete(m.id); clearTimeout(p.timer);
      if (m.error) p.reject(new Error(m.error.message || "MCP-Fehler")); else p.resolve(m.result);
      return;
    }
    if (m.id != null && m.method) {
      const reply = (result) => this.transport.send({ jsonrpc: "2.0", id: m.id, result });
      if (m.method === "ping") return reply({});
      if (m.method === "roots/list") return reply({ roots: this.cwd ? [{ uri: "file:///" + this.cwd.replace(/\\/g, "/").replace(/^\//, ""), name: "Projekt" }] : [] });
      return this.transport.send({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Nicht unterstützt" } });
    }
    if (m.method === "notifications/tools/list_changed") this.loadTools().then(() => this.onChange()).catch(() => {});
  }
  request(method, params, timeout = TIMEOUT) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(method + ": Zeitüberschreitung")); }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      Promise.resolve(this.transport.send({ jsonrpc: "2.0", id, method, params })).catch((e) => {
        clearTimeout(timer); this.pending.delete(id); reject(e);
      });
    });
  }
  notify(method, params) { return Promise.resolve(this.transport.send({ jsonrpc: "2.0", method, ...(params ? { params } : {}) })); }
  async call(tool, args) {
    if (this.status !== "connected") throw new Error(`MCP-Server "${this.name}" ist nicht verbunden (${this.error || this.status})`);
    const r = await this.request("tools/call", { name: tool, arguments: args || {} }, this.cfg.catalog === "bild3d" ? 1800000 : 300000);
    const text = contentToText(r);
    // Bilder (z. B. die Blender-Ansicht): im Chat zeigen und dem Modell mitschicken.
    const images = ((r && r.content) || []).filter((c) => c.type === "image" && /^image\/(?:png|jpe?g|webp|gif)$/.test(c.mimeType || "") && c.data && c.data.length < 6e6).slice(0, 4).map((c) => ({ media_type: c.mimeType, data: c.data }));
    // BlenderMCP meldet abgelehnte und abgestürzte Skripte als normalen Text – für Mythos sind das Fehler.
    const bad = !!(r && r.isError) || /^(?:Rejected by safe mode|Error executing code)/.test(text);
    return { output: (bad ? "FEHLER: " : "") + (text || "(leeres Ergebnis)"), error: bad, images };
  }
  stop() { this.status = "stopped"; try { this.transport && this.transport.close(); } catch { /* egal */ } }
}

class McpManager {
  constructor({ onChange, store, openExternal, before, prepare }) { this.before = before; this.prepare = prepare; this.onChange = onChange; this.store = store; this.openExternal = openExternal; this.clients = new Map(); this.defs = new Map(); }
  configure(globalServers, project) {
    const next = new Map();
    for (const [n, c] of Object.entries(globalServers || {})) if (!c.disabled) next.set(n, { cfg: c, scope: "global", cwd: project && project.cwd });
    for (const [n, c] of Object.entries((project && project.servers) || {})) if (!c.disabled) next.set(n, { cfg: c, scope: "projekt", cwd: project.cwd });
    for (const [n, cl] of this.clients) {
      const d = next.get(n);
      if (!d || JSON.stringify(d.cfg) !== JSON.stringify(cl.cfg) || d.cwd !== cl.cwd) { cl.stop(); this.clients.delete(n); }
    }
    for (const [n, d] of next) {
      if (this.clients.has(n)) continue;
      const cl = new McpClient(n, d.cfg, d.scope, d.cwd, () => this.onChange(), this.store);
      this.clients.set(n, cl); cl.start();
    }
    this.defs = next; this.onChange();
  }
  restart(name) {
    const cl = this.clients.get(name); if (!cl) return this.status();
    cl.stop();
    const fresh = new McpClient(name, cl.cfg, cl.scope, cl.cwd, () => this.onChange(), this.store);
    this.clients.set(name, fresh); fresh.start(); this.onChange();
    return this.status();
  }
  /** Anmeldung im Browser, danach neu verbinden. */
  async login(name) {
    const cl = this.clients.get(name); if (!cl || !cl.cfg.url) throw new Error("Nur für Connectoren mit URL");
    const cfg = expandEnv(cl.cfg);
    this.store.set(cfg.url, await oauthLogin(cfg.url, this.openExternal, cfg.oauth));
    return this.restart(name);
  }
  logout(name) {
    const cl = this.clients.get(name); if (cl && cl.cfg.url) this.store.del(expandEnv(cl.cfg).url);
    return this.restart(name);
  }
  status() {
    return [...this.clients.values()].map((c) => ({
      name: c.name, scope: c.scope, status: c.status, error: c.error, url: c.cfg.url || null, local: c.cfg.catalog ? "local:" + c.cfg.catalog : null,
      oauth: !!(c.cfg.url && this.store && this.store.get(expandEnv(c.cfg).url)),
      tools: c.tools.map((t) => ({ name: t.name, description: (t.description || "").slice(0, 300), inputSchema: t.inputSchema })),
    }));
  }
  /** pics: Bilder aus dem Chat. Nur das 3D-Werkzeug auf diesem PC bekommt sie statt des Platzhalters „mythos-bild-n“. */
  async call(server, tool, args, fill) {
    const cl = this.clients.get(server);
    if (!cl) return { output: `FEHLER: MCP-Server "${server}" ist nicht konfiguriert`, error: true };
    try {
      // Lokale Programme (Blender) müssen laufen, bevor ein Werkzeug sie erreicht.
      const stop = this.before ? await this.before(cl.cfg, tool) : "";
      if (stop) return { output: "FEHLER: " + stop, error: true };
      const ready = this.prepare ? this.prepare(cl.cfg, tool, args) : null; if (ready && ready.error) return { output: "FEHLER: " + ready.error, error: true };
      const r = await cl.call(tool, ready ? ready.args : fill && cl.cfg.catalog === "bild3d" ? fill(args) : args); if (ready) r.output = ready.fix(r.output); return r;
    } catch (e) { return { output: "FEHLER: " + e.message, error: true }; }
  }
  stopAll() { for (const c of this.clients.values()) c.stop(); }
}

/** Liste der Connectoren und Werkzeuge für den System-Prompt (App und Kommandozeilen-Tool). */
function mcpPrompt(all, where) {
  const tools = all.filter((s) => s.status === "connected").flatMap((s) => s.tools.map((t) => ({ server: s.name, ...t })));
  const label = { connected: "verbunden", auth: "Anmeldung nötig", error: "nicht erreichbar", connecting: "verbindet gerade" };
  // Aktueller Stand aller Connectoren – sonst hält sich Mythos an alte Chats (z. B. „nur Higgsfield“).
  const list = "\n\nDEINE CONNECTOREN (MCP) – aktueller Stand, nur diese Liste gilt:\n" +
    (all.length ? all.map((s) => "- " + s.name + ": " + (label[s.status] || s.status) + (s.status === "connected" ? " (" + s.tools.length + " Werkzeuge: " + s.tools.slice(0, 15).map((t) => t.name).join(", ") + (s.tools.length > 15 ? ", …" : "") + ")" : "")).join("\n") : "- Keine Connectoren eingerichtet.") +
    "\nFragt der Nutzer, womit du verbunden bist oder welche MCPs du hast, nenne genau diese Liste mit Stand. Ältere Aussagen im Chat über Connectoren können veraltet sein." +
    (all.some((s) => s.status !== "connected") ? " Nicht verbundene kannst du nicht benutzen – sag dem Nutzer, dass er sie " + where + " anmelden oder prüfen kann." : "");
  if (!tools.length) return list + "\nNutze kein mcp-Werkzeug.";
  const args = (t) => (t.inputSchema && t.inputSchema.properties
    ? " · args: " + JSON.stringify(Object.fromEntries(Object.entries(t.inputSchema.properties).map(([k, v]) => [k, (v && v.type) || "any"]))).slice(0, 200) : "");
  return list + '\n\nMCP-Werkzeuge – Aufruf: <tool>{"name":"mcp","server":"<Connector-Name>","tool":"...","args":{...}}</tool>\n' +
    tools.slice(0, 80).map((t) => "- " + t.server + " / " + t.name + ": " + (t.description || "").replace(/\s+/g, " ").slice(0, 160) + args(t)).join("\n");
}

module.exports = { McpManager, mcpPrompt, probe, REDIRECT_PORT, setAppAccount };
