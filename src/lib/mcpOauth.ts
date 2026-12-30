// Anmeldung bei MCP-Connectoren wie bei Claude: Server prüfen, OAuth-Infos erkennen,
// Login im Popup mit PKCE (Rückleitung auf /mcp-callback) und Token erneuern.
// Blockiert ein Server den Browser (CORS), läuft die Anfrage über die Edge-Funktion "mcp-proxy".
import { supabase } from "@/integrations/supabase/client";
import type { McpServer, McpToken } from "@/lib/chatPrefs";

const PROTOCOL = "2025-06-18";
export const CIMD_URL = "https://ai.mythoscraft.net/oauth/mythos-web.json";
export const redirectUri = () => `${window.location.origin}/mcp-callback`;
/** Lokale Rückleitung (RFC 8252) für Anbieter, die nur bekannte Apps oder 127.0.0.1 zulassen (z. B. Canva).
 *  Im Browser lauscht dort nichts: Man kopiert die Adresse aus dem Anmeldefenster zurück in Mythos. */
export const LOOPBACK_REDIRECT = "http://127.0.0.1:53682/mcp-callback";
const LOOPBACK_HOSTS = new Set(["mcp.canva.com"]);

export class McpAuthError extends Error {
  auth = true;
  constructor(msg = "Anmeldung nötig") { super(msg); }
}

type Res = { status: number; text: string; headers: Record<string, string> };

// Server, die den Browser per CORS blockieren: danach gleich über den Proxy.
const proxyOnly = new Set<string>();

/** Anfrage direkt aus dem Browser, bei CORS-Sperre über den Proxy.
 *  rpc: JSON-RPC-Nachricht statt body – dann wird bei SSE nur bis zur Antwort gelesen (manche Server halten den Stream offen).
 *  headOnly: nur Status und Header, Inhalt wird verworfen. */
export async function rawFetch(url: string, init: { method?: string; headers?: Record<string, string>; body?: string; rpc?: unknown; headOnly?: boolean } = {}): Promise<Res> {
  const method = init.method || "GET";
  const origin = new URL(url).origin;
  if (!proxyOnly.has(origin)) {
    try {
      const r = await fetch(url, { method, headers: init.headers, body: init.rpc !== undefined ? JSON.stringify(init.rpc) : init.body });
      const headers: Record<string, string> = {};
      r.headers.forEach((v, k) => { headers[k] = v; });
      if (init.headOnly) { r.body?.cancel().catch(() => {}); return { status: r.status, text: "", headers }; }
      return { status: r.status, text: await r.text(), headers };
    } catch {
      proxyOnly.add(origin);
    }
  }
  const { data, error } = await supabase.functions.invoke("mcp-proxy", {
    body: init.rpc !== undefined ? { url, method, headers: init.headers || {}, payload: init.rpc } : { url, method, headers: init.headers || {}, rawBody: init.body },
  });
  if (error || data?.error) throw new Error(data?.error || error?.message || "Proxy-Fehler");
  return {
    status: data.status, text: data.body || "",
    headers: { "content-type": data.contentType || "", "mcp-session-id": data.sessionId || "", "www-authenticate": data.wwwAuthenticate || "" },
  };
}

async function getJson(url: string) {
  try {
    const r = await rawFetch(url, { headers: { Accept: "application/json" } });
    return r.status >= 200 && r.status < 300 ? JSON.parse(r.text) : null;
  } catch { return null; }
}

type Meta = { authorization_endpoint: string; token_endpoint: string; registration_endpoint?: string; client_id_metadata_document_supported?: boolean; scopes_supported?: string[] };

