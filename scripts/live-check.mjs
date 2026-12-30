// Prüft den ECHTEN Stand auf dem Server (nicht nur, ob ein Workflow grün war): läuft jede Server-Funktion
// und hat sie die Fassung aus dem Repo? Gibt es die nötigen Tabellen? Ende mit Fehler, wenn etwas fehlt.
import fs from "node:fs";
const env = fs.existsSync(".env") ? Object.fromEntries(fs.readFileSync(".env", "utf8").split("\n").map((l) => l.match(/^(\w+)="?([^"]*)"?$/)).filter(Boolean).map((m) => [m[1], m[2]])) : {};
// backend.json (eigener Server) hat Vorrang vor .env, wie auf der Website.
const own = JSON.parse(fs.readFileSync("backend.json", "utf8")), used = own.url && own.anonKey ? own : {};
const URL_ = process.env.VITE_SUPABASE_URL || used.url || env.VITE_SUPABASE_URL, KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || used.anonKey || env.VITE_SUPABASE_PUBLISHABLE_KEY;
const read = (f, re) => fs.readFileSync("supabase/functions/_shared/" + f, "utf8").match(re)[1];
const want = read("version.ts", /"([0-9a-f]+)"/), names = JSON.parse(read("functionList.ts", /= (\[.*\])/));
const state = async (n) => {
  try {
    const r = await fetch(`${URL_}/functions/v1/${n}?version=1`, { headers: { apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: "Bearer " + KEY } : {}) }, signal: AbortSignal.timeout(20000) });
    if (r.status === 404) { await r.body?.cancel(); return "fehlt"; }
    const j = await r.json().catch(() => null);
    return j?.version === want ? "aktuell" : "veraltet";
  } catch { return "nicht erreichbar"; }
};
const res = await Promise.all(names.map(async (n) => [n, await state(n)]));
const tables = await Promise.all(["user_connectors", "conversations", "messages"].map(async (t) => {
  const r = await fetch(`${URL_}/rest/v1/${t}?select=*&limit=1`, { headers: { apikey: KEY } }).catch(() => null);
  return [t, !r ? "nicht erreichbar" : r.status === 404 ? "fehlt" : "da"];
}));
const by = (s) => res.filter((r) => r[1] === s).map((r) => r[0]);
const lines = [`Erwarteter Stand: ${want}`, ...["aktuell", "veraltet", "fehlt", "nicht erreichbar"].map((s) => `${s}: ${by(s).length}${by(s).length && s !== "aktuell" ? " (" + by(s).join(", ") + ")" : ""}`), ...tables.map(([t, s]) => `Tabelle ${t}: ${s}`)];
console.log(lines.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, "## Live-Stand des Servers\n" + lines.map((l) => "- " + l).join("\n") + "\n");
if (by("aktuell").length !== res.length || tables.some((t) => t[1] !== "da")) process.exit(1);
