// Konto löschen (DSGVO Art. 17): entfernt alle Inhalte des angemeldeten Nutzers und danach das Login.
// Nur für den Nutzer selbst, nur mit ausdrücklicher Bestätigung, nie während eines bezahlten Abos.
import { versionReply } from "../_shared/versionReply.ts";
import { createClient } from "npm:@supabase/supabase-js@2.103.3";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export const CONFIRM = "KONTO LÖSCHEN";

// Tabellen mit Inhalten des Nutzers und die Spalte, die ihn benennt. Nachrichten hängen per CASCADE an conversations,
// referrals per CASCADE an auth.users. app_settings ist global (kein Nutzerbezug) und bleibt unberührt.
const OWNED: [string, string][] = [
  ["conversations", "user_id"], ["user_memories", "user_id"], ["ai_personas", "user_id"], ["ai_twins", "user_id"],
  ["agent_tasks", "user_id"], ["api_keys", "user_id"], ["api_usage", "user_id"], ["app_cloud_projects", "user_id"],
  ["cli_device_auth", "user_id"], ["group_members", "user_id"], ["friend_groups", "owner_id"], ["invite_codes", "user_id"],
  ["mc_players", "user_id"], ["mc_servers", "user_id"], ["pro_games", "user_id"], ["remote_pairs", "user_id"],
  ["boost_redemptions", "user_id"], ["user_roles", "user_id"], ["subscriptions", "user_id"], ["profiles", "user_id"],
];

Deno.serve(async (req) => {
  const stand = versionReply(req); if (stand) return stand;
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Nur POST" }, 405);

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Nicht angemeldet" }, 401);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  // getUser prüft die Sitzung beim Auth-Server (nicht nur die Signatur) – abgemeldete Tokens zählen nicht.
  const { data: { user }, error: authErr } = await admin.auth.getUser(token);
  if (authErr || !user) return json({ error: "Nicht angemeldet" }, 401);

  const body = await req.json().catch(() => ({})) as { confirm?: string };
  if (body.confirm !== CONFIRM) return json({ error: `Bitte zur Bestätigung „${CONFIRM}“ eingeben.` }, 400);

  const { data: sub } = await admin.from("subscriptions").select("source, expires_at").eq("user_id", user.id).maybeSingle();
  if (sub?.source === "paid" && (!sub.expires_at || new Date(sub.expires_at) > new Date())) {
    return json({ error: "Du hast ein laufendes Abo. Bitte kündige es zuerst bei PayPal; danach kannst du dein Konto löschen." }, 409);
  }

  const failed: string[] = [];
  for (const [table, col] of OWNED) {
    const { error } = await admin.from(table).delete().eq(col, user.id);
    // Tabelle oder Spalte gibt es in dieser Instanz nicht: dort liegt nichts vom Nutzer.
    if (error && ["42P01", "42703", "PGRST204", "PGRST205"].includes(error.code)) { console.warn("delete-account: übersprungen", table, error.code); continue; }
    if (error) failed.push(table);
  }
  if (failed.length) {
    console.error("delete-account: Tabellen nicht geleert", user.id, failed);
    return json({ error: "Nicht alle Daten konnten gelöscht werden. Bitte versuch es noch einmal oder schreib uns." }, 500);
  }

  const { error: delErr } = await admin.auth.admin.deleteUser(user.id);
  if (delErr) {
    console.error("delete-account: Login nicht gelöscht", user.id, delErr.message);
    return json({ error: "Deine Inhalte sind gelöscht, das Login aber noch nicht. Bitte versuch es noch einmal." }, 500);
  }
  return json({ ok: true });
});