async function discover(mcpUrl: string, wwwAuth?: string) {
  const u = new URL(mcpUrl), p = u.pathname.replace(/\/$/, "");
  const hinted = wwwAuth?.match(/resource_metadata="([^"]+)"/)?.[1];
  let prm: any = null;
  for (const c of [hinted, p && `${u.origin}/.well-known/oauth-protected-resource${p}`, `${u.origin}/.well-known/oauth-protected-resource`].filter(Boolean) as string[]) {
    prm = await getJson(c); if (prm) break;
  }
  const iss = new URL(prm?.authorization_servers?.[0] || u.origin), ip = iss.pathname.replace(/\/$/, "");
  let meta: Meta | null = null;
  for (const c of [`${iss.origin}/.well-known/oauth-authorization-server${ip}`, `${iss.origin}/.well-known/openid-configuration${ip}`, ip && `${iss.origin}${ip}/.well-known/openid-configuration`].filter(Boolean) as string[]) {
    meta = await getJson(c); if (meta?.authorization_endpoint && meta?.token_endpoint) break; meta = null;
  }
  const found = !!(meta || prm);
  if (!meta) meta = { authorization_endpoint: `${iss.origin}/authorize`, token_endpoint: `${iss.origin}/token`, registration_endpoint: `${iss.origin}/register` };
  return { meta, found, prm: !!prm, resource: (prm?.resource as string) || mcpUrl, scope: scopeOf(prm, meta) };
}

/** Scopes wie Claude: aus der Ressourcen-Beschreibung, sonst vom Anmeldeserver. Miro und Tavily lassen
 *  die Anmeldung nur zu, wenn die Scopes schon bei der Registrierung genannt wurden. */
function scopeOf(prm: { scopes_supported?: unknown } | null, meta: Meta | null): string | undefined {
  const p = Array.isArray(prm?.scopes_supported) ? (prm!.scopes_supported as string[]) : [];
  const list = p.length ? p : Array.isArray(meta?.scopes_supported) ? meta!.scopes_supported : [];
  return list.length ? list.join(" ") : undefined;
}

export type ProbeResult = { auth: "now" | "ondemand" | "none"; client: "cimd" | "dcr" | "custom"; oauth: boolean };

/** Verbindet sich einmal mit dem Server und erkennt, welche Anmeldung er braucht. */
export async function probe(url: string, headers: Record<string, string> = {}): Promise<ProbeResult> {
  let r: Res;
  try {
    r = await rawFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": PROTOCOL, ...headers },
      rpc: { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: "mythos-web", version: "1" } } },
      headOnly: true,
    });
  } catch (e) { throw new Error("Server nicht erreichbar: " + (e instanceof Error ? e.message : String(e))); }
  const needsAuth = r.status === 401 || r.status === 403;
  if (!needsAuth && (r.status < 200 || r.status >= 300)) throw new Error(`Server antwortet mit HTTP ${r.status}`);
  const d = await discover(url, r.headers["www-authenticate"]).catch(() => null);
  // Ohne 401 gilt ein Server nur als „Anmeldung möglich“, wenn er sich selbst als geschützte Ressource beschreibt.
  const oauth = !!(d && (needsAuth ? d.found : d.prm));
  // Wie Claude: automatisch registrieren, wo es geht (CIMD braucht unsere veröffentlichte Client-Datei).
  const client = !oauth ? "dcr" : d!.meta.registration_endpoint ? "dcr" : d!.meta.client_id_metadata_document_supported ? "cimd" : "custom";
  return { auth: needsAuth ? "now" : oauth ? "ondemand" : "none", client, oauth };
}

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));

