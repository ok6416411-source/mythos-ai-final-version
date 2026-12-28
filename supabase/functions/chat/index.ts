import { versionReply } from "../_shared/versionReply.ts";
import { longMemoryBlock, memoryBudget } from "../_shared/longMemory.ts";
import { aiFetch, warmKeys } from "../_shared/ai.ts";
import { asksAboutMythos, isAutoMessage, needOf, shortHints, wantsWebExplicitly } from "../_shared/need.ts";
import { animationPrompt, detectCommand } from "../_shared/commandIntent.ts";
import { webSearch, readPage } from "../_shared/web.ts";
import { resolveModelId, familyLabel, EFFORTS as CATALOG_EFFORTS } from "../_shared/modelCatalog.ts";
import { explainErrors, generateImage, PROVIDER_LABEL } from "../_shared/image.ts";
import { classifyImageRequest, isImageRequest, maybeImageRequest, resolveImagePrompt } from "../_shared/imageIntent.ts";
import { mythosIdentity, mythosIdentityReminder } from "../_shared/identity.ts";
import { MYTHOS_CATALOG, MYTHOS_FILES } from "../_shared/catalog.ts";
import { CRAFT_CATEGORY_PREFIX, abilities, learnedRules, relevantCraftKnowledge, relevantPacks, workRules, type CraftOverrides } from "../_shared/craftKnowledge.ts";
import { skillName } from "../_shared/skills.ts";
import { PLUGIN_CATEGORY_PREFIX, formatServerArticles, isServerQuestion, relevantServerArticles, serverKnowledgeText } from "../_shared/serverKnowledge.ts";
import { createClient } from "npm:@supabase/supabase-js@2.103.3";
import { tierOf as planTierOf, admitTask, recordUsage, validTaskId, limitInfo, LIMIT_HEADERS } from "../_shared/tokens.ts";
import { MAX_SERVER_CONTINUE, CONTINUE_PROMPT, addUsage, looksCut, pipeStream } from "../_shared/continueStream.ts";
import { prepareVideos } from "../_shared/video.ts";
import { extractPlace, fetchWeather, focusDayOf, isWeatherQuestion, placeFromMemories, weatherPrompt, type Weather, type WeatherHint } from "../_shared/weather.ts";
import type { TokenUsage } from "../_shared/usageParse.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const enc = new TextEncoder();
const sse = (obj: unknown) => enc.encode(`data: ${JSON.stringify(obj)}\n\n`);
const sseDone = () => enc.encode("data: [DONE]\n\n");

async function webResearch(query: string, apiKey: string): Promise<string> {
  // Echte Suche + Seiten lesen, unabhängig davon, ob das Modell Werkzeuge kann.
  const hits = await webSearch(query, 6);
  if (hits.length) {
    // Eine lahme Seite darf die Antwort nicht aufhalten: nach 3 s zählt nur noch der Auszug aus der Suche.
    const pages = await Promise.all(hits.slice(0, 3).map((h) => Promise.race([readPage(h.url, 2500), new Promise<null>((r) => setTimeout(() => r(null), 3000))])));
    return hits.map((h, i) => `### ${i + 1}. ${h.title}\n${h.url}\n${h.snippet}${pages[i]?.text ? `\n\nAuszug: ${pages[i]!.text}` : ""}`).join("\n\n");
  }
  // Fallback: Modell-gestützte Recherche
  const r = await aiFetch("gateway", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: "Du bist ein Recherche-Agent. Suche im Web, vergleiche Quellen, liefere strukturierte Antwort mit Markdown-Überschriften und Bullet-Points. Nenne Quellen als Links am Ende." },
        { role: "user", content: query },
      ],
      tools: [{ type: "function", function: { name: "google_search", description: "Search the web", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } } }],
    }),
  });
  if (!r.ok) return `Recherche fehlgeschlagen (${r.status}).`;
  const j = await r.json();
  return j.choices?.[0]?.message?.content ?? "Keine Antwort.";
}

// ============== MYTHOS MODEL CATALOG ==============
// Identität kommt zentral aus _shared/identity.ts
type Tune = {
  model: string;
  reasoning?: "none" | "low" | "medium" | "high";
  fast?: boolean;      // OpenAI priority serving tier -> tiefere Latenz
  maxOut?: number;     // Output-Cap -> Instant/Low antworten spürbar schneller
  web?: boolean;       // darf live im Web suchen
  temperature?: number;
  memory?: boolean;   // darf Langzeit-Erinnerungen laden
  lean?: boolean;     // Spar-Modus: minimaler System-Prompt, kurzer Kontext
  depth?: boolean;    // Denk-Tiefe: extra Reasoning-Anleitung im Prompt
};
type Resolved = Tune & { effortLabel: string; familyLabel: string; style: string };

// Modelle, Aufwände und echte Technik kommen aus dem gemeinsamen Katalog (_shared/modelCatalog.ts).
function resolveMythos(id: unknown): Resolved {
  const { family, effort } = resolveModelId(id);
  const meta = CATALOG_EFFORTS[effort.id];
  return { ...effort.tune, memory: meta.memory, familyLabel: familyLabel(family), effortLabel: meta.label, style: meta.style };
}


/** Heutiges Datum für den System-Prompt, damit die KI Zeiträume richtig einordnet (und nicht ihren Trainingsstand für „heute“ hält). */
function todayBlock(lean: boolean): string {
  const now = new Date();
  const day = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  const time = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(now);
  const head = `## Heutiges Datum\nHeute ist ${day}, ${time} Uhr (Europa/Berlin). Rechne „vergangen“ und „zukünftig“ immer von diesem Datum aus: Ein Ereignis, das vor heute stattfand, ist vorbei – auch wenn dein Training davor endet.`;
  if (lean) return head;
  return `${head}

## Aktuelles Wissen
Dein Trainingswissen endet früher als heute. Was seitdem passiert ist, kennst du nur aus den „Frischen Web-Ergebnissen“ weiter unten (falls vorhanden).
- Bei Turnieren, Wahlen, Ergebnissen, Siegern, Preisen, Versionen, Produkten und Nachrichten: stütze dich auf die Web-Ergebnisse und nenne die Quelle kurz. Vergleiche mehrere Treffer, bevor du etwas als sicher darstellst.
- Gibt es keine Web-Ergebnisse oder klären sie die Frage nicht: sag knapp, dass du dazu gerade keine Live-Daten hast, gib nur an, was du sicher weißt, und rate nicht. Erfinde nie Ergebnisse, Tabellen oder Zitate.
- Nenne keinen eigenen „Wissensstand“ mit Monat und Jahr als Ausrede und behaupte nie, ein Ereignis liege noch in der Zukunft, wenn das Datum schon vorbei ist.`;
}

