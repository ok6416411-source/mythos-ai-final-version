// Ein-Klick-Anmeldung für Anbieter ohne automatische Registrierung (Slack, Google, GitHub, Dropbox, Asana, HubSpot, Box).
// - POST {action:"available"}: welche Anbieter der Admin freigeschaltet hat (keine Geheimnisse)
// - POST {action:"start", url, client, state, port?}: Anmeldeadresse (Nutzer-JWT oder api_key von Mythos Code)
// - GET ?code&state: Rückleitung des Anbieters → Token holen, am Konto speichern, zurück zur App
// - POST Formular grant_type=refresh_token, client_id=app:<id>: Token erneuern (Secret bleibt hier)
// - POST {action:"status"|"save"|"remove"}: nur Admins, Client-ID und Secret je Anbieter
import { versionReply } from "../_shared/versionReply.ts";
import { createClient } from "npm:@supabase/supabase-js@2.103.3";
import { SITE_URL } from "../_shared/site.ts";
import {
  CONNECTOR_APPS, CONNECTOR_TARGETS, isAppId, normalizeToken, pkce, readState, secretName, signState, targetFor,
  type AppState, type ConnectorAppId,
} from "../_shared/connectorApps.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, accept, mcp-protocol-version",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const URL_ = Deno.env.get("SUPABASE_URL") || "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const FN_URL = `${URL_.replace(/\/$/, "")}/functions/v1/connector-app`;
const db = createClient(URL_, SERVICE, { auth: { persistSession: false } });

type Creds = { id: string; secret: string };

async function creds(app: ConnectorAppId): Promise<Creds | null> {
  const { data } = await db.from("app_secrets").select("value").eq("name", secretName(app)).maybeSingle();
  try { const c = JSON.parse(String(data?.value || "")); return c?.id && c?.secret ? c : null; } catch { return null; }
}

async function sha256(s: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Nutzer aus dem Anmelde-Token (Website, iPhone) oder dem API-Schlüssel (Mythos Code). */
async function userOf(req: Request, body: Record<string, unknown>): Promise<string | null> {
  const key = typeof body.api_key === "string" ? body.api_key : "";
  if (key) {
    const { data: k } = await db.from("api_keys").select("user_id,revoked").eq("key_hash", await sha256(key)).maybeSingle();
    return k && !k.revoked ? k.user_id as string : null;
  }
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token || token === ANON) return null;
  const { data } = await createClient(URL_, ANON).auth.getClaims(token);
  return (data?.claims?.sub as string) || null;
}

async function isAdmin(uid: string) {
  const { data } = await db.rpc("has_role", { _user_id: uid, _role: "admin" });
  return data === true;
}

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Zurück zur App, aus der die Anmeldung kam – mit Ergebnis oder Fehler. */
function backTo(s: Pick<AppState, "c" | "p" | "cs">, params: Record<string, string>) {
  const q = new URLSearchParams({ ...params, ...(s.cs ? { state: s.cs } : {}) }).toString();
  if (s.c === "code" && s.p) return `http://127.0.0.1:${s.p}/callback?${q}`;
  if (s.c === "ios") return `mythosai://mcp-callback?${q}`;
  // Website: im Fragment, damit Token nicht in Server-Logs landen.
  return `${SITE_URL}/mcp-callback#${q}`;
}

const redirect = (to: string) => new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store" } });

