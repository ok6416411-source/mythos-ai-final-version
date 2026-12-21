// GET …/functions/v1/<name>?version → welcher Stand läuft wirklich? Damit sieht der Admin-Bereich
// („Systemstatus“) und der GitHub-Check, ob eine Server-Funktion fehlt oder veraltet ist.
import { BACKEND_VERSION } from "./version.ts";

export function versionReply(req: Request): Response | null {
  if (req.method !== "GET") return null;
  if (!new URL(req.url).searchParams.has("version")) return null;
  return new Response(JSON.stringify({ version: BACKEND_VERSION }), {
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" },
  });
}