function needsWeb(text: string, prev = ""): { need: boolean; query: string } {
  const t = text.toLowerCase();
  if (t.startsWith("/")) return { need: false, query: "" };
  // Automatische Rückmeldungen aus klickbaren Bausteinen (Quiz, Auswahl, Fragen) brauchen nie das Internet.
  if (/^(quiz[- ](ergebnis|geschafft)|antwort auf „|gewählt:|meine antworten)/i.test(t.trim())) return { need: false, query: "" };
  const thisYear = new Date().getFullYear();
  const recentYear = new RegExp(`\\b(${thisYear - 1}|${thisYear}|${thisYear + 1})\\b`);
  const patterns = [
    /\b(aktuell|aktuelle|aktuellen|aktueller|heute|gestern|vorgestern|neueste|neuste|neuesten|news|nachrichten|gerade eben|momentan|derzeit|zurzeit|diese woche|dieses jahr|letzte woche|letztes jahr|vor kurzem|kürzlich)\b/,
    /\b(wetter|preis|preise|kurs|aktie|aktien|bitcoin|ergebnis|ergebnisse|spielstand|tabelle|release|version|update|rekord)\b/,
    /\b(weltmeister|weltmeisterschaft|europameister|europameisterschaft|wm|em|olympia|olympische|champions league|europa league|bundesliga|dfb|pokal|finale|halbfinale|viertelfinale|sieger|gewonnen|gewinner|meister|transfer|spielplan|turnier|grand prix|formel 1|super bowl|nba|nfl)\b/,
    /\b(wahl|wahlen|wahlergebnis|bundestag|kanzler|kanzlerin|präsident|präsidentin|regierung|minister|ministerin|koalition)\b/,
    /\b(suche|google|recherchier|recherchiere|schau nach|im internet|online nach)\b/,
    /\b(wann (kommt|ist|war|startet|erscheint)|wer ist|wer hat|wer wird|wer war|wieviel kostet|wie viel kostet|wie viele (tore|punkte)|wie lief|wie ist es ausgegangen|was ist passiert)\b/,
    /https?:\/\//,
    // Spiele, Filme, Serien, Figuren: oft nach dem Trainingsstand erschienen (z. B. GTA 6) – nachsehen statt raten.
    /\b(gta ?(6|vi)|figur|charakter|protagonist(in)?|erschienen|erscheint|veröffentlicht|rausgekommen|neue staffel|staffel \d+|trailer|besetzung|schauspieler(in)?|lore|story von|handlung von|season \d+|patch|dlc)\b/,
  ];
  if (patterns.some(r => r.test(t)) || recentYear.test(t)) {
    // Kurze Nachfragen („und wer hat gewonnen?“) brauchen das Thema der Frage davor, sonst findet die Suche nichts.
    const query = text.trim().length < 45 && prev ? `${prev.slice(0, 160)} ${text}` : text;
    return { need: true, query: query.slice(0, 300) };
  }
  // Kurze Nachfrage zu einem Thema, das schon Live-Daten brauchte („und wer wurde zweiter?“).
  if (prev && text.trim().length < 45 && /^(und|aber|also|wer|wie|was|wann|wo|welche|welcher|welches|warum|wieso)\b/i.test(text.trim()) && needsWeb(prev).need) {
    return { need: true, query: `${prev.slice(0, 160)} ${text}`.slice(0, 300) };
  }
  return { need: false, query: "" };
}

/** Im Admin bearbeitete Wissens-Artikel: eine Minute merken statt vor jeder Antwort neu zu laden. */
let craftCache: { at: number; map: CraftOverrides } | null = null;
async function craftOverrides(db: any): Promise<CraftOverrides> {
  if (craftCache && Date.now() - craftCache.at < 60_000) return craftCache.map;
  const map: CraftOverrides = {};
  const { data, error } = await db.from("knowledge_articles").select("category,body").eq("is_published", true).like("category", `${CRAFT_CATEGORY_PREFIX}%`);
  for (const r of (data || []) as { category: string; body: string }[]) map[r.category] = r.body;
  if (!error) craftCache = { at: Date.now(), map };
  return map;
}

