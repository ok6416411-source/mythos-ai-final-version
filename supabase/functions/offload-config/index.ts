import { versionReply } from "../_shared/versionReply.ts";
import { createClient } from "npm:@supabase/supabase-js@2.103.3";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { OFFLOAD_BASE } from "../_shared/offload.ts";
import { KEY_SLOTS } from "../_shared/providerList.ts";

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
    const auth = createClient(url, anon);
    const { data, error } = await auth.auth.getClaims(token);
    const userId = data?.claims?.sub;
    if (error || !userId) return json({ error: "Bitte erneut anmelden." }, 401);
    const db = createClient(url, service);
    const { data: allowed, error: roleError } = await db.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (roleError || allowed !== true) return json({ error: "Nur für Admins." }, 403);
    let body;
    try { body = await req.json(); } catch { return json({ error: "Ungültige Anfrage." }, 400); }
    // Weitere Anbieter (OpenRouter, Z.ai, Gemini …): gespeichert wird nur in app_secrets, zurück kommt nie ein Schlüssel.
    if (body?.action === "providers") {
      const { data: rows, error: readError } = await db.from("app_secrets").select("name").in("name", KEY_SLOTS.map((k) => k.secret));
      if (readError) return json({ error: "Status konnte nicht geladen werden." }, 500);
      const have = new Set((rows ?? []).map((r) => r.name));
      return json({ providers: KEY_SLOTS.map((k) => ({ id: k.id, name: k.name, configured: have.has(k.secret) || (Deno.env.get(k.secret) ?? "").length > 10 })) });
    }
    if (body?.action === "provider-save" || body?.action === "provider-remove") {
      const slot = KEY_SLOTS.find((k) => k.id === body.id);
      if (!slot) return json({ error: "Unbekannter Anbieter." }, 400);
      if (body.action === "provider-remove") {
        const { error: deleteError } = await db.from("app_secrets").delete().eq("name", slot.secret);
        return deleteError ? json({ error: "Entfernen fehlgeschlagen." }, 500) : json({ ok: true });
      }
      const value = typeof body.value === "string" ? body.value.trim() : "";
      if (!/^[\w.\-]{16,300}$/.test(value)) return json({ error: "Das sieht nicht nach einem gültigen Schlüssel aus." }, 400);
      if (slot.check) {
        const probe = await fetch(slot.check, { headers: slot.google ? { "x-goog-api-key": value } : { Authorization: `Bearer ${value}` }, signal: AbortSignal.timeout(10000) });
        await probe.body?.cancel();
        if (probe.status === 400 || probe.status === 401 || probe.status === 403) return json({ error: `${slot.name} lehnt den Schlüssel ab.` }, 400);
      }
      const { error: saveError } = await db.from("app_secrets").upsert({ name: slot.secret, value, updated_at: new Date().toISOString() });
      return saveError ? json({ error: "Speichern fehlgeschlagen." }, 500) : json({ ok: true });
    }
    if (body?.action === "status") {
      const { data: row, error: readError } = await db.from("app_secrets").select("name").eq("name", "OFFLOAD_CLOUD_KEY").maybeSingle();
      if (readError) return json({ error: "Status konnte nicht geladen werden." }, 500);
      return json({ configured: !!row });
    }
    if (body?.action === "remove") {
      const { error: deleteError } = await db.from("app_secrets").delete().eq("name", "OFFLOAD_CLOUD_KEY");
      return deleteError ? json({ error: "Entfernen fehlgeschlagen." }, 500) : json({ configured: false });
    }
    if (body?.action !== "save" || typeof body.value !== "string" || !/^ofk_\S{8,1024}$/.test(body.value.trim())) {
      return json({ error: "Bitte einen gültigen Offload-Cloud-Schlüssel eingeben." }, 400);
    }
    const value = body.value.trim();
    const check = await fetch(`${OFFLOAD_BASE}/key-info`, {
      headers: { Authorization: `Bearer ${value}` }, signal: AbortSignal.timeout(10000),
    });
    await check.body?.cancel();
    if (!check.ok) return json({ error: check.status === 401 || check.status === 403 ? "Offload lehnt den Schlüssel ab. Bitte im Offload-Dashboard prüfen." : "Offload ist gerade nicht erreichbar. Bitte erneut versuchen." }, 400);
    const { error: saveError } = await db.from("app_secrets").upsert({ name: "OFFLOAD_CLOUD_KEY", value, updated_at: new Date().toISOString() });
    return saveError ? json({ error: "Speichern fehlgeschlagen." }, 500) : json({ configured: true });
  } catch { return json({ error: "Verbindung fehlgeschlagen. Bitte erneut versuchen." }, 503); }
});