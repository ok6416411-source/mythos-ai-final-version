// Admin: Fish-Audio-Schlüssel für die Mythos-Stimme prüfen und in app_secrets speichern (nur Service-Rolle liest ihn).
import { versionReply } from "../_shared/versionReply.ts";
import { createClient } from "npm:@supabase/supabase-js@2.103.3";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  const stand = versionReply(req); if (stand) return stand;
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST erforderlich." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !service || !anon) return json({ error: "Konfiguration fehlt." }, 503);
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Bitte anmelden." }, 401);
    const { data, error } = await createClient(url, anon).auth.getClaims(token);
    const userId = data?.claims?.sub;
    if (error || !userId) return json({ error: "Bitte erneut anmelden." }, 401);
    const db = createClient(url, service);
    const { data: allowed, error: roleError } = await db.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (roleError || allowed !== true) return json({ error: "Nur für Admins." }, 403);
    let body;
    try { body = await req.json(); } catch { return json({ error: "Ungültige Anfrage." }, 400); }
    if (body?.action === "status") {
      const { data: row, error: readError } = await db.from("app_secrets").select("name").eq("name", "FISH_AUDIO_KEY").maybeSingle();
      if (readError) return json({ error: "Status konnte nicht geladen werden." }, 500);
      return json({ configured: !!row || !!Deno.env.get("FISH_AUDIO_KEY") });
    }
    if (body?.action === "remove") {
      const { error: deleteError } = await db.from("app_secrets").delete().eq("name", "FISH_AUDIO_KEY");
      return deleteError ? json({ error: "Entfernen fehlgeschlagen." }, 500) : json({ configured: !!Deno.env.get("FISH_AUDIO_KEY") });
    }
    const value = typeof body?.value === "string" ? body.value.trim() : "";
    if (body?.action !== "save" || !/^\S{16,256}$/.test(value)) return json({ error: "Bitte einen gültigen Fish-Audio-Schlüssel eingeben." }, 400);
    // Schlüssel prüfen: eigene Stimmen-Liste abrufen (kostet nichts).
    const check = await fetch("https://api.fish.audio/model?self=true&page_size=1", {
      headers: { Authorization: `Bearer ${value}` }, signal: AbortSignal.timeout(10000),
    });
    await check.body?.cancel();
    if (check.status === 401 || check.status === 403) return json({ error: "Fish Audio lehnt den Schlüssel ab. Bitte unter fish.audio → API Keys prüfen." }, 400);
    if (!check.ok) return json({ error: "Fish Audio ist gerade nicht erreichbar. Bitte erneut versuchen." }, 400);
    const { error: saveError } = await db.from("app_secrets").upsert({ name: "FISH_AUDIO_KEY", value, updated_at: new Date().toISOString() });
    return saveError ? json({ error: "Speichern fehlgeschlagen." }, 500) : json({ configured: true });
  } catch { return json({ error: "Verbindung fehlgeschlagen. Bitte erneut versuchen." }, 503); }
});