function page(title: string, text: string) {
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<body style="font-family:system-ui;background:#0b0b10;color:#eee;display:grid;place-items:center;height:100vh;margin:0;text-align:center"><div><h2>${title}</h2><p style="opacity:.7">${text}</p></div></body>`,
    { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function exchange(app: ConnectorAppId, c: Creds, params: Record<string, string>, resource?: string) {
  const def = CONNECTOR_APPS[app];
  const form = new URLSearchParams({ ...params, client_id: c.id, client_secret: c.secret });
  if (def.resource && resource) form.set("resource", resource);
  const r = await fetch(def.token, {
    method: "POST", body: form.toString(), signal: AbortSignal.timeout(20_000),
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
  });
  const text = await r.text();
  let j: Record<string, unknown> = {};
  try { j = JSON.parse(text); } catch { j = Object.fromEntries(new URLSearchParams(text)); }
  const t = normalizeToken(j);
  if (!r.ok || !t) throw new Error(String(j.error_description || j.error || `Token-Fehler (HTTP ${r.status})`));
  return t;
}

async function callback(u: URL) {
  const s = await readState(SERVICE, u.searchParams.get("state") || "");
  if (!s) return page("Anmeldung abgelaufen", "Bitte in Mythos noch einmal auf „Verbinden“ tippen.");
  const err = u.searchParams.get("error");
  if (err) return redirect(backTo(s, { error: u.searchParams.get("error_description") || err }));
  const code = u.searchParams.get("code");
  const target = targetFor(s.t);
  if (!code || !target) return redirect(backTo(s, { error: "Anmeldung abgebrochen" }));
  const c = await creds(target.app);
  if (!c) return redirect(backTo(s, { error: `${target.name} ist noch nicht freigeschaltet.` }));
  try {
    const { verifier } = await pkce(SERVICE, s.n);
    const t = await exchange(target.app, c, { grant_type: "authorization_code", code, redirect_uri: FN_URL, code_verifier: verifier }, target.url);
    const oauth = { tokenEndpoint: FN_URL, clientId: "app:" + target.app, resource: target.url, ...t };
    // Am Konto speichern (falls die Tabelle schon da ist); die App bekommt das Token zusätzlich direkt.
    await db.from("user_connectors").upsert(
      { user_id: s.u, url: target.url, name: target.name, enabled: true, config: { clientMode: "app" }, oauth },
      { onConflict: "user_id,url" },
    ).then(() => {}, () => {});
    return redirect(backTo(s, { app: b64(JSON.stringify({ url: target.url, name: target.name, oauth })) }));
  } catch (e) {
    return redirect(backTo(s, { error: e instanceof Error ? e.message : "Anmeldung fehlgeschlagen" }));
  }
}

async function refresh(req: Request) {
  const form = new URLSearchParams(await req.text());
  const id = String(form.get("client_id") || "").replace(/^app:/, "");
  const rt = form.get("refresh_token");
  if (form.get("grant_type") !== "refresh_token" || !rt || !isAppId(id)) return json({ error: "invalid_request" }, 400);
  const c = await creds(id);
  if (!c) return json({ error: "invalid_client", error_description: "Anbieter nicht freigeschaltet" }, 400);
  try {
    const t = await exchange(id, c, { grant_type: "refresh_token", refresh_token: rt }, form.get("resource") || undefined);
    return json({
      access_token: t.accessToken, token_type: "Bearer", refresh_token: t.refreshToken || rt,
      ...(t.expiresAt ? { expires_in: Math.max(60, Math.round((t.expiresAt - Date.now()) / 1000)) } : {}),
    });
  } catch (e) {
    return json({ error: "invalid_grant", error_description: e instanceof Error ? e.message : "Erneuern fehlgeschlagen" }, 400);
  }
}

Deno.serve(async (req) => {
  const stand = versionReply(req); if (stand) return stand;
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const u = new URL(req.url);
  if (req.method === "GET") return callback(u);
  if (req.method !== "POST") return json({ error: "Methode nicht erlaubt" }, 405);
  if (!URL_ || !SERVICE || !ANON) return json({ error: "Konfiguration fehlt" }, 503);
  if ((req.headers.get("content-type") || "").includes("application/x-www-form-urlencoded")) return refresh(req);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Ungültige Anfrage" }, 400); }
  const action = String(body.action || "");

  if (action === "available") {
    const { data } = await db.from("app_secrets").select("name").like("name", "CONNECTOR_APP_%");
    const names = new Set((data || []).map((r: { name: string }) => r.name));
    const apps = (Object.keys(CONNECTOR_APPS) as ConnectorAppId[]).filter((id) => names.has(secretName(id)));
    const urls = Object.entries(CONNECTOR_TARGETS).filter(([, t]) => apps.includes(t.app)).map(([url]) => url);
    return json({ apps, urls });
  }

  const uid = await userOf(req, body);
  if (!uid) return json({ error: "Bitte anmelden." }, 401);

  if (action === "start") {
    const target = targetFor(String(body.url || ""));
    if (!target) return json({ error: "Dieser Connector braucht keine Mythos-App." }, 400);
    const c = await creds(target.app);
    if (!c) return json({ error: `${target.name} ist noch nicht freigeschaltet. Ein Admin muss die Mythos-App einmal eintragen.`, missing: true }, 409);
    const client = body.client === "code" ? "code" : body.client === "ios" ? "ios" : "web";
    const port = Number(body.port || 0);
    if (client === "code" && !(port >= 1024 && port <= 65535)) return json({ error: "Ungültiger Port" }, 400);
    const cs = String(body.state || "").slice(0, 64);
    const n = crypto.randomUUID();
    const state = await signState(SERVICE, { u: uid, t: target.url, c: client, ...(client === "code" ? { p: port } : {}), n, e: Date.now() + 15 * 60_000, ...(cs ? { cs } : {}) });
    const { challenge } = await pkce(SERVICE, n);
    const def = CONNECTOR_APPS[target.app];
    const auth = new URL(def.authorize);
    const q: Record<string, string> = {
      response_type: "code", client_id: c.id, redirect_uri: FN_URL, state, code_challenge: challenge, code_challenge_method: "S256",
      ...(target.scopes.length ? { scope: target.scopes.join(" ") } : {}), ...(def.resource ? { resource: target.url } : {}), ...(def.extra || {}),
    };
    for (const [k, v] of Object.entries(q)) auth.searchParams.set(k, v);
    return json({ url: auth.toString(), name: target.name });
  }

  if (!(await isAdmin(uid))) return json({ error: "Nur für Admins." }, 403);
  if (action === "status") {
    const { data } = await db.from("app_secrets").select("name,value,updated_at").like("name", "CONNECTOR_APP_%");
    const byName = new Map((data || []).map((r: { name: string; value: string; updated_at: string }) => [r.name, r]));
    return json({
      redirect: FN_URL,
      apps: (Object.keys(CONNECTOR_APPS) as ConnectorAppId[]).map((id) => {
        const row = byName.get(secretName(id));
        let clientId = "";
        try { clientId = row ? String(JSON.parse(row.value).id || "") : ""; } catch { /* egal */ }
        return { id, name: CONNECTOR_APPS[id].name, console: CONNECTOR_APPS[id].console, configured: !!row, clientId: clientId ? clientId.slice(0, 6) + "…" : "", updated: row?.updated_at || null };
      }),
    });
  }
  const app = String(body.app || "");
  if (!isAppId(app)) return json({ error: "Unbekannter Anbieter" }, 400);
  if (action === "remove") {
    const { error } = await db.from("app_secrets").delete().eq("name", secretName(app));
    return error ? json({ error: "Entfernen fehlgeschlagen." }, 500) : json({ ok: true });
  }
  if (action === "save") {
    const id = String(body.client_id || "").trim(), secret = String(body.client_secret || "").trim();
    if (!/^\S{4,300}$/.test(id) || !/^\S{4,500}$/.test(secret)) return json({ error: "Bitte Client-ID und Client-Secret eintragen." }, 400);
    const { error } = await db.from("app_secrets").upsert({ name: secretName(app), value: JSON.stringify({ id, secret }), updated_at: new Date().toISOString() });
    return error ? json({ error: "Speichern fehlgeschlagen." }, 500) : json({ ok: true });
  }
  return json({ error: "Unbekannte Aktion" }, 400);
});
