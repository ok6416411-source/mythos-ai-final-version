// Anbieter, die keine automatische Registrierung erlauben (Slack, Google, GitHub, Dropbox …).
// Für sie gibt es je eine „Mythos-App“: Der Admin trägt Client-ID und Secret einmal ein
// (nur Service-Role liest sie aus app_secrets), danach meldet sich jeder Nutzer mit einem Klick an.
// Rückleitung für alle Anbieter: <SUPABASE_URL>/functions/v1/connector-app

export type ConnectorAppId = "google" | "slack" | "github" | "dropbox" | "asana" | "hubspot" | "box";

export type ConnectorApp = {
  id: ConnectorAppId;
  name: string;
  authorize: string;
  token: string;
  /** Wo der Admin die App anlegt */
  console: string;
  /** resource-Parameter mitschicken (MCP-eigene Anmeldeserver) */
  resource?: boolean;
  extra?: Record<string, string>;
};

export const CONNECTOR_APPS: Record<ConnectorAppId, ConnectorApp> = {
  google: {
    id: "google", name: "Google (Gmail, Kalender, Drive)",
    authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token",
    console: "https://console.cloud.google.com/apis/credentials",
    extra: { access_type: "offline", prompt: "consent", include_granted_scopes: "true" },
  },
  slack: {
    id: "slack", name: "Slack",
    authorize: "https://slack.com/oauth/v2_user/authorize", token: "https://slack.com/api/oauth.v2.user.access",
    console: "https://api.slack.com/apps", resource: true,
  },
  github: {
    id: "github", name: "GitHub",
    authorize: "https://github.com/login/oauth/authorize", token: "https://github.com/login/oauth/access_token",
    console: "https://github.com/settings/applications/new",
  },
  dropbox: {
    id: "dropbox", name: "Dropbox",
    authorize: "https://www.dropbox.com/oauth2/authorize", token: "https://api.dropboxapi.com/oauth2/token",
    console: "https://www.dropbox.com/developers/apps", resource: true, extra: { token_access_type: "offline" },
  },
  asana: {
    id: "asana", name: "Asana",
    authorize: "https://app.asana.com/-/oauth_authorize", token: "https://app.asana.com/-/oauth_token",
    console: "https://app.asana.com/0/my-apps", resource: true,
  },
  hubspot: {
    id: "hubspot", name: "HubSpot",
    authorize: "https://mcp.hubspot.com/oauth/authorize/user", token: "https://mcp.hubspot.com/oauth/v3/token",
    console: "https://app.hubspot.com/developer", resource: true,
  },
  box: {
    id: "box", name: "Box",
    authorize: "https://account.box.com/api/oauth2/authorize", token: "https://api.box.com/oauth2/token",
    console: "https://app.box.com/developers/console", resource: true,
  },
};

/** Connector-Adresse → App und Scopes (aus den Ressourcen-Beschreibungen der Anbieter). */
export const CONNECTOR_TARGETS: Record<string, { app: ConnectorAppId; name: string; scopes: string[] }> = {
  "https://gmailmcp.googleapis.com/mcp/v1": { app: "google", name: "Gmail", scopes: ["https://www.googleapis.com/auth/gmail.modify", "https://www.googleapis.com/auth/gmail.send"] },
  "https://calendarmcp.googleapis.com/mcp/v1": { app: "google", name: "Google Kalender", scopes: ["https://www.googleapis.com/auth/calendar"] },
  "https://drivemcp.googleapis.com/mcp/v1": { app: "google", name: "Google Drive", scopes: ["https://www.googleapis.com/auth/drive"] },
  "https://mcp.slack.com/mcp": { app: "slack", name: "Slack", scopes: ["search:read.public", "search:read.private", "search:read.im", "search:read.mpim", "search:read.files", "search:read.users", "channels:history", "groups:history", "im:history", "mpim:history", "channels:read", "groups:read", "im:read", "mpim:read", "chat:write", "users:read", "users:read.email", "canvases:read", "canvases:write", "files:read", "reactions:write"] },
  "https://api.githubcopilot.com/mcp/": { app: "github", name: "GitHub", scopes: ["repo", "read:org", "read:user", "user:email", "gist", "notifications", "project"] },
  "https://mcp.dropbox.com/mcp": { app: "dropbox", name: "Dropbox", scopes: ["account_info.read", "files.metadata.read", "files.metadata.write", "files.content.read", "files.content.write", "sharing.read", "sharing.write"] },
  "https://mcp.asana.com/v2/mcp": { app: "asana", name: "Asana", scopes: ["default"] },
  "https://mcp.hubspot.com/": { app: "hubspot", name: "HubSpot", scopes: [] },
  "https://mcp.box.com": { app: "box", name: "Box", scopes: [] },
};

export const secretName = (id: ConnectorAppId) => `CONNECTOR_APP_${id.toUpperCase()}`;
export const isAppId = (v: unknown): v is ConnectorAppId => typeof v === "string" && v in CONNECTOR_APPS;

/** Gleiche Adresse unabhängig vom Schrägstrich am Ende. */
export function targetFor(url: string) {
  const norm = (s: string) => s.trim().replace(/\/+$/, "").toLowerCase();
  const key = Object.keys(CONNECTOR_TARGETS).find((k) => norm(k) === norm(url));
  return key ? { url: key, ...CONNECTOR_TARGETS[key] } : null;
}

const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function hmac(key: string, data: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}

export type AppState = { u: string; t: string; c: "web" | "code" | "ios"; p?: number; n: string; e: number; cs?: string };

/** Signierter Zustand (kein Speicher nötig): wer, welcher Connector, wohin zurück, bis wann. */
export async function signState(key: string, s: AppState) {
  const body = b64url(enc.encode(JSON.stringify(s)));
  return body + "." + b64url((await hmac(key, "state:" + body)).slice(0, 18));
}

export async function readState(key: string, raw: string): Promise<AppState | null> {
  const [body, sig] = String(raw || "").split(".");
  if (!body || !sig) return null;
  if (b64url((await hmac(key, "state:" + body)).slice(0, 18)) !== sig) return null;
  try {
    const s = JSON.parse(new TextDecoder().decode(fromB64url(body))) as AppState;
    return s.e > Date.now() ? s : null;
  } catch { return null; }
}

/** PKCE ohne Speicher: Der Prüfwert hängt am signierten Zustand. */
export async function pkce(key: string, nonce: string) {
  const verifier = b64url(await hmac(key, "pkce:" + nonce)) + b64url(await hmac(key, "pkce2:" + nonce));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(verifier))));
  return { verifier, challenge };
}

/** Token-Antwort der Anbieter vereinheitlichen (Slack legt den Nutzer-Token teils unter authed_user ab). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeToken(j: Record<string, any>) {
  const src = j?.access_token ? j : j?.authed_user?.access_token ? j.authed_user : j;
  const access = src?.access_token as string | undefined;
  if (!access) return null;
  const expires = Number(src.expires_in || 0);
  return { accessToken: access, refreshToken: (src.refresh_token as string | undefined) || undefined, expiresAt: expires > 0 ? Date.now() + expires * 1000 : undefined };
}
