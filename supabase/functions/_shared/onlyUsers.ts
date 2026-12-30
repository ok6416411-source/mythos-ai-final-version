// Türsteher für Funktionen, die KI-Guthaben kosten: nur angemeldete Nutzer, sonst 401.
// Auf dem eigenen Server prüft Supabase die Anmeldung nicht vorab (neue Schlüssel sind keine JWTs), deshalb hier im Code.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const HEADERS = {
  "Content-Type": "application/json", "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const say = (error: string, status: number) => new Response(JSON.stringify({ error }), { status, headers: HEADERS });

/** Kennung des angemeldeten Nutzers oder null. */
export async function userOf(req: Request): Promise<string | null> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (token.split(".").length !== 3) return null;
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data } = await db.auth.getUser(token);
  return data.user?.id ?? null;
}

/** null = darf weiter, sonst die fertige Absage. */
export async function onlyUsers(req: Request): Promise<Response | null> {
  return (await userOf(req)) ? null : say("Bitte melde dich an.", 401);
}

/** Admin oder ein fremder Dienst mit dem hinterlegten Geheimnis (Kopfzeile x-webhook-secret). */
export async function onlyAdminOrSecret(req: Request, secretName: string): Promise<Response | null> {
  const secret = Deno.env.get(secretName);
  if (secret && req.headers.get("x-webhook-secret") === secret) return null;
  const id = await userOf(req);
  if (!id) return say("Bitte melde dich an.", 401);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data } = await db.from("user_roles").select("role").eq("user_id", id).eq("role", "admin").maybeSingle();
  return data ? null : say("Nur für Admins.", 403);
}

const hits = new Map<string, { day: string; count: number }>();
/** Weiches Tageslimit je Anschluss für Funktionen ohne Anmeldung (z. B. Browser-Erweiterung). */
export function dailyLimit(req: Request, max: number): Response | null {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown", day = new Date().toISOString().slice(0, 10);
  const cur = hits.get(ip), count = cur?.day === day ? cur.count : 0;
  if (count >= max) return say("Tageslimit erreicht. Morgen geht es weiter.", 429);
  if (hits.size > 5000) hits.clear();
  hits.set(ip, { day, count: count + 1 });
  return null;
}
