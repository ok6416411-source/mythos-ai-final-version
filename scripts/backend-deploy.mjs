// Bringt das eigene Supabase-Projekt auf den Stand des Repos: Datenbank-Schritte, Login-Einstellungen, Zeitplan.
// Braucht nur SUPABASE_ACCESS_TOKEN; das Projekt steht in backend.json (projectId). Darf beliebig oft laufen.
// Die Server-Funktionen selbst stellt danach die Supabase-CLI bereit (siehe .github/workflows/backend-deploy.yml).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const token = process.env.SUPABASE_ACCESS_TOKEN, ref = process.env.REF || JSON.parse(fs.readFileSync(path.join(root, "backend.json"), "utf8")).projectId;
const API = process.env.SUPABASE_API || "https://api.supabase.com", SITE = process.env.SITE || "https://mythos-ai-final-versionolololo.lovable.app";
if (!token || !/^[a-z0-9]{20}$/.test(ref || "")) { console.error("SUPABASE_ACCESS_TOKEN oder projectId in backend.json fehlt."); process.exit(1); }

async function api(method, p, body) {
  for (let i = 0; ; i++) {
    const r = await fetch(`${API}/v1/projects/${ref}${p}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(120_000) }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
    const text = await r.text();
    if (r.ok) return text ? JSON.parse(text) : null;
    // Nur lesende Aufrufe und Überlastung wiederholen – ein abgebrochener Schritt könnte schon gelaufen sein.
    if (i < 3 && (r.status === 429 || (method === "GET" && (r.status === 0 || r.status >= 500)))) { await new Promise((ok) => setTimeout(ok, 4000 * (i + 1))); continue; }
    throw new Error(`${method} ${p}: ${r.status} ${text.slice(0, 500)}`);
  }
}
const sql = (query) => api("POST", "/database/query", { query });
const quote = (s) => "'" + String(s).replace(/'/g, "''") + "'";

let state = "";
for (let i = 0; i < 40; i++) {
  state = (await api("GET", "")).status;
  if (state === "ACTIVE_HEALTHY") break;
  if (state === "INACTIVE") { console.log("Projekt ist pausiert – wird geweckt."); await api("POST", "/restore", {}); }
  await new Promise((ok) => setTimeout(ok, 15_000));
}
if (state !== "ACTIVE_HEALTHY") throw new Error(`Projekt ist nicht bereit (${state}).`);

// Dieselbe Merkliste wie die Supabase-CLI. Jede Datei läuft ganz oder gar nicht.
await sql("create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);");
const done = new Set((await sql("select version from supabase_migrations.schema_migrations")).map((r) => r.version));
const dir = path.join(root, "supabase/migrations");
let fresh = 0;
for (const file of fs.readdirSync(dir).filter((f) => /^\d+_.*\.sql$/.test(f)).sort()) {
  const [, version, name] = file.match(/^(\d+)_(.*)\.sql$/);
  if (done.has(version)) continue;
  const text = fs.readFileSync(path.join(dir, file), "utf8");
  await sql(`begin;\n${text}\n;insert into supabase_migrations.schema_migrations(version, name, statements) values (${quote(version)}, ${quote(name)}, array[${quote(text)}]);\ncommit;`);
  console.log("angewendet:", file); fresh++;
}
console.log(fresh ? `${fresh} Datenbank-Schritte angewendet.` : "Datenbank ist aktuell.");

await api("PATCH", "/config/auth", { site_url: SITE, uri_allow_list: `${SITE}/**,https://*.lovable.app/**,http://localhost:8080/**`, mailer_autoconfirm: true });
console.log("Login-Einstellungen gesetzt.");

// Geplante Agenten-Aufgaben: alle fünf Minuten, aber nur wenn wirklich eine fällig ist.
await sql(`create extension if not exists pg_cron; create extension if not exists pg_net;
select cron.schedule('mythos-agent-runner', '*/5 * * * *', $job$select net.http_post(url := 'https://${ref}.supabase.co/functions/v1/agent-runner', body := '{}'::jsonb) where exists (select 1 from public.agent_tasks where status = 'pending' and schedule_at <= now())$job$);`);
console.log("Zeitplan für Agenten-Aufgaben gesetzt.");
