// Geräte-Anmeldung für die Mythos Code Desktop-App + Usage-Abfrage.
// actions: start (App) -> approve (Website, eingeloggt) -> poll (App) ; usage (App, mit API-Key)
import { versionReply } from "../_shared/versionReply.ts";
import { createClient } from "npm:@supabase/supabase-js@2.103.3";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { usageSummary, tierOf } from "../_shared/tokens.ts";
import { SITE_URL } from "../_shared/site.ts";
import { publishApp } from "../_shared/apps.ts";

// Mythos Code (App) und die CLI gibt es nur mit Pro – genau wie der Download auf der Website.
const CODE_TIERS = new Set(["pro", "admin"]);
const CODE_LOCKED = "Mythos Code und die CLI gibt es mit Mythos Pro. Mit deinem Konto kannst du sie leider nicht nutzen – hol dir Pro unter " + SITE_URL + "/dashboard.";
import { watchVideoBytes } from "../_shared/video.ts";

const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const rnd = (len: number, chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789") => {
  const a = new Uint8Array(len); crypto.getRandomValues(a);
  return Array.from(a, (b) => chars[b % chars.length]).join("");
};
async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const stand = versionReply(req); if (stand) return stand;
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const action = String(body.action || "");

  try {
    if (action === "start") {
      const code = rnd(8);
      const poll_secret = rnd(40, "abcdefghijklmnopqrstuvwxyz0123456789");
      await db.from("cli_device_auth").delete().lt("created_at", new Date(Date.now() - 15 * 60e3).toISOString());
      const { error } = await db.from("cli_device_auth").insert({ code, poll_secret });
      if (error) throw error;
      // Adresse zum Bestätigen kommt vom Server – installierte Versionen haben so nie eine veraltete Domain.
      return json({ code, poll_secret, site: SITE_URL, url: SITE_URL + "/cli-auth?code=" + code });
    }

    if (action === "approve") {
      const auth = req.headers.get("Authorization") || "";
      const token = auth.replace(/^Bearer\s+/i, "");
      const authClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
      const { data: c } = await authClient.auth.getClaims(token);
      const userId = c?.claims?.sub;
      if (!userId) return json({ error: "Bitte zuerst anmelden." }, 401);
      if (!CODE_TIERS.has(await tierOf(db, userId))) return json({ error: CODE_LOCKED, code: "pro_required" }, 403);
      const code = String(body.code || "").toUpperCase().slice(0, 16);
      const { data: row } = await db.from("cli_device_auth").select("*").eq("code", code).maybeSingle();
      if (!row) return json({ error: "Code ungültig oder abgelaufen." }, 404);
      if (Date.now() - new Date(row.created_at).getTime() > 15 * 60e3) return json({ error: "Code abgelaufen." }, 410);
      if (row.user_id) return json({ error: "Bereits bestätigt." }, 409);
      const key = `sk-ant-mythos-${rnd(48, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789")}`;
      const { error: e1 } = await db.from("api_keys").insert({
        user_id: userId, name: "Mythos Code", key_prefix: key.slice(0, 22), key_hash: await sha256(key),
      });
      if (e1) throw e1;
      await db.from("cli_device_auth").update({ user_id: userId, api_key: key }).eq("code", code);
      return json({ ok: true });
    }

    if (action === "poll") {
      const { data: row } = await db.from("cli_device_auth").select("*")
        .eq("code", String(body.code || "")).eq("poll_secret", String(body.poll_secret || "")).maybeSingle();
      if (!row) return json({ status: "expired" });
      if (!row.api_key) return json({ status: "pending", url: SITE_URL + "/cli-auth?code=" + row.code });
      await db.from("cli_device_auth").delete().eq("code", row.code);
      const { data: prof } = await db.from("profiles").select("display_name,email").eq("user_id", row.user_id).maybeSingle();
      return json({ status: "ok", api_key: row.api_key, name: prof?.display_name || prof?.email || "Mythos-Nutzer" });
    }

    // Website: eigener Verbrauch (angemeldet per Login, nicht per API-Key) – für „Nutzung“ im Profil-Menü.
    if (action === "usage_me") {
      const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u } = await db.auth.getUser(jwt);
      if (!u?.user) return json({ error: "Nicht angemeldet" }, 401);
      return json({ tokens: await usageSummary(db, u.user.id) });
    }

    // Code-App: Video ansehen lassen (Bytes als Base64, max. ~40 MB). Antwort = Analyse-Text.
    if (action === "watch_video") {
      const key = String(body.api_key || "");
      const { data: k } = await db.from("api_keys").select("id,revoked").eq("key_hash", await sha256(key)).maybeSingle();
      if (!k || k.revoked) return json({ error: "Ungültiger Schlüssel – bitte neu anmelden" }, 401);
      { const { data: kr } = await db.from("api_keys").select("user_id").eq("id", k.id).maybeSingle(); if (!kr || !CODE_TIERS.has(await tierOf(db, kr.user_id))) return json({ error: CODE_LOCKED }, 403); }
      const b64 = String(body.data || "");
      if (!b64 || b64.length > 56_000_000) return json({ error: "Video fehlt oder ist zu groß (max. 40 MB)" }, 400);
      const bin = atob(b64); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      try {
        const text = await watchVideoBytes(bytes, String(body.mime || "video/mp4"), String(body.name || "video.mp4").slice(0, 120), Deno.env.get("LOVABLE_API_KEY"));
        return json({ analysis: text });
      } catch (e) { return json({ error: e instanceof Error ? e.message : String(e) }, 502); }
    }

    // Feedback zu einer Antwort (Website). Bei „schlecht“ schlägt die KI direkt eine Regel vor;
    // gespeichert als unveröffentlichter Knowledge-Artikel (Kategorie „feedback“) → Admin übernimmt per Klick.
    if (action === "feedback") {
      // Website: angemeldet per Login · Code-App: per API-Key
      let ok = false;
      if (body.api_key) {
        const { data: k } = await db.from("api_keys").select("id,revoked").eq("key_hash", await sha256(String(body.api_key))).maybeSingle();
        ok = !!k && !k.revoked;
      } else {
        const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
        const { data: u } = await db.auth.getUser(jwt);
        ok = !!u?.user;
      }
      if (!ok) return json({ error: "Nicht angemeldet" }, 401);
      const vote = body.vote === "up" ? "up" : "down";
      if (vote === "up") return json({ ok: true });
      const q = String(body.question || "").slice(0, 2000), a = String(body.answer || "").slice(0, 6000), c = String(body.comment || "").slice(0, 400);
      let rule = "";
      try {
        const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${Deno.env.get("LOVABLE_API_KEY")}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "google/gemini-3.6-flash",
            messages: [{ role: "user", content: "Ein Nutzer fand diese KI-Antwort schlecht. Formuliere EINE kurze, allgemeine Verhaltensregel (1–2 Sätze, Deutsch, Imperativ, ohne Bezug auf diesen Einzelfall), die die KI künftig besser macht. Nur die Regel ausgeben.\n\nFrage: " + q + "\n\nAntwort: " + a.slice(0, 3000) + "\n\nKritik des Nutzers: " + (c || "(keine)") }],
          }),
        });
        if (r.ok) rule = String((await r.json()).choices?.[0]?.message?.content || "").trim().slice(0, 400);
      } catch { /* Regel ist optional */ }
      await db.from("knowledge_articles").insert({
        title: (c || "Schlechte Antwort").slice(0, 80), category: "feedback", is_published: false,
        body: `**Regel-Vorschlag:** ${rule || "(keiner)"}\n\n**Kritik:** ${c || "(keine)"}\n\n**Frage:** ${q.slice(0, 600)}\n\n**Antwort (Auszug):** ${a.slice(0, 1200)}`,
      });
      return json({ ok: true });
    }

    // Code-App/CLI: Projekt wirklich veröffentlichen – unter <Website>/build/<name>, wie im App-Builder.
    if (action === "publish_app") {
      const key = String(body.api_key || "");
      const { data: k } = await db.from("api_keys").select("id,user_id,revoked").eq("key_hash", await sha256(key)).maybeSingle();
      if (!k || k.revoked) return json({ error: "Ungültiger Schlüssel – bitte neu anmelden" }, 401);
      if (!CODE_TIERS.has(await tierOf(db, k.user_id))) return json({ error: CODE_LOCKED }, 403);
      const { data: prof } = await db.from("profiles").select("display_name,email").eq("user_id", k.user_id).maybeSingle();
      const r = await publishApp(db, { id: k.user_id, email: prof?.email }, { slug: body.slug, title: body.title, html: body.html, author: prof?.display_name || undefined });
      if ("error" in r) return json({ error: r.error }, r.status);
      return json({ ok: true, slug: r.slug, url: SITE_URL + "/build/" + r.slug, updated: r.existed });
    }

    if (action === "usage") {
      const key = String(body.api_key || "");
      const { data: k } = await db.from("api_keys").select("id,user_id,daily_limit,revoked").eq("key_hash", await sha256(key)).maybeSingle();
      if (!k || k.revoked) return json({ error: "Key ungültig" }, 401);
      const [{ data: sub }, { data: roles }, { count }] = await Promise.all([
        db.from("subscriptions").select("tier,expires_at").eq("user_id", k.user_id).maybeSingle(),
        db.from("user_roles").select("role").eq("user_id", k.user_id),
        db.from("api_usage").select("*", { count: "exact", head: true }).eq("api_key_id", k.id)
          .gte("created_at", new Date(Date.now() - 864e5).toISOString()),
      ]);
      const admin = !!roles?.some((r: any) => r.role === "admin");
      const pro = admin ||
        (sub?.tier === "pro" && (!sub.expires_at || new Date(sub.expires_at) > new Date()));
      const tokens = await usageSummary(db, k.user_id);
      return json({ used: count || 0, limit: pro ? null : k.daily_limit, tier: pro ? "pro" : (sub?.tier || "free"), admin, tokens });
    }

    // Konto-weite Design-Einstellung „Modell-Animationseffekte“ (Website, App und CLI teilen sie).
    // Gespeichert in den Nutzer-Metadaten: { on, model, at }.
    if (action === "prefs") {
      const key = String(body.api_key || "");
      const { data: k } = await db.from("api_keys").select("user_id,revoked").eq("key_hash", await sha256(key)).maybeSingle();
      if (!k || k.revoked) return json({ error: "Key ungültig" }, 401);
      const { data: u } = await db.auth.admin.getUserById(k.user_id);
      const meta = (u?.user?.user_metadata || {}) as Record<string, unknown>;
      let fx = (meta.mythos_fx || { on: false, model: "", at: 0 }) as { on: boolean; model: string; at: number };
      if (body.set && typeof body.set === "object") {
        const n = body.set as Record<string, unknown>;
        fx = {
          on: typeof n.on === "boolean" ? n.on : !!fx.on,
          model: typeof n.model === "string" ? n.model.slice(0, 40) : fx.model,
          at: Date.now(),
        };
        await db.auth.admin.updateUserById(k.user_id, { user_metadata: { ...meta, mythos_fx: fx } });
      }
      return json({ fx });
    }

    // Connectoren am Konto (dieselbe Tabelle wie die Website): Mythos Code gleicht hierüber ab.
    if (action === "connectors") {
      const key = String(body.api_key || "");
      const { data: k } = await db.from("api_keys").select("user_id,revoked").eq("key_hash", await sha256(key)).maybeSingle();
      if (!k || k.revoked) return json({ error: "Key ungültig" }, 401);
      const op = String(body.op || "list");
      if (op === "list") {
        const { data, error } = await db.from("user_connectors").select("url,name,enabled,config,oauth").eq("user_id", k.user_id);
        if (error) return json({ error: error.message }, 500);
        return json({ connectors: data || [] });
      }
      const url = String(body.url || "").trim();
      if (!/^https:\/\//i.test(url) || url.length > 500) return json({ error: "Ungültige Adresse" }, 400);
      if (op === "delete") {
        const { error } = await db.from("user_connectors").delete().eq("user_id", k.user_id).eq("url", url);
        return error ? json({ error: error.message }, 500) : json({ ok: true });
      }
      if (op === "put") {
        const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
        const config = obj(body.config) || {}, oauth = obj(body.oauth);
        if (JSON.stringify(config).length > 16000 || JSON.stringify(oauth || {}).length > 16000) return json({ error: "Zu groß" }, 400);
        const name = String(body.name || "").trim().slice(0, 80) || new URL(url).hostname;
        const { error } = await db.from("user_connectors").upsert(
          { user_id: k.user_id, url, name, enabled: body.enabled !== false, config, oauth },
          { onConflict: "user_id,url" },
        );
        return error ? json({ error: error.message }, 500) : json({ ok: true });
      }
      return json({ error: "Unbekannte Connector-Aktion" }, 400);
    }

    return json({ error: "Unbekannte Aktion" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : "Fehler" }, 500);
  }
});