Deno.serve(async (req) => {
  const stand = versionReply(req); if (stand) return stand;
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { messages, mode = "support", conversationId, personaId, taskId: requestedTaskId, model: requestedModel, mythos, voice: voiceMode, build, weather: weatherHintRaw } = await req.json();
    if (!Array.isArray(messages) || !messages.length || messages.length > 200) return new Response(JSON.stringify({ error: "Nachrichten fehlen oder Verlauf zu groß" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const resolved = resolveMythos(mythos);
    const ALLOWED_MODELS = new Set([
      "openai/gpt-5.5-pro",
      "openai/gpt-5.5",
      "openai/gpt-5.4",
      "google/gemini-3.1-pro-preview",
    ]);
    const chatModel = (typeof requestedModel === "string" && ALLOWED_MODELS.has(requestedModel))
      ? requestedModel
      : resolved.model;
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY") ?? "";

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const bearer = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") || "";
    warmKeys();
    const { data: claims } = await supabase.auth.getClaims(bearer);
    const clientUserId = claims?.claims?.sub;
    if (!clientUserId) return new Response(JSON.stringify({ error: "Bitte zuerst anmelden." }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    // Chat, Tarif und Wissen gleichzeitig laden statt nacheinander – jede Runde zur Datenbank kostet Zeit vor dem ersten Wort.
    const craftReady = voiceMode ? Promise.resolve({} as CraftOverrides) : craftOverrides(supabase).catch(() => ({} as CraftOverrides));
    const [ownRes, planName] = await Promise.all([
      conversationId ? supabase.from("conversations").select("identity_override,user_id").eq("id", conversationId).maybeSingle() : Promise.resolve({ data: null }),
      planTierOf(supabase, clientUserId).catch(() => null),
    ]);
    const own = ownRes.data as { identity_override: string | null; user_id: string } | null;
    if (conversationId) {
      if (!own || own.user_id !== clientUserId) return new Response(JSON.stringify({ error: "Chat nicht gefunden." }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    // Modell- und Aufwand-Freigabe nach Plan (Free/Light/Pro) – serverseitig, nicht nur in der Oberfläche.
    {
      const R: Record<string, number> = { free: 0, light: 1, pro: 2, admin: 2 };
      const pick = resolveModelId(mythos);
      const plan = R[planName ?? "free"] ?? 0;
      if (plan < R[pick.family.minTier] || plan < R[pick.effort.minTier]) {
        const need = R[pick.family.minTier] === 2 || R[pick.effort.minTier] === 2 ? "Pro" : "Light";
        return new Response(JSON.stringify({ error: `${familyLabel(pick.family)} · ${CATALOG_EFFORTS[pick.effort.id].label} braucht Mythos ${need}.` }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }
    const admission = await admitTask(supabase, clientUserId, validTaskId(requestedTaskId) ?? crypto.randomUUID(), "web", planName ?? undefined);
    const taskId = admission.taskId;
    if (!admission.allowed) return new Response(JSON.stringify(limitInfo(admission)), { status: 429, headers: { ...corsHeaders, ...LIMIT_HEADERS, "Content-Type": "application/json" } });

    const lastUser = [...messages].reverse().find((m: any) => m.role === "user");
    const lastTextRaw = lastUser?.content;
    // content can be either a string or multimodal array (text + images). Extract text part for command parsing.
    let lastText: string = typeof lastTextRaw === "string"
      ? lastTextRaw.trim()
      : Array.isArray(lastTextRaw)
        ? (lastTextRaw.find((p: any) => p.type === "text")?.text || "").trim()
        : "";
    // Befehle auch ohne „/“: „Recherchiere gründlich zu …“, „Fass den Chat zusammen“, „Mach eine SaaS-Animation …“
    if (!build && !voiceMode) {
      const intent = detectCommand(lastText);
      if (intent) lastText = intent;
    }
    // /animation <wunsch>: Auftrag für eine SaaS-Produkt-Animation (eine HTML-Datei, die im Chat abspielt).
    const animMatch = lastText.match(/^\/(?:animation|animiere|saas)\b\s*([\s\S]*)$/i);
    if (animMatch && lastUser) {
      const prompt = animationPrompt(animMatch[1].trim() || "Eine eindrucksvolle Demo für ein erfundenes SaaS-Produkt deiner Wahl");
      if (typeof lastUser.content === "string") lastUser.content = prompt;
      else if (Array.isArray(lastUser.content)) {
        const part = lastUser.content.find((p: any) => p?.type === "text");
        if (part) part.text = prompt; else lastUser.content.unshift({ type: "text", text: prompt });
      }
      lastText = prompt;
    }

    // Ganze Dateien (HTML-Seiten, Spiele, Apps) brauchen viel Platz: kleine Output-Caps schneiden sie sonst mitten im Code ab.
    if (/```|<\/?(?:html|body|div|script)\b|\b(?:html|css|javascript|typescript|react|code|programmier|webseite|website|landingpage|spiel|game|app|skript|script|funktion)\b/i.test(lastText)) {
      resolved.maxOut = Math.max(resolved.maxOut ?? 0, 16000);
      resolved.style = `${resolved.style ?? ""} Ausnahme: Verlangt der Nutzer Code oder eine Datei, liefere sie immer vollständig und lauffähig, ohne Kürzungen, Auslassungen oder Platzhalter wie „…“.`;
    }

    // ============== SLASH COMMANDS ==============
    // /identity <name>
    const idMatch = lastText.match(/^\/identity\s+(.+)$/i);
    if (idMatch && conversationId) {
      const newId = idMatch[1].trim().slice(0, 60);
      await supabase.from("conversations").update({ identity_override: newId }).eq("id", conversationId);
      const stream = new ReadableStream({
        start(c) {
          c.enqueue(sse({ choices: [{ delta: { content: `✨ Identität gewechselt zu **${newId}**. Ab jetzt antworte ich als ${newId} in diesem Chat.` } }] }));
          c.enqueue(sseDone()); c.close();
        },
      });
      return new Response(stream, { headers: { ...corsHeaders, "Content-Type": "text/event-stream" } });
    }

    // /image <prompt> – oder automatisch erkannt ("generiere mir das als Bild").
    // Bezüge wie "das" werden mit dem Chatverlauf zu einem vollständigen Prompt aufgelöst.
    // Keine Bild-KI mehr: Bild-Wünsche beantwortet Mythos selbst mit gezeichneten Grafiken (SVG/Canvas)
    // im normalen Chat – siehe GRAPHICS im Fachwissen. Der alte Bild-Pfad bleibt aus.
    const imgMatch = null as RegExpMatchArray | null;
    const hasImageAttachment = Array.isArray(lastTextRaw) && lastTextRaw.some((p: any) => p?.type === "image_url");
    // Im App-Builder ist "Bildergalerie" o. ä. ein Code-Wunsch, kein Bild-Wunsch.
    const autoImage = false && !build && !hasImageAttachment && isImageRequest(lastText);
    // Unklar ("generiere das als Fußball Trikot"): die KI entscheidet mit dem Verlauf und liefert gleich den Prompt.
    const classified = false && !build && !hasImageAttachment && maybeImageRequest(lastText)
      ? await classifyImageRequest(lastText, messages, LOVABLE_API_KEY)
      : null;
    if (imgMatch || autoImage || classified) {
      const request = imgMatch ? imgMatch[1].trim() : lastText;
      // Kurze oder bezügliche /image-Befehle ("/image das") ebenfalls über den Verlauf auflösen.
      const needsContext = !classified && (autoImage || request.split(/\s+/).length <= 3);
      const stream = new ReadableStream({
        async start(c) {
          // Kommentarzeilen halten die Verbindung offen, während langsame Backups rechnen.
          const ping = setInterval(() => { try { c.enqueue(enc.encode(": ping\n\n")); } catch { /* zu */ } }, 10_000);
          try {
            c.enqueue(sse({ imagePending: { prompt: classified ?? request } }));
            const prompt = classified ?? (needsContext ? await resolveImagePrompt(request, messages, LOVABLE_API_KEY) : request);
            c.enqueue(sse({ tool: `🎨 Generiere Bild: ${prompt}`, imagePending: { prompt } }));
            const { url, provider, error } = await generateImage(prompt, LOVABLE_API_KEY);
            if (url) {
              c.enqueue(sse({ image: { url, prompt } }));
              c.enqueue(sse({ choices: [{ delta: { content: `\n*Generiert mit ${PROVIDER_LABEL[provider ?? "nano-banana"]} — ${prompt}*` } }] }));
            } else {
              console.error("[/image] failed:", error);
              const reasons = explainErrors(error);
              const hint = /safety|blocked|filter/i.test(error || "")
                ? "Das Modell hat den Prompt abgelehnt (Safety-Filter). Versuch eine neutralere Beschreibung."
                : "Nano Banana und FLUX sind gerade nicht erreichbar.";
              c.enqueue(sse({ imageFailed: { prompt, reasons }, choices: [{ delta: { content: `❌ Bild-Generierung fehlgeschlagen. ${hint}\n\n${reasons.map((r) => `- ${r}`).join("\n")}` } }] }));
            }
          } finally {
            clearInterval(ping);
            c.enqueue(sseDone()); c.close();
          }
        },
      });
      return new Response(stream, { headers: { ...corsHeaders, "Content-Type": "text/event-stream" } });
    }

    // /music <style/description>
    const musicMatch = lastText.match(/^\/music\s+(.+)$/i);
    if (musicMatch) {
      const desc = musicMatch[1].trim();
      const stream = new ReadableStream({
        async start(c) {
          c.enqueue(sse({ tool: `🎵 Komponiere Funk-Track: ${desc}` }));
          const r = await aiFetch("gateway", {
            method: "POST",
            headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "google/gemini-2.5-flash",
              messages: [
                { role: "system", content: "You design funk music patterns inspired by artists like FUNK SERENO, Brazilian funk, and 70s funk. Output ONLY valid JSON, no markdown." },
                { role: "user", content: `Design a funk groove for: "${desc}". Return JSON exactly in this shape:\n{\n  "title": "string",\n  "bpm": 95-130,\n  "key": "C|D|E|F|G|A|B",\n  "bars": 8,\n  "bass": [16 numbers, midi notes 28-50, 0=rest],\n  "kick":  [16 0/1 values],\n  "snare": [16 0/1 values],\n  "hihat": [16 0/1 values],\n  "stab":  [16 numbers, midi notes 60-75, 0=rest],\n  "vibe": "short description"\n}\nMake it groovy and danceable. Syncopated bass. Snares on 5,13. Kicks on 1,7,11. Hats sixteenths.` },
              ],
              response_format: { type: "json_object" },
            }),
          });
          let pattern: any = null;
          if (r.ok) {
            const j = await r.json();
            try { pattern = JSON.parse(j.choices?.[0]?.message?.content || "{}"); } catch {}
          }
          if (pattern && pattern.bass) {
            c.enqueue(sse({ music: pattern }));
            c.enqueue(sse({ choices: [{ delta: { content: `\n🎶 **${pattern.title || "Funk Groove"}** — ${pattern.bpm} BPM in ${pattern.key || "C"}\n\n*${pattern.vibe || desc}*\n\n▶️ Drück Play oben um's zu hören.` } }] }));
          } else {
            c.enqueue(sse({ choices: [{ delta: { content: "❌ Konnte den Groove nicht komponieren. Nochmal versuchen?" } }] }));
          }
          c.enqueue(sseDone()); c.close();
        },
      });
      return new Response(stream, { headers: { ...corsHeaders, "Content-Type": "text/event-stream" } });
    }

    // /translate <lang> <text>  OR  /translate <lang>  (translates last assistant msg)
    const trMatch = lastText.match(/^\/translate\s+(\S+)(?:\s+([\s\S]+))?$/i);
    if (trMatch) {
      const lang = trMatch[1];
      let toTranslate = trMatch[2]?.trim();
      if (!toTranslate) {
        const lastAssist = [...messages].reverse().find((m: any) => m.role === "assistant");
        toTranslate = typeof lastAssist?.content === "string" ? lastAssist.content : "";
      }
      const stream = new ReadableStream({
        async start(c) {
          c.enqueue(sse({ tool: `🌍 Übersetze nach ${lang}` }));
          const r = await aiFetch("gateway", {
            method: "POST",
            headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "google/gemini-2.5-flash",
              messages: [
                { role: "system", content: `Übersetze den folgenden Text nach ${lang}. Behalte Markdown-Formatierung bei. Antworte NUR mit der Übersetzung.` },
                { role: "user", content: toTranslate || "(leer)" },
              ],
              stream: true,
            }),
          });
          if (!r.ok || !r.body) { c.enqueue(sse({ choices: [{ delta: { content: "❌ Übersetzung fehlgeschlagen." } }] })); c.enqueue(sseDone()); c.close(); return; }
          const reader = r.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            c.enqueue(value);
          }
          c.close();
        },
      });
      return new Response(stream, { headers: { ...corsHeaders, "Content-Type": "text/event-stream" } });
    }

    // /summarize  (summarizes whole conversation)
    if (/^\/summarize\b/i.test(lastText)) {
      const convoText = messages.slice(-30).map((m: any) =>
        `${m.role.toUpperCase()}: ${typeof m.content === "string" ? m.content : "[multimodal]"}`
      ).join("\n");
      const stream = new ReadableStream({
        async start(c) {
          c.enqueue(sse({ tool: "📝 Fasse Konversation zusammen" }));
          const r = await aiFetch("gateway", {
            method: "POST",
            headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "google/gemini-2.5-flash",
              messages: [
                { role: "system", content: "Fasse die Konversation als strukturierte Markdown-Notiz zusammen: **TL;DR**, **Wichtige Punkte** (Bullets), **Offene Fragen / ToDos**." },
                { role: "user", content: convoText },
              ],
              stream: true,
            }),
          });
          if (!r.ok || !r.body) { c.enqueue(sse({ choices: [{ delta: { content: "❌ Zusammenfassung fehlgeschlagen." } }] })); c.enqueue(sseDone()); c.close(); return; }
          const reader = r.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            c.enqueue(value);
          }
          c.close();
        },
      });
      return new Response(stream, { headers: { ...corsHeaders, "Content-Type": "text/event-stream" } });
    }

    // /research <query>
    const resMatch = lastText.match(/^\/research\s+(.+)$/i);
    if (resMatch) {
      const query = resMatch[1].trim();
      const stream = new ReadableStream({
        async start(c) {
          c.enqueue(sse({ tool: `Deep Research: ${query}` }));
          const result = await webResearch(query, LOVABLE_API_KEY);
          for (const chunk of result.match(/.{1,40}/gs) || [result]) {
            c.enqueue(sse({ choices: [{ delta: { content: chunk } }] }));
            await new Promise(r => setTimeout(r, 15));
          }
          c.enqueue(sseDone()); c.close();
        },
      });
      return new Response(stream, { headers: { ...corsHeaders, "Content-Type": "text/event-stream" } });
    }

    // ============== NORMAL CHAT ==============
    // Gespräch, Persona und Erinnerungen gleichzeitig laden statt nacheinander (spart Wartezeit vor der Antwort).
    let identityOverride: string | null = null;
    let convUserId: string | null = clientUserId || null;
    const loadMemories = (uid: string) => supabase.from("user_memories").select("content,category").eq("user_id", uid).order("created_at", { ascending: false }).limit(400);
    const wantMemory = resolved.memory !== false;
    const [personaRes, memRes] = await Promise.all([
      personaId ? supabase.from("ai_personas").select("name,system_prompt,is_public,user_id,use_count").eq("id", personaId).maybeSingle() : Promise.resolve({ data: null }),
      wantMemory && clientUserId ? loadMemories(clientUserId) : Promise.resolve({ data: null }),
    ]);
    const conv = own;
    identityOverride = conv?.identity_override ?? null;
    if (conv?.user_id) convUserId = conv.user_id;

    // Load persona if requested
    let personaPrompt: string | null = null;
    let personaName: string | null = null;
    const p = personaRes.data as { name: string; system_prompt: string; is_public: boolean; user_id: string; use_count: number | null } | null;
    if (p && (p.is_public || p.user_id === convUserId)) {
      personaPrompt = p.system_prompt;
      personaName = p.name;
      // Zähler im Hintergrund erhöhen, die Antwort wartet nicht darauf.
      supabase.from("ai_personas").update({ use_count: (p.use_count ?? 0) + 1 }).eq("id", personaId).then(() => {}, () => {});
    }

    // Load user memories
    let memoryBlock = "";
    let memoryRows: { content: string }[] = [];
    if (convUserId && wantMemory) {
      // Meist schon oben mitgeladen; nur wenn der Chat jemand anderem gehört, neu laden.
      const { data: mems } = convUserId === clientUserId ? memRes : await loadMemories(convUserId);
      if (mems && mems.length > 0) {
        memoryRows = mems as { content: string }[];
        // Passend zur Frage auswählen: die 10 neuesten + die 20 relevantesten (Wort-Treffer mit den letzten Nachrichten).
        const ctx = (Array.isArray(messages) ? messages.slice(-4) : []).map((m: any) => typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.map((x: any) => x?.text || "").join(" ") : "").join(" ").toLowerCase();
        const words = [...new Set(ctx.split(/[^\p{L}\p{N}]+/u).filter((w: string) => w.length > 3))];
        const score = (c: string) => { const t = c.toLowerCase(); return words.reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0); };
        const newest = mems.slice(0, 10);
        const relevant = mems.slice(10).map((m: any) => ({ m, s: score(String(m.content)) })).filter((x: any) => x.s > 0).sort((a: any, b: any) => b.s - a.s).slice(0, 20).map((x: any) => x.m);
        const picked = [...relevant, ...newest];
        memoryBlock = `\n\n## Was du über den User weißt (aus früheren Chats)\n${picked.map((m: any) => `- (${m.category}) ${m.content}`).join("\n")}\n\nNutze dieses Wissen natürlich in deinen Antworten — beziehe dich nicht ständig drauf, sondern wirke einfach so als kenntest du den User.`;
      }
    }

    let system: string;
    if (personaPrompt) {
      system = `${personaPrompt}\n\nAntworte in der Sprache des Users (default Deutsch). Nutze Markdown wenn sinnvoll.${memoryBlock}`;
    } else if (identityOverride) {
      system = `Du bist **${identityOverride}**. Du antwortest in dieser Persona, behältst aber alle nützlichen Fähigkeiten. Antworte in der Sprache des Users (default Deutsch). Nutze Markdown.${memoryBlock}`;
    } else if (mode === "support") {
      const { data: kb } = await supabase
        .from("knowledge_articles").select("title,category,body").eq("is_published", true);
      // Plugin-Artikel kommen aus dem Code (serverKnowledge.ts); im Admin eingespielte Kopien nicht doppelt senden.
      const kbAll = (kb || []).filter((a: any) => !String(a.category || "").startsWith(PLUGIN_CATEGORY_PREFIX) && !String(a.category || "").startsWith(CRAFT_CATEGORY_PREFIX))
        .map((a: any) => `### [${a.category}] ${a.title}\n${a.body}`).join("\n\n---\n\n");
      // Spar-Modus: Wissensbasis stark gekürzt -> deutlich weniger Tokens pro Anfrage.
      const kbText = resolved.lean ? kbAll.slice(0, 1500) : kbAll;
      const pluginText = resolved.lean
        ? `## Server-Wissen MythosCraft (aus dem Server-Plugin, verbindlich)\n${formatServerArticles(relevantServerArticles(lastText, 3))}`
        : serverKnowledgeText();

      system = `Du bist **Mythos AI**, der offizielle Support-Assistent für den Minecraft-Server **mythoscraft.online** (SMP).
Antworte freundlich und präzise, immer in der Sprache der letzten Nutzer-Nachricht (nur wenn unklar: Deutsch). Nutze Markdown.

Slash-Commands die der User nutzen kann: \`/identity <name>\`, \`/grafik <motiv>\`, \`/image <motiv>\`, \`/music <vibe>\`, \`/research <thema>\`, \`/wetter <ort>\`.

${pluginText}

Weitere Artikel aus der Knowledge Base (bei Widerspruch gilt das Plugin-Wissen oben):

${kbText || "(keine weiteren Artikel)"}

Wenn etwas weder oben noch in den Artikeln steht: ehrlich sagen und auf Discord oder \`/helpop\` im Spiel verweisen.${memoryBlock}`;
    } else {
      system = `Du bist Mythos AI, ein freundlicher, kompetenter KI-Assistent. Antworte präzise und in der Sprache des Users (default: Deutsch). Nutze Markdown, wo es hilft – kurze Fragen bekommen kurze Antworten, keine aufgeblähten Einleitungen.

Diese Slash-Commands gibt es (empfiehl sie, wenn sie passen):
- \`/identity <name>\` — wechselt deine Persona in diesem Chat
- \`/grafik <motiv>\` — du zeichnest eine Grafik (SVG), die direkt im Chat als Bild erscheint. „Zeichne mir …“ oder „mach das als Bild“ funktioniert genauso.
- \`/image <motiv>\` — echtes KI-Bild aus einer Beschreibung; mit angehängtem Foto oder nach einem erzeugten Bild wird das Bild bearbeitet. „Mach mir ein Bild von …“ funktioniert genauso.
- \`/pixelbild <motiv> [hd]\` — selbst gezeichnetes Pixelbild in fester Größe, speicherbar als PNG oder P6.
- \`/music <stil/vibe>\` — erzeugt einen Song
- \`/research <thema>\` — Deep Research mit Web-Suche
- \`/wetter <ort>\` — Live-Wetter mit Vorhersage; normale Fragen wie „Regnet es morgen in Köln?“ funktionieren genauso.

Bilder: Echte Bilder erstellt die App mit dem Werkzeug bild_erstellen, sofern es unten bei den Werkzeugen steht; schematische Grafiken zeichnest du selbst als SVG. Sag nie, dass du keine Bilder erstellen kannst, und behaupte nie, ein Bild sei fertig, wenn keins entstanden ist.
Wetter: Die App ruft echte Wetterdaten ab, sobald nach dem Wetter gefragt wird. Kommen sie mit, nutze nur diese Werte. Fehlen sie, weil kein Ort bekannt ist, frag kurz nach der Stadt, statt zu raten.
Videos: Du KANNST Videos erstellen – als Animation (eine HTML-Datei, die im Chat abspielt), die der Nutzer mit „Als Video (MP4)“ als echtes MP4 in 1080p mit Mythos-Stimme speichert. Sag nie, dass du keine Videos erstellen kannst.
Dateien: Du kannst hochgeladene Bilder, PDFs und Videos direkt sehen und analysieren.
Die App schickt dir oft eine vollständige Liste deiner Befehle, Bereiche und verbundenen Connectoren mit; nutze sie, wenn der User fragt, was du kannst.${memoryBlock}`;
      // Fragen zum MythosCraft-Server auch im normalen Chat mit Plugin-Wissen beantworten.
      if (isServerQuestion(lastText)) {
        system += `\n\n## Server-Wissen MythosCraft (mythoscraft.online, aus dem Server-Plugin, verbindlich)\nNutze nur dieses Wissen für Server-Fragen und erfinde nichts dazu. Fehlt etwas: ehrlich sagen und auf Discord oder \`/helpop\` verweisen.\n\n${formatServerArticles(relevantServerArticles(lastText, resolved.lean ? 2 : 5))}`;
      }
    }

    if (voiceMode) system += `\n\n## Sprach-Modus\nDeine Antwort wird laut vorgelesen. Antworte daher in gesprochener Sprache: kurze Sätze, höchstens 3 Sätze, keine Listen, keine Emojis, kein Markdown, keine Links, keine Code-Blöcke.\nBraucht die Bitte echte Arbeit (bauen, programmieren, Dateien, lange Recherche), sag in einem Satz, dass du dich darum kümmerst, und häng ganz ans Ende [AUFTRAG: vollständige Beschreibung]. Das erledigt die Coding-KI im Hintergrund.`;
    const identityOpts = {
      modelLabel: resolved.familyLabel,
      effortLabel: resolved.effortLabel,
      surface: "app" as const,
      persona: personaName ?? identityOverride ?? null,
      lang: "de" as const,
    };
    const depthHint = resolved.depth
      ? `\n\n## Denk-Tiefe\nDenke vor dem Antworten still Schritt für Schritt durch: Ziel klären, Annahmen prüfen, Randfälle und Alternativen abwägen, dann die beste Lösung begründet ausgeben. Zeige den Denkprozess nicht rohkopiert, sondern nur das saubere Ergebnis mit kurzer Begründung.`
      : "";
    // Arbeitsweise + eigene Fähigkeiten + passendes Fachwissen (bbmodel, Skins, Web, Plugins).
    // Thema aus den letzten User-Nachrichten, damit Folgefragen („mach die Krempe breiter“) es behalten.
    const recentUser = (Array.isArray(messages) ? messages : [])
      .filter((m: any) => m?.role === "user").slice(-3)
      .map((m: any) => typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.map((p: any) => p?.text || "").join(" ") : "")
      .join("\n");
    // Im Admin eingespielte/bearbeitete KI-Wissens-Artikel (Kategorie ki-…) haben Vorrang vor dem Code.
    const overrides: CraftOverrides = await craftReady;
    // Wie viel braucht diese Nachricht? Kurze Frage → kleiner Prompt und schnellstes Modell; Bauen/Code → alles.
    const lastAnswer = [...messages].reverse().find((m: any) => m?.role === "assistant");
    // Werkzeug-Ergebnisse und automatische Schritte erben den Bedarf der eigentlichen Bitte.
    const ask = isAutoMessage(lastText)
      ? [...messages].reverse().map((m: any) => m?.role === "user" && typeof m.content === "string" ? m.content : "").find((t: string) => t && !isAutoMessage(t)) ?? lastText
      : lastText;
    // Ziel-Modus: jeder Schritt ist echte Arbeit – nie im Spar-Modus, egal wie kurz „Weiter mit Schritt 3“ ist.
    const goalRun = (Array.isArray(messages) ? messages : []).some((m: any) => m?.role === "system" && typeof m.content === "string" && /## (?:Ziel-Modus|\/goal-Modus)/.test(m.content));
    const need = build || goalRun ? "hard" : needOf(ask, {
      lastAnswer: typeof lastAnswer?.content === "string" ? lastAnswer.content : "",
      hasMedia: Array.isArray(lastTextRaw) && lastTextRaw.some((p: any) => p?.type && p.type !== "text"),
    });
    // Über sich selbst (Modelle, Vergleiche, Funktionen) braucht Mythos den Katalog – sonst nicht: spart Tausende Tokens je Nachricht.
    const aboutSelf = asksAboutMythos(ask);
    const short = need === "simple" && !aboutSelf && !isAutoMessage(lastText);
    // Bauen und Programmieren brauchen auch auf den kleinen Stufen die vollen Regeln und Platz für ganze Dateien.
    if (need === "hard" && resolved.lean) { resolved.lean = false; resolved.maxOut = Math.max(resolved.maxOut ?? 0, 12000); }
    // Wer ausdrücklich High/Ultra wählt, bekommt auch bei kurzen Fragen das gründliche Modell.
    const quick = need === "simple" && ["Instant", "Low", "Normal"].includes(resolved.effortLabel);
    if (quick) { resolved.depth = false; if (resolved.reasoning && resolved.reasoning !== "none") resolved.reasoning = "low"; }
    // Skills: Fachwissen nur laden, wenn die Nachricht es braucht – kurze Fragen bleiben schnell.
    const maxSkills = voiceMode || short ? 0 : resolved.lean ? 1 : 3;
    // Website und App hängen die Spiele-Anleitung schon selbst an – dann nicht doppelt schicken.
    const hasGuide = messages.some((m: { role?: string; content?: unknown }) => m.role === "system" && String(m.content).includes("Mythos-Engine"));
    const craft = maxSkills && !hasGuide ? relevantCraftKnowledge(recentUser, maxSkills, overrides) : "";
    const skillSteps = maxSkills && need === "hard" && !isAutoMessage(lastText) ? relevantPacks(recentUser, maxSkills).map((p) => skillName(p.id, p.title)) : [];
    const learned = learnedRules(overrides);
    if (!voiceMode) system += `\n\n${workRules(overrides, resolved.lean || need !== "hard")}${resolved.lean || !aboutSelf ? "" : `\n\n${abilities(overrides)}`}${learned ? `\n\n${learned}` : ""}${craft ? `\n\n${craft}` : ""}`;
    // Code/Dateien brauchen Platz: sonst wird z. B. eine .bbmodel oder ein Spiel mittendrin abgeschnitten.
    if (need === "hard" && resolved.maxOut && !resolved.lean) {
      resolved.maxOut = Math.max(resolved.maxOut, String(chatModel).startsWith("openai/") ? 16000 : 24000);
      // Dateien/Code: gründlich statt schnell – Denk-Anleitung an, und erst planen, dann schreiben.
      resolved.depth = true;
      if (!resolved.reasoning || resolved.reasoning === "none" || resolved.reasoning === "low") resolved.reasoning = "medium";
      system += `\n\n## Diese Anfrage braucht Sorgfalt\nNimm dir Zeit: erst still planen (Aufbau, alle Teile, Maße, Randfälle), dann vollständig ausarbeiten, dann im Kopf prüfen. Schicke NICHTS am Anfang der Antwort – keine Datei, kein Code-Block vor der kurzen Erklärung. Die Datei(en) kommen erst ganz am Ende, komplett und detailreich.`;
    }

    // Spar-Modus (Instant/Low): Katalog- und Datei-Blöcke weglassen -> viel kleinerer Prompt.
    system = resolved.lean
      ? `${mythosIdentity(identityOpts)}\n\n${todayBlock(true)}\n\n${system}\n\n## Antwort-Aufwand: ${resolved.effortLabel}\n${resolved.style}`
      : `${mythosIdentity(identityOpts)}\n\n${todayBlock(false)}\n\n${aboutSelf ? `${MYTHOS_CATALOG}\n\n` : ""}${need === "hard" || /datei|file|zip|download|pdf|word|excel|html/i.test(ask) ? `${MYTHOS_FILES}\n\n` : ""}${system}\n\n## Antwort-Aufwand: ${resolved.effortLabel}\n${resolved.style}${depthHint}\n\n${mythosIdentityReminder(identityOpts)}`;


    // ---- optional live web search (streamed status first) ----
    // Instant/Low suchen nie im Web -> keine Extra-Latenz.
    const prevUser = [...messages].reverse().filter((m: any) => m?.role === "user").slice(1, 2)[0];
    const prevText: string = typeof prevUser?.content === "string" ? prevUser.content.trim() : Array.isArray(prevUser?.content) ? (prevUser.content.find((p: any) => p?.type === "text")?.text || "").trim() : "";
    // Wetter: echte Daten statt Websuche (gilt auf jeder Stufe, auch Instant – der Abruf dauert nur einen Moment).
    let weatherReq: { place: string | null; hint: WeatherHint; focusDay: number } | null = null;
    if (!build && isWeatherQuestion(lastText, prevText)) {
      const hint: WeatherHint = weatherHintRaw && typeof weatherHintRaw === "object" ? {
        place: typeof weatherHintRaw.place === "string" ? weatherHintRaw.place.slice(0, 80) : undefined,
        lat: Number.isFinite(weatherHintRaw.lat) ? Number(weatherHintRaw.lat) : undefined,
        lon: Number.isFinite(weatherHintRaw.lon) ? Number(weatherHintRaw.lon) : undefined,
      } : {};
      // Ort: aus der Frage, sonst aus der Frage davor („und morgen?“), sonst Standort/letzter Ort/Wohnort.
      const place = extractPlace(lastText) ?? (prevText && isWeatherQuestion(prevText) ? extractPlace(prevText) : null);
      weatherReq = { place, hint, focusDay: focusDayOf(`${lastText}`) };
    }
    // Bau-Aufträge („Spiel mit einer Figur“) nur dann nachschlagen, wenn ausdrücklich danach gefragt wird.
    const web = weatherReq || isAutoMessage(lastText) || (need === "hard" && !wantsWebExplicitly(lastText)) ? { need: false, query: "" } : needsWeb(lastText, prevText);
    let webContext = "";
    let searchQuery = "";
    if (web.need && resolved.web !== false) {
      searchQuery = web.query;
    }

    // Instant hält den Kontext klein -> deutlich schnellere Time-to-first-token.
    const histLimit = resolved.effortLabel === "Instant" ? 4 : resolved.effortLabel === "Low" ? 8 : 40;
    const trimmed = Array.isArray(messages) ? messages.slice(-histLimit) : messages;
    // Was nicht mehr wörtlich hineinpasst, geht als kurzer Auszug mit (longMemory.ts).
    if (Array.isArray(messages) && messages.length > histLimit) {
      system += longMemoryBlock(messages.slice(0, -histLimit), lastText, voiceMode ? 800 : memoryBudget(resolved.effortLabel));
    }
    const outMessages: any[] = [{ role: "system", content: system }, ...(short ? shortHints(trimmed as any[]) : trimmed)];
    const hasVideo = outMessages.some((m: any) => Array.isArray(m?.content) && m.content.some((p: any) => p?.type === "video_url"));

    const isOpenAI = String(chatModel).startsWith("openai/");
    const body: Record<string, unknown> = {
      model: chatModel,
      messages: outMessages,
      stream: true,
    };
    if (resolved.reasoning) body.reasoning_effort = resolved.reasoning;
    // Dateien/Code/gründliche Stufen: ohne Gateway an das stärkste verfügbare Modell (siehe _shared/ai.ts).
    if (resolved.depth) body.mythos_tier = "strong";
    else if (quick || resolved.lean) body.mythos_tier = "fast";
    if (resolved.fast && isOpenAI) body.service_tier = "priority";
    if (resolved.maxOut) {
      if (isOpenAI) body.max_completion_tokens = resolved.maxOut;
      else body.max_tokens = resolved.maxOut;
    }
    if (resolved.temperature !== undefined && !isOpenAI) body.temperature = resolved.temperature;


    const startUpstream = async () => {
      const r = await aiFetch("gateway", {
        method: "POST",
        headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return r;
    };
    const finishUsage = async (c: ReadableStreamDefaultController<Uint8Array>, usage: TokenUsage | null) => {
      await recordUsage(supabase, { userId: clientUserId, taskId, source: "web", model: chatModel, usage });
      c.enqueue(sse({ mythos_usage: usage ? { input_tokens: usage.input, output_tokens: usage.output, total_tokens: usage.total, measured: true } : { measured: false }, task_id: taskId }));
    };

    /** Live-Daten (Wetter, Websuche, Videos) holen, bevor das Modell startet – Fortschritt erscheint als Arbeitsschritte. */
    const enrich = async (c: ReadableStreamDefaultController<Uint8Array>) => {
      const extra: string[] = [];
      for (const name of skillSteps) c.enqueue(sse({ tool: `Skill ${name}` }));
      if (weatherReq) {
        const { place, hint, focusDay } = weatherReq;
        const label = place || hint.place || (hint.lat !== undefined ? "deinen Standort" : placeFromMemories(memoryRows) || "");
        let w: Weather | null = null;
        if (label) {
          c.enqueue(sse({ tool: `Wetterdaten für ${label} abrufen` }));
          // Reihenfolge: genannter Ort > Standort (nur wenn freigegeben) > zuletzt gefragter Ort > Wohnort aus Erinnerungen.
          w = place ? await fetchWeather({ place }, focusDay) : null;
          if (!w && !place && hint.lat !== undefined && hint.lon !== undefined) w = await fetchWeather({ lat: hint.lat, lon: hint.lon }, focusDay);
          if (!w && !place && hint.place) w = await fetchWeather({ place: hint.place }, focusDay);
          if (!w && !place) { const home = placeFromMemories(memoryRows); if (home) w = await fetchWeather({ place: home }, focusDay); }
        }
        if (w) {
          c.enqueue(sse({ weather: w }));
          extra.push(weatherPrompt(w, !voiceMode));
        } else if (place) {
          // Ort unbekannt oder Wetterdienst weg: auf Websuche ausweichen.
          extra.push(`## Wetter\nFür „${place}“ kamen keine Wetterdaten (Ort nicht gefunden oder Wetterdienst nicht erreichbar). Sag das kurz und frag nach der genauen Stadt (ggf. mit Land), statt Werte zu erfinden.`);
          if (resolved.web !== false) searchQuery = `Wetter ${place} ${focusDay === 1 ? "morgen" : "heute"}`;
        } else {
          extra.push("## Wetter\nDer Nutzer fragt nach dem Wetter, aber es ist kein Ort bekannt. Frag in einem Satz, für welche Stadt er es wissen will (oder dass er unten den Standort freigeben kann). Nenne keine erfundenen Werte.");
        }
      }
      if (searchQuery) {
        c.enqueue(sse({ search: searchQuery }));
        try { webContext = await webResearch(searchQuery, LOVABLE_API_KEY); } catch (_e) { webContext = ""; }
        if (webContext) extra.push(`## Frische Web-Ergebnisse (gerade recherchiert)\n${webContext.slice(0, 6000)}\n\nBeantworte die Frage vor allem aus diesen Ergebnissen (sie sind neuer als dein Training) und nenne die Quellen kurz als Links. Widersprechen sie sich oder klären sie die Frage nicht, sag das ehrlich, statt zu raten.`);
      }
      if (extra.length) {
        outMessages[0] = { role: "system", content: `${system}\n\n${extra.join("\n\n")}` };
        body.messages = outMessages;
      }
      // Angehängte Videos sieht sich die KI selbst an (Bild + Ton); Fortschritt erscheint als Arbeitsschritte.
      if (hasVideo) await prepareVideos(outMessages, LOVABLE_API_KEY, (ev) => c.enqueue(sse(ev)));
    };

    // Sofort antworten und Verbindung mit Pings offen halten, während das Modell startet/nachdenkt.
    // So wartet der Browser nie auf leere Leitung, und jedes Wort erscheint, sobald es da ist.
    const enc = new TextEncoder();
    // Läuft weiter, auch wenn der Nutzer die Seite verlässt: Die Antwort wird fertig erzeugt und
    // dann direkt in den Chat gespeichert (sonst ginge die Anfrage beim Verlassen verloren).
    let gone = false, answer = "", lineBuf = "";
    const dec = new TextDecoder();
    const collect = (value: Uint8Array) => {
      lineBuf += dec.decode(value, { stream: true });
      let i;
      while ((i = lineBuf.indexOf("\n")) >= 0) {
        const line = lineBuf.slice(0, i).trim(); lineBuf = lineBuf.slice(i + 1);
        if (!line.startsWith("data:")) continue;
        try { const d = JSON.parse(line.slice(5).trim())?.choices?.[0]?.delta?.content; if (typeof d === "string") answer += d; } catch { /* DONE */ }
      }
    };
    let finishWork: () => void = () => {};
    const work = new Promise<void>((r) => { finishWork = r; });
    try { (globalThis as any).EdgeRuntime?.waitUntil?.(work); } catch { /* lokal ohne EdgeRuntime */ }
    const live = new ReadableStream({
      cancel() { gone = true; },
      async start(c0) {
        // Schreiben ins Netz darf nie das Weiterarbeiten stoppen.
        const c = { enqueue: (v: Uint8Array) => { if (!gone) try { c0.enqueue(v); } catch { gone = true; } }, close: () => { try { c0.close(); } catch { /* zu */ } } } as unknown as ReadableStreamDefaultController<Uint8Array>;
        let open = true;
        const ping = setInterval(() => { if (open) try { c.enqueue(enc.encode(": ping\n\n")); } catch { /* closed */ } }, 4000);
        c.enqueue(enc.encode(": start\n\n"));
        try {
          await enrich(c);
          const resp = await startUpstream();
          if (!resp.ok || !resp.body) {
            const t = await resp.text().catch(() => "");
            console.error("Gateway error:", resp.status, t.slice(0, 300));
            const msg = resp.status === 429 ? "⏳ Gerade sehr viele Anfragen – bitte gleich nochmal senden."
              : resp.status === 402 ? "⚠️ KI-Guthaben aufgebraucht und die Reserve hat nicht geantwortet."
              : "❌ Antwort fehlgeschlagen. Bitte nochmal versuchen.";
            if (!answer.trim()) answer = msg;
            c.enqueue(sse({ choices: [{ delta: { content: msg } }] })); c.enqueue(sseDone());
          } else {
            // Antwort weiterreichen; bricht sie mitten im Code ab (Längenlimit, offener Block), nahtlos weiterschreiben lassen.
            let r = await pipeStream(resp.body, value => { collect(value); c.enqueue(value); });
            let usage = r.usage, full = r.text;
            for (let more = 0; more < MAX_SERVER_CONTINUE && !gone && looksCut(full, r.finish); more++) {
              c.enqueue(sse({ tool: "Antwort ist lang – schreibe weiter" }));
              const cont: Record<string, unknown> = { ...body, messages: [...(body.messages as unknown[]), { role: "assistant", content: full }, { role: "user", content: CONTINUE_PROMPT }] };
              const cap = Math.max(Number(resolved.maxOut) || 0, 16000);
              if (isOpenAI) { cont.max_completion_tokens = cap; delete cont.max_tokens; } else { cont.max_tokens = cap; delete cont.max_completion_tokens; }
              const next = await aiFetch("gateway", { method: "POST", headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(cont) });
              if (!next.ok || !next.body) { await next.text().catch(() => ""); break; }
              r = await pipeStream(next.body, value => { collect(value); c.enqueue(value); }, full);
              usage = addUsage(usage, r.usage); full += r.text;
              if (!r.text.trim()) break;
            }
            await finishUsage(c, usage);
            c.enqueue(sseDone());
          }
        } catch (e) {
          console.error("stream error:", e);
          // Auch Fehler speichern, wenn der Nutzer weg ist – sonst wartet die App ewig auf „nichts“.
          if (!answer.trim()) answer = "❌ Die Antwort ist unterwegs abgebrochen. Bitte nochmal senden.";
          try { c.enqueue(sse({ choices: [{ delta: { content: "\n\n❌ Verbindung zur KI unterbrochen." } }] })); c.enqueue(sseDone()); } catch { /* closed */ }
        } finally {
          open = false; clearInterval(ping);
          try { c.close(); } catch { /* closed */ }
          // Nutzer ist weg: fertige Antwort selbst speichern, damit sie beim Zurückkommen im Chat steht.
          if (gone && conversationId && answer.trim()) {
            try {
              await supabase.from("messages").insert({ conversation_id: conversationId, role: "assistant", content: answer, metadata: { saved_by: "server", task_id: taskId } });
              await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);
            } catch (e) { console.error("save after leave:", e); }
          }
          finishWork();
        }
      },
    });
    return new Response(live, { headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
  } catch (e) {
    console.error("chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
