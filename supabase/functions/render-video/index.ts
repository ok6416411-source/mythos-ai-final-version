// Video-Export: HTML-Animation von Mythos → MP4 (1080p, mit Mythos-Stimme).
// Gerendert wird auf GitHub Actions (Workflow render-video.yml): Chrome nimmt die Animation Bild für Bild auf, ffmpeg schneidet.
//
// Nutzer (Supabase-Login oder Mythos-API-Schlüssel):
//   POST { action: "start", html, title?, format?, voice? } -> { id }
//   POST { action: "status", id }                           -> { status, progress, url?, error?, seconds? }
// Admin:  POST { action: "config-status" | "config-save" (token, repo?) | "config-remove" }
// Renderer (Geheimnis des Auftrags, kein Login):  ?op=job|tts|progress|done&id=…&secret=…
import { versionReply } from "../_shared/versionReply.ts";
import { createClient } from "npm:@supabase/supabase-js@2.103.3";
import { DEFAULT_VOICE, ENGLISH_VOICE, FISH_MODELS, FISH_TTS_URL, VOICES, fishKey, guessLanguage } from "../_shared/voices.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-api-key, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const URL_ = Deno.env.get("SUPABASE_URL")!;
const db = () => createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const DEFAULT_REPO = "ok6416411-source/mythos-ai-final-version";
const MAX_HTML = 2_000_000;

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Angemeldeter Nutzer (Login oder Mythos-API-Schlüssel) → user_id. */
async function userId(req: Request): Promise<string | null> {
  const apiKey = req.headers.get("x-api-key") || "";
  if (apiKey.startsWith("sk-ant-mythos-")) {
    const { data } = await db().from("api_keys").select("user_id, revoked").eq("key_hash", await sha256(apiKey)).maybeSingle();
    return data && !data.revoked ? String(data.user_id) : null;
  }
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!token) return null;
  const { data, error } = await createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!).auth.getClaims(token);
  return !error && data?.claims?.sub ? String(data.claims.sub) : null;
}

async function secret(name: string): Promise<string | null> {
  const env = Deno.env.get(name);
  if (env) return env;
  const { data } = await db().from("app_secrets").select("value").eq("name", name).maybeSingle();
  return (data?.value as string | undefined) || null;
}

const gh = (token: string, path: string, init: RequestInit = {}) => fetch("https://api.github.com" + path, {
  ...init,
  headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "mythos-video-renderer", ...(init.headers || {}) },
  signal: AbortSignal.timeout(15_000),
});

async function dispatch(job: { id: string; secret: string }): Promise<string | null> {
  const token = await secret("GITHUB_RENDER_TOKEN");
  if (!token) return "Video-Export ist noch nicht eingerichtet (Admin → Video-Export: GitHub-Token fehlt).";
  const repo = (await secret("GITHUB_RENDER_REPO")) || DEFAULT_REPO;
  const info = await gh(token, `/repos/${repo}`);
  if (!info.ok) { await info.body?.cancel(); return `GitHub-Repo ${repo} nicht erreichbar (HTTP ${info.status}).`; }
  const ref = (await info.json()).default_branch || "main";
  const r = await gh(token, `/repos/${repo}/actions/workflows/render-video.yml/dispatches`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ref, inputs: { job: job.id, secret: job.secret, api: `${URL_}/functions/v1/render-video` } }),
  });
  if (r.status === 204) return null;
  const detail = await r.text().catch(() => "");
  return `GitHub hat den Auftrag abgelehnt (HTTP ${r.status}): ${detail.slice(0, 160)}`;
}

async function fish(text: string, voice: string): Promise<Response | null> {
  const key = await fishKey(db());
  if (!key) return null;
  const language = guessLanguage(text);
  const reference = language === "en" ? ENGLISH_VOICE[voice]?.id ?? voice : voice;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(FISH_TTS_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", model: FISH_MODELS[0] },
        body: JSON.stringify({ text, reference_id: reference, format: "mp3", mp3_bitrate: 192, latency: "normal", ...(language ? { language } : {}), normalize: true, prosody: { speed: 1, volume: 0, normalize_loudness: true } }),
        signal: AbortSignal.timeout(45_000),
      });
      if (r.ok && r.body) return r;
      await r.body?.cancel();
      if (r.status !== 429 && r.status < 500) return null;
    } catch { /* nochmal */ }
    await new Promise((res) => setTimeout(res, 800 * (attempt + 1)));
  }
  return null;
}