// Der eigene Header erzwingt eine CORS-Vorabfrage: Ohne sie schickt der Browser das Formular ab, liest nur die Antwort
// nicht – der Code wäre verbraucht und der Weg über den Proxy liefe in "invalid_grant".
async function tokenRequest(o: Omit<McpToken, "accessToken">, params: Record<string, string>): Promise<Pick<McpToken, "accessToken" | "refreshToken" | "expiresAt">> {
  const form = new URLSearchParams({ ...params, client_id: o.clientId, resource: o.resource });
  if (o.clientSecret) form.set("client_secret", o.clientSecret);
  const r = await rawFetch(o.tokenEndpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", "MCP-Protocol-Version": PROTOCOL }, body: form.toString() });
  let j: any = {};
  try { j = JSON.parse(r.text); } catch { j = Object.fromEntries(new URLSearchParams(r.text)); }
  if (r.status < 200 || r.status >= 300 || !j.access_token) throw new Error(j.error_description || j.error || `Token-Fehler (HTTP ${r.status})`);
  return { accessToken: j.access_token, refreshToken: j.refresh_token || undefined, expiresAt: j.expires_in ? Date.now() + Number(j.expires_in) * 1000 : undefined };
}

export async function refreshToken(t: McpToken): Promise<McpToken> {
  if (!t.refreshToken) throw new McpAuthError("Anmeldung abgelaufen");
  try {
    const n = await tokenRequest(t, { grant_type: "refresh_token", refresh_token: t.refreshToken });
    return { ...t, ...n, refreshToken: n.refreshToken || t.refreshToken };
  } catch { throw new McpAuthError("Anmeldung abgelaufen"); }
}

/** Google-Connectoren meldet die iPhone-App mit der vorhandenen Google-Anmeldung an; danach gelten sie im ganzen Konto. */
export const GOOGLE_HINT = "Verbinde diesen Connector einmal in der iPhone-App von Mythos. Danach funktioniert er automatisch auch hier.";

/** Öffnet ein leeres Popup – muss direkt im Klick passieren, sonst blockiert der Browser es. */
export const openLoginPopup = () => window.open("about:blank", "mythos-mcp-login", "width=520,height=720");

/** OAuth-Login im Popup. Gibt das Token zurück. */
export async function login(server: McpServer, popup?: Window | null): Promise<McpToken> {
  const win = popup || openLoginPopup();
  if (!win) throw new Error("Popup blockiert – bitte Popups für diese Seite erlauben.");
  if (server.clientMode === "app") return appLogin(server, win);
  if (server.clientMode === "google") { try { win.close(); } catch { /* egal */ } throw new Error(GOOGLE_HINT); }
  try {
    const { meta, resource, scope } = await discover(server.url);
    let redirect = LOOPBACK_HOSTS.has(new URL(meta.authorization_endpoint).host) || LOOPBACK_HOSTS.has(new URL(server.url).host) ? LOOPBACK_REDIRECT : redirectUri();
    let clientId: string, clientSecret: string | undefined;
    const register = (uri: string) => rawFetch(meta.registration_endpoint!, {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ client_name: "Mythos", client_uri: window.location.origin, redirect_uris: [uri], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", ...(scope ? { scope } : {}) }),
    });
    if (server.clientMode === "custom") {
      if (!server.clientId) throw new Error("Bitte eine Client-ID angeben.");
      clientId = server.clientId; clientSecret = server.clientSecret || undefined;
    } else if (server.clientMode === "cimd" || (!meta.registration_endpoint && meta.client_id_metadata_document_supported)) {
      clientId = CIMD_URL;
    } else {
      if (!meta.registration_endpoint) throw new Error("Dieser Server erlaubt keine automatische Registrierung – wähle „Eigenen OAuth-Client verwenden“.");
      let reg = await register(redirect);
      // Manche Anbieter lassen nur bekannte Apps oder lokale Adressen zu: dann über 127.0.0.1.
      if (reg.status >= 400 && reg.status < 500 && /redirect/i.test(reg.text) && redirect !== LOOPBACK_REDIRECT) {
        redirect = LOOPBACK_REDIRECT;
        reg = await register(redirect);
      }
      if (reg.status >= 200 && reg.status < 300) {
        const rj = JSON.parse(reg.text);
        clientId = rj.client_id; clientSecret = rj.client_secret;
      } else if (meta.client_id_metadata_document_supported) {
        // Keine Registrierung erlaubt (z. B. Dropbox), aber Client-Dokumente: unsere veröffentlichte Client-Datei.
        clientId = CIMD_URL; redirect = redirectUri();
      } else {
        throw new Error(`Registrierung fehlgeschlagen (HTTP ${reg.status}). Dieser Anbieter lässt nur freigegebene Apps zu.`);
      }
    }
    const verifier = random(48), state = random(16);
    const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    const auth = new URL(meta.authorization_endpoint);
    const q: Record<string, string> = { response_type: "code", client_id: clientId, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: "S256", state, resource };
    if (scope) q.scope = scope;
    for (const [k, v] of Object.entries(q)) auth.searchParams.set(k, v);
    win.location.href = auth.toString();
    const code = redirect === LOOPBACK_REDIRECT ? await waitForPastedCode(state, win, new URL(server.url).host) : await waitForCode(state, win);
    const base = { tokenEndpoint: meta.token_endpoint, clientId, clientSecret, resource };
    return { ...base, ...(await tokenRequest(base, { grant_type: "authorization_code", code, redirect_uri: redirect, code_verifier: verifier })) };
  } catch (e) {
    try { win.close(); } catch { /* egal */ }
    throw e;
  }
}

// ---- Mythos-App (Slack, Google, GitHub …): Anmeldung über die Server-Funktion connector-app ----

let appCache: { at: number; urls: string[] } | null = null;

/** Adressen, für die ein Admin die Mythos-App freigeschaltet hat (kurz zwischengespeichert). */
export async function availableApps(): Promise<string[]> {
  if (appCache && Date.now() - appCache.at < 60_000) return appCache.urls;
  try {
    const { data } = await supabase.functions.invoke("connector-app", { body: { action: "available" } });
    appCache = { at: Date.now(), urls: Array.isArray(data?.urls) ? data.urls : [] };
  } catch { appCache = { at: Date.now(), urls: [] }; }
  return appCache.urls;
}

/** Token aus der Rückleitung der Mythos-App lesen (base64url-JSON). */
export function decodeAppResult(raw: string): { url: string; name: string; oauth: McpToken } | null {
  try {
    const bin = atob(raw.replace(/-/g, "+").replace(/_/g, "/"));
    const j = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
    return j?.oauth?.accessToken && j?.oauth?.tokenEndpoint ? j : null;
  } catch { return null; }
}

async function appLogin(server: McpServer, win: Window): Promise<McpToken> {
  try {
    const state = random(16);
    const { data, error } = await supabase.functions.invoke("connector-app", { body: { action: "start", url: server.url, client: "web", state } });
    if (error || !data?.url) {
      let msg = data?.error as string | undefined;
      try { msg = msg || (await (error as { context?: Response })?.context?.json())?.error; } catch { /* egal */ }
      throw new Error(msg || "Anmeldung konnte nicht gestartet werden.");
    }
    win.location.href = data.url;
    const r = await waitForResult(state, win);
    const got = r.app ? decodeAppResult(r.app) : null;
    if (!got) throw new Error("Anmeldung fehlgeschlagen");
    return got.oauth;
  } catch (e) {
    try { win.close(); } catch { /* egal */ }
    throw e;
  }
}

const RESULT_KEY = "mythos.mcpOauthResult";

type CallbackResult = { state?: string; code?: string; error?: string; app?: string };

async function waitForCode(state: string, win: Window): Promise<string> {
  const r = await waitForResult(state, win);
  if (!r.code) throw new Error(r.error || "Anmeldung fehlgeschlagen");
  return r.code;
}

/** Wartet auf die Rückleitung (/mcp-callback meldet sich per postMessage oder localStorage). */
function waitForResult(state: string, win: Window): Promise<CallbackResult> {
  return new Promise((resolve, reject) => {
    const done = (r: CallbackResult | null) => {
      if (!r || r.state !== state) return;
      cleanup();
      if (r.code || r.app) resolve(r); else reject(new Error(r.error || "Anmeldung fehlgeschlagen"));
    };
    const onMsg = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.type === "mythos-mcp-oauth") done(e.data); };
    const onStorage = (e: StorageEvent) => { if (e.key === RESULT_KEY && e.newValue) { try { done(JSON.parse(e.newValue)); } catch { /* egal */ } } };
    // win.closed ist nach manchen Login-Seiten (COOP) immer true – darum nur eine Zeitgrenze.
    void win;
    const timer = setInterval(() => {
      try { const v = localStorage.getItem(RESULT_KEY); if (v) done(JSON.parse(v)); } catch { /* egal */ }
    }, 700);
    const limit = setTimeout(() => { cleanup(); reject(new Error("Anmeldung abgebrochen")); }, 5 * 60_000);
    const cleanup = () => {
      clearInterval(timer); clearTimeout(limit); window.removeEventListener("message", onMsg); window.removeEventListener("storage", onStorage);
      try { localStorage.removeItem(RESULT_KEY); } catch { /* egal */ }
    };
    window.addEventListener("message", onMsg);
    window.addEventListener("storage", onStorage);
  });
}

