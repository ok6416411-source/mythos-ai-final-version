// Connectoren am Konto: Der Browser behält eine Kopie (schnell, offline), die Tabelle user_connectors ist
// die gemeinsame Quelle für Website und Mythos Code. Einmal verbunden heißt überall verbunden.
//
// Abgleich mit einem Schnappschuss des zuletzt synchronisierten Stands je Adresse:
// - lokal geändert, Server unverändert -> hochladen
// - Server geändert -> Server gewinnt
// - lokal gelöscht, war synchronisiert -> auf dem Server löschen
// - auf dem Server gelöscht, war synchronisiert -> lokal entfernen
import { supabase } from "@/integrations/supabase/client";
import { MCP_EVENT, getMcpServers, newId, setMcpServers, type McpServer, type McpToken } from "@/lib/chatPrefs";

type Config = Pick<McpServer, "auth" | "headers" | "authMode" | "clientMode" | "clientId" | "clientSecret">;
export type ConnectorRow = { url: string; name: string; enabled: boolean; config: Config | null; oauth: McpToken | null };
type Snap = { uid: string | null; map: Record<string, { c: string; url: string }> };

const SNAP_KEY = "mythos.mcpSync";
// Tabelle ist (noch) nicht in den generierten Typen.
const table = () => (supabase as unknown as { from: (t: string) => any }).from("user_connectors"); // eslint-disable-line @typescript-eslint/no-explicit-any

/** Gleiche Adresse = gleicher Connector (Host ohne Groß/Klein, ohne Schrägstrich am Ende). */
export function connectorKey(url: string): string {
  try { const u = new URL(url.trim()); return (u.protocol + "//" + u.host.toLowerCase() + u.pathname.replace(/\/+$/, "") + u.search); }
  catch { return url.trim().replace(/\/+$/, ""); }
}

/** Stabile Darstellung zum Vergleichen: Schlüssel sortiert, leere Werte weg. */
function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as object).sort()) {
      const x = stable((v as Record<string, unknown>)[k]);
      if (x === undefined || x === null || x === "" || (typeof x === "object" && !Array.isArray(x) && !Object.keys(x as object).length)) continue;
      out[k] = x;
    }
    return out;
  }
  return v;
}
const configOf = (s: McpServer): Config => ({ auth: s.auth, headers: s.headers, authMode: s.authMode, clientMode: s.clientMode, clientId: s.clientId, clientSecret: s.clientSecret });
export const canonLocal = (s: McpServer) => JSON.stringify(stable({ enabled: !!s.enabled, config: configOf(s), oauth: s.oauth ?? null }));
export const canonRow = (r: ConnectorRow) => JSON.stringify(stable({ enabled: !!r.enabled, config: r.config || {}, oauth: r.oauth ?? null }));

function applyRow(base: McpServer | null, r: ConnectorRow): McpServer {
  const c = r.config || {};
  return {
    id: base?.id || newId(), name: base?.name || r.name, url: r.url, enabled: !!r.enabled,
    auth: c.auth, headers: c.headers, authMode: c.authMode, clientMode: c.clientMode, clientId: c.clientId, clientSecret: c.clientSecret,
    oauth: r.oauth ?? undefined,
  };
}

/** Reiner Abgleich ohne Netz (testbar): neuer lokaler Stand und neuer Schnappschuss. */
export function mergeConnectors(local: McpServer[], rows: ConnectorRow[], snap: Snap["map"]): { list: McpServer[]; map: Snap["map"] } {
  const remote = new Map(rows.map(r => [connectorKey(r.url), r]));
  const list: McpServer[] = [], map: Snap["map"] = {};
  const localKeys = new Set(local.map(l => connectorKey(l.url)));
  for (const l of local) {
    const k = connectorKey(l.url), r = remote.get(k), S = snap[k];
    if (r) {
      remote.delete(k);
      const L = canonLocal(l), R = canonRow(r);
      if (L === R) { list.push(l); map[k] = { c: R, url: r.url }; }
      else if (S && S.c !== L && S.c === R) { list.push(l); map[k] = S; } // nur lokal geändert -> wird hochgeladen
      else { list.push(applyRow(l, r)); map[k] = { c: R, url: r.url }; } // Server gewinnt
    } else if (!S) {
      list.push(l); // neu auf diesem Gerät -> wird hochgeladen
    } // sonst: auf dem Server gelöscht -> lokal weg
  }
  for (const [k, r] of remote) {
    if (snap[k] && !localKeys.has(k)) map[k] = snap[k]; // hier gelöscht, als offline -> beim Hochladen löschen
    else { list.push(applyRow(null, r)); map[k] = { c: canonRow(r), url: r.url }; }
  }
  return { list, map };
}