async function worker(req: Request, url: URL): Promise<Response> {
  const op = url.searchParams.get("op") || "";
  const id = url.searchParams.get("id") || "";
  const given = url.searchParams.get("secret") || "";
  if (!/^[0-9a-f-]{36}$/.test(id) || given.length < 32) return json({ error: "Ungültig" }, 400);
  const client = db();
  const { data: job } = await client.from("video_jobs").select("*").eq("id", id).maybeSingle();
  if (!job || job.secret !== given) return json({ error: "Nicht gefunden" }, 404);
  if (job.status === "done" || job.status === "error") return json({ error: "Auftrag ist schon abgeschlossen" }, 409);
  const update = (patch: Record<string, unknown>) => client.from("video_jobs").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);

  if (op === "job") {
    const { data: file, error } = await client.storage.from("videos").download(`${job.user_id}/${id}.html`);
    if (error || !file) return json({ error: "HTML fehlt" }, 404);
    const { data: up, error: upErr } = await client.storage.from("videos").createSignedUploadUrl(`${job.user_id}/${id}.mp4`, { upsert: true });
    if (upErr || !up) return json({ error: "Upload-Adresse fehlt" }, 500);
    await update({ status: "rendering", progress: 0.02 });
    return json({ html: await file.text(), format: job.format, title: job.title, upload_url: up.signedUrl, apikey: Deno.env.get("SUPABASE_ANON_KEY") || "" });
  }
  if (op === "tts") {
    const body = await req.json().catch(() => ({}));
    const text = typeof body?.text === "string" ? body.text.trim().slice(0, 1500) : "";
    if (!text) return json({ error: "text fehlt" }, 400);
    const r = await fish(text, VOICES[job.voice] ? job.voice : DEFAULT_VOICE);
    return r ? new Response(r.body, { headers: { ...cors, "Content-Type": "audio/mpeg" } }) : json({ error: "Stimme nicht erreichbar" }, 502);
  }
  if (op === "progress") {
    const body = await req.json().catch(() => ({}));
    await update({ status: "rendering", progress: Math.max(0, Math.min(0.99, Number(body?.progress) || 0)) });
    return json({ ok: true });
  }
  if (op === "done") {
    const body = await req.json().catch(() => ({}));
    if (body?.ok) await update({ status: "done", progress: 1, video_path: `${job.user_id}/${id}.mp4`, seconds: Number(body.seconds) || null, error: null });
    else await update({ status: "error", error: String(body?.error || "Rendern fehlgeschlagen").slice(0, 400) });
    await client.storage.from("videos").remove([`${job.user_id}/${id}.html`]).catch(() => {});
    return json({ ok: true });
  }
  return json({ error: "Unbekannt" }, 400);
}

async function isAdmin(uid: string): Promise<boolean> {
  const { data } = await db().rpc("has_role", { _user_id: uid, _role: "admin" });
  return data === true;
}