// ---- Rückleitung an 127.0.0.1: Adresse aus dem Anmeldefenster einfügen lassen ----

/** auto = die Browser-Erweiterung holt die Adresse selbst ab, der Nutzer muss nichts kopieren. */
export type PastePrompt = { provider: string; auto?: boolean; submit: (url: string) => string | null; cancel: () => void };
let pastePrompt: PastePrompt | null = null;
const pasteListeners = new Set<() => void>();
const setPastePrompt = (p: PastePrompt | null) => { pastePrompt = p; pasteListeners.forEach(f => f()); };
export const pastePromptStore = {
  get: () => pastePrompt,
  subscribe: (f: () => void) => { pasteListeners.add(f); return () => { pasteListeners.delete(f); }; },
};

/** Liest code/state aus der kopierten Adresse. Gibt einen Fehlertext zurück oder null bei Erfolg. */
export function parseCallbackUrl(text: string, state: string): { code?: string; error?: string } {
  const m = text.trim().match(/https?:\/\/\S+/);
  let u: URL;
  try { u = new URL(m ? m[0] : text.trim()); } catch { return { error: "Das ist keine Adresse. Bitte die ganze Adresse aus dem Anmeldefenster kopieren." }; }
  const p = u.searchParams;
  if (p.get("error")) return { error: p.get("error_description") || p.get("error") || "Anmeldung abgelehnt" };
  if (!p.get("code")) return { error: "In der Adresse fehlt der Anmelde-Code. Erst im Fenster anmelden, dann die Adresse kopieren." };
  if (p.get("state") !== state) return { error: "Die Adresse gehört zu einem älteren Anmeldeversuch. Bitte neu anmelden." };
  return { code: p.get("code")! };
}

