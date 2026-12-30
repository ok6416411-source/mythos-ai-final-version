// Anmeldung über Firebase (Google oder E-Mail). GET: öffentliche Firebase-Einstellungen für Website und App.
// POST { idToken }: Nachweis prüfen, Mythos-Konto finden oder anlegen, Einmal-Schlüssel für die Sitzung zurückgeben.
import { versionReply } from "../_shared/versionReply.ts";
import { createClient } from "npm:@supabase/supabase-js@2.103.3";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
import { accountStep, type FirebaseConfig, personOf, readConfig } from "../_shared/firebaseToken.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const admin = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
type Db = ReturnType<typeof admin>;

let cached: { at: number; cfg: FirebaseConfig | null } | null = null;
async function config(db: Db): Promise<FirebaseConfig | null> {
  if (cached && Date.now() - cached.at < (cached.cfg ? 300_000 : 10_000)) return cached.cfg;
  const { data, error } = await db.from("app_secrets").select("value").eq("name", "FIREBASE_WEB_CONFIG").maybeSingle();
  if (error) throw error;
  cached = { at: Date.now(), cfg: readConfig(data?.value) };
  return cached.cfg;
}

/** Mythos-Konto zu dieser Person: über die Firebase-Kennung, sonst über die bestätigte E-Mail, sonst neu. */
async function accountFor(db: Db, p: { uid: string; email: string; name: string }): Promise<string> {
  const { data: known, error } = await db.from("firebase_accounts").select("user_id").eq("uid", p.uid).maybeSingle();
  if (error) throw error;
  if (known) return known.user_id;
  const { data: rows, error: findError } = await db.rpc("account_by_email", { _email: p.email });
  if (findError) throw findError;
  const found = (rows as { id: string; confirmed: boolean }[] | null)?.[0] ?? null, step = accountStep(found);
  let id = found?.id ?? "";
  if (step === "replace") { const { error: e } = await db.auth.admin.deleteUser(id); if (e) throw e; }
  if (step !== "link") {
    const { data, error: e } = await db.auth.admin.createUser({ email: p.email, email_confirm: true, user_metadata: { display_name: p.name } });
    if (e || !data.user) throw e ?? new Error("Konto konnte nicht angelegt werden.");
    id = data.user.id;
  }
  const { error: linkError } = await db.from("firebase_accounts").upsert({ uid: p.uid, user_id: id });
  if (linkError) throw linkError;
  return id;
}

Deno.serve(async (req) => {
  const stand = versionReply(req); if (stand) return stand;
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const db = admin(), cfg = await config(db);
    if (req.method === "GET") return json({ firebase: cfg });
    if (req.method !== "POST") return json({ error: "POST erforderlich." }, 405);
    if (!cfg) return json({ error: "Die Anmeldung über Firebase ist noch nicht eingerichtet.", code: "not_configured" }, 503);
    const body = await req.json().catch(() => null), idToken = typeof body?.idToken === "string" ? body.idToken : "";
    if (!idToken || idToken.length > 8000) return json({ error: "Anmeldung fehlt." }, 400);
    let claims: Record<string, unknown>;
    try {
      claims = (await jwtVerify(idToken, keys, { algorithms: ["RS256"], audience: cfg.projectId, issuer: `https://securetoken.google.com/${cfg.projectId}` })).payload;
    } catch { return json({ error: "Diese Anmeldung ist ungültig oder abgelaufen. Bitte melde dich neu an.", code: "invalid_token" }, 401); }
    const person = personOf(claims);
    if (person === "unverified") return json({ error: "Bitte bestätige zuerst deine E-Mail-Adresse über den Link in deinem Postfach.", code: "email_unverified" }, 403);
    if (!person) return json({ error: "Für Mythos brauchst du ein Konto mit E-Mail-Adresse.", code: "no_email" }, 400);
    const id = await accountFor(db, person);
    const { data: u, error: userError } = await db.auth.admin.getUserById(id);
    if (userError || !u.user?.email) throw userError ?? new Error("Konto ohne E-Mail");
    // Kein Versand: der Einmal-Schlüssel geht nur an den gerade geprüften Browser oder die App.
    const { data: link, error: linkError } = await db.auth.admin.generateLink({ type: "magiclink", email: u.user.email });
    if (linkError || !link.properties?.hashed_token) throw linkError ?? new Error("Sitzung konnte nicht erstellt werden.");
    return json({ token_hash: link.properties.hashed_token });
  } catch (e) {
    console.error("[firebase-login]", e instanceof Error ? e.message : String(e));
    return json({ error: "Die Anmeldung klappt gerade nicht. Bitte versuch es gleich noch einmal." }, 503);
  }
});