Deno.serve(async (req) => {
  const stand = versionReply(req); if (stand) return stand;
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  try {
    if (url.searchParams.get("op")) return await worker(req, url);
    if (req.method !== "POST") return json({ error: "POST erforderlich" }, 405);
    const uid = await userId(req);
    if (!uid) return json({ error: "Bitte anmelden." }, 401);
    const body = await req.json().catch(() => ({}));
    const client = db();

    if (String(body?.action || "").startsWith("config")) {
      if (!(await isAdmin(uid))) return json({ error: "Nur für Admins." }, 403);
      if (body.action === "config-remove") {
        await client.from("app_secrets").delete().in("name", ["GITHUB_RENDER_TOKEN", "GITHUB_RENDER_REPO"]);
      } else if (body.action === "config-save") {
        const token = typeof body.token === "string" ? body.token.trim() : "";
        const repo = typeof body.repo === "string" && /^[\w.-]+\/[\w.-]+$/.test(body.repo.trim()) ? body.repo.trim() : DEFAULT_REPO;
        if (!/^\S{20,255}$/.test(token)) return json({ error: "Bitte einen gültigen GitHub-Token eingeben." }, 400);
        const check = await gh(token, `/repos/${repo}`);
        await check.body?.cancel();
        if (!check.ok) return json({ error: `GitHub lehnt den Token für ${repo} ab (HTTP ${check.status}). Er braucht Zugriff auf das Repo mit dem Recht „Actions: Read and write“.` }, 400);
        const now = new Date().toISOString();
        const { error } = await client.from("app_secrets").upsert([{ name: "GITHUB_RENDER_TOKEN", value: token, updated_at: now }, { name: "GITHUB_RENDER_REPO", value: repo, updated_at: now }]);
        if (error) return json({ error: "Speichern fehlgeschlagen." }, 500);
      }
      return json({ configured: !!(await secret("GITHUB_RENDER_TOKEN")), repo: (await secret("GITHUB_RENDER_REPO")) || DEFAULT_REPO });
    }

    if (body?.action === "status") {
      const id = String(body.id || "");
      const { data: job } = await client.from("video_jobs").select("id,user_id,status,progress,error,video_path,seconds,title,created_at,updated_at").eq("id", id).maybeSingle();
      if (!job || job.user_id !== uid) return json({ error: "Nicht gefunden" }, 404);
      // Hängt der Auftrag (GitHub hat nicht gestartet oder ist abgebrochen)? Dann ehrlich als Fehler melden.
      const idle = Date.now() - new Date(job.updated_at).getTime();
      if ((job.status === "queued" && idle > 15 * 60_000) || (job.status === "rendering" && idle > 10 * 60_000)) {
        const error = job.status === "queued" ? "Der Renderer auf GitHub ist nicht gestartet. Bitte später noch einmal versuchen." : "Das Rendern ist abgebrochen. Bitte noch einmal versuchen.";
        await client.from("video_jobs").update({ status: "error", error, updated_at: new Date().toISOString() }).eq("id", id);
        return json({ status: "error", progress: job.progress, error });
      }
      let link: string | undefined;
      if (job.status === "done" && job.video_path) {
        const name = (String(job.title || "mythos-video").replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "mythos-video").slice(0, 60) + ".mp4";
        const { data } = await client.storage.from("videos").createSignedUrl(job.video_path, 7 * 24 * 3600, { download: name });
        link = data?.signedUrl;
      }
      return json({ status: job.status, progress: job.progress, error: job.error, seconds: job.seconds, url: link });
    }

    if (body?.action === "start") {
      const html = typeof body.html === "string" ? body.html : "";
      if (html.length < 40 || html.length > MAX_HTML || !/<(html|body|div|canvas|svg|script)\b/i.test(html)) return json({ error: "Keine gültige HTML-Animation." }, 400);
      const since = new Date(Date.now() - 24 * 3600_000).toISOString();
      const { data: recent } = await client.from("video_jobs").select("status").eq("user_id", uid).gte("created_at", since);
      if ((recent || []).filter((j) => j.status === "queued" || j.status === "rendering").length >= 3) return json({ error: "Es laufen schon 3 Videos. Bitte warte, bis eins fertig ist." }, 429);
      if ((recent || []).length >= 30) return json({ error: "Tageslimit erreicht (30 Videos in 24 Stunden)." }, 429);
      const jobSecret = Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, "0")).join("");
      const format = ["9:16", "16:9", "1:1"].includes(body.format) ? body.format : null;
      const voice = typeof body.voice === "string" ? body.voice.replace(/^(cloud:|fish:)/, "") : "";
      const { data: job, error } = await client.from("video_jobs").insert({
        user_id: uid, secret: jobSecret, format, voice: VOICES[voice] ? voice : DEFAULT_VOICE,
        title: typeof body.title === "string" ? body.title.slice(0, 120) : null,
      }).select("id").single();
      if (error || !job) return json({ error: "Auftrag konnte nicht angelegt werden." }, 500);
      const { error: upErr } = await client.storage.from("videos").upload(`${uid}/${job.id}.html`, new Blob([html], { type: "text/html" }), { upsert: true, contentType: "text/html" });
      if (upErr) { await client.from("video_jobs").delete().eq("id", job.id); return json({ error: "Animation konnte nicht gespeichert werden." }, 500); }
      const problem = await dispatch({ id: job.id, secret: jobSecret });
      if (problem) {
        await client.from("video_jobs").update({ status: "error", error: problem }).eq("id", job.id);
        return json({ error: problem }, 503);
      }
      return json({ id: job.id });
    }
    return json({ error: "Unbekannte Aktion" }, 400);
  } catch (e) {
    console.error("[render-video]", e);
    return json({ error: "Verbindung fehlgeschlagen. Bitte erneut versuchen." }, 503);
  }
});