function waitForPastedCode(state: string, win: Window, provider: string): Promise<string> {
  return new Promise((resolve, reject) => {
    // Browser-Erweiterung da? Dann holt sie die Adresse selbst aus dem Anmeldefenster.
    const fromExtension = (e: MessageEvent) => {
      const d = e.data;
      if (e.source !== window || !d || d.source !== "mythos-ext" || d.state !== state) return;
      if (d.type === "login-wait") setPastePrompt({ ...prompt, auto: true });
      else if (d.type === "login-none") setPastePrompt(prompt);
      else if (d.type === "login-url" && typeof d.url === "string") prompt.submit(d.url);
    };
    const end = () => { clearTimeout(limit); window.removeEventListener("message", fromExtension); setPastePrompt(null); try { win.close(); } catch { /* egal */ } };
    const limit = setTimeout(() => { end(); reject(new Error("Anmeldung abgebrochen")); }, 10 * 60_000);
    const prompt: PastePrompt = {
      provider,
      submit: (url) => {
        const r = parseCallbackUrl(url, state);
        if (r.error && !r.code) {
          if (/abgelehnt|denied/i.test(r.error) || url.includes("error=")) { end(); reject(new Error(r.error)); return null; }
          return r.error;
        }
        end();
        resolve(r.code!);
        return null;
      },
      cancel: () => { end(); reject(new Error("Anmeldung abgebrochen")); },
    };
    setPastePrompt(prompt);
    window.addEventListener("message", fromExtension);
    window.postMessage({ source: "mythos-web", type: "login-catch", state }, window.location.origin);
  });
}

/** Wird von der Seite /mcp-callback im Popup aufgerufen. */
export function reportCallback() {
  const p = new URLSearchParams(window.location.search);
  // Die Mythos-App liefert ihr Ergebnis im Fragment (#app=…), damit Token nicht in Server-Logs stehen.
  const h = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const get = (k: string) => h.get(k) || p.get(k) || undefined;
  const r = { type: "mythos-mcp-oauth", state: get("state") || "", code: get("code"), app: get("app"), error: get("error_description") || get("error") };
  if (r.app || h.toString()) try { history.replaceState(null, "", window.location.pathname); } catch { /* egal */ }
  try { localStorage.setItem(RESULT_KEY, JSON.stringify(r)); } catch { /* egal */ }
  try { window.opener?.postMessage(r, window.location.origin); } catch { /* egal */ }
  return !!(r.code || r.app);
}