function loadSnap(): Snap {
  try { const s = JSON.parse(localStorage.getItem(SNAP_KEY) || "null"); if (s && typeof s === "object" && s.map) return s; } catch { /* egal */ }
  return { uid: null, map: {} };
}
const saveSnap = (s: Snap) => { try { localStorage.setItem(SNAP_KEY, JSON.stringify(s)); } catch { /* egal */ } };

let uid: string | null = null;
let queue: Promise<unknown> = Promise.resolve();
let timer: ReturnType<typeof setTimeout> | undefined;
let available = true; // false, wenn die Tabelle (noch) fehlt – dann bleibt alles lokal wie bisher
const serial = <T,>(fn: () => Promise<T>) => (queue = queue.then(fn, fn)) as Promise<T>;

async function pull() {
  if (!uid) return;
  const { data, error } = await table().select("url,name,enabled,config,oauth");
  if (error) { available = !/user_connectors|does not exist|schema cache|PGRST2/i.test(error.message + " " + (error.code || "")); return; }
  available = true;
  const snap = loadSnap();
  // Anderes Konto im selben Browser: dessen Connectoren gehören nicht zu diesem.
  const local = snap.uid && snap.uid !== uid ? [] : getMcpServers();
  const { list, map } = mergeConnectors(local, (data || []) as ConnectorRow[], snap.uid === uid ? snap.map : {});
  saveSnap({ uid, map });
  if (JSON.stringify(list) !== JSON.stringify(getMcpServers())) setMcpServers(list);
  await push();
}

async function push() {
  if (!uid || !available) return;
  const snap = loadSnap();
  if (snap.uid && snap.uid !== uid) return;
  snap.uid = uid;
  const local = getMcpServers(), keys = new Set<string>();
  for (const s of local) {
    const k = connectorKey(s.url), c = canonLocal(s);
    keys.add(k);
    if (snap.map[k]?.c === c) continue;
    const row = { user_id: uid, url: snap.map[k]?.url || s.url.trim(), name: s.name.slice(0, 80) || "Connector", enabled: !!s.enabled, config: stable(configOf(s)), oauth: s.oauth ?? null };
    const { error } = await table().upsert(row, { onConflict: "user_id,url" });
    if (!error) snap.map[k] = { c, url: row.url };
  }
  for (const [k, v] of Object.entries(snap.map)) {
    if (keys.has(k)) continue;
    const { error } = await table().delete().eq("url", v.url);
    if (!error) delete snap.map[k];
  }
  saveSnap(snap);
}

const schedulePush = () => { clearTimeout(timer); timer = setTimeout(() => { serial(push).catch(() => {}); }, 700); };

/** Neuestes Token vom Server, bevor dieses Gerät selbst erneuert (sonst verbrauchen zwei Geräte dasselbe Refresh-Token). */
export async function latestToken(url: string): Promise<McpToken | null> {
  if (!uid || !available) return null;
  const k = connectorKey(url);
  const { data } = await table().select("url,oauth");
  const row = ((data || []) as { url: string; oauth: McpToken | null }[]).find(r => connectorKey(r.url) === k);
  return row?.oauth ?? null;
}

/** Jetzt mit dem Konto abgleichen (z. B. beim Öffnen der Connectoren). */
export const syncConnectorsNow = () => serial(pull).catch(() => {});

let started = false;
export function startConnectorSync() {
  if (started || typeof window === "undefined") return;
  started = true;
  supabase.auth.onAuthStateChange((_e, session) => {
    const id = session?.user?.id ?? null;
    if (id && id !== uid) { uid = id; setTimeout(() => { syncConnectorsNow(); }, 0); }
    else if (!id && uid) {
      // Abgemeldet: Connectoren bleiben am Konto, aber nicht offen im Browser liegen.
      uid = null;
      try { localStorage.removeItem(SNAP_KEY); } catch { /* egal */ }
      if (available) setMcpServers([]);
    }
  });
  window.addEventListener(MCP_EVENT, schedulePush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && uid) syncConnectorsNow(); });
}
