// Kleine Internet-Recherche für Server-Funktionen: suchen (DuckDuckGo, Google News, Tagesschau, Wikipedia) und Seiten als Text lesen.
export type WebHit = { url: string; title: string; snippet: string };

const UA = { "User-Agent": "Mozilla/5.0 (compatible; MythosAI/1.0)", "Accept-Language": "de,en;q=0.8" };
const decode = (s: string) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** Nur öffentliche Web-Adressen – keine internen Netze. */
export function safeUrl(u: string): string | null {
  try {
    const url = new URL(u);
    if (!/^https?:$/.test(url.protocol)) return null;
    const h = url.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h.includes(":") ) return null;
    return url.toString();
  } catch { return null; }
}

const plain = (s: string) => decode(decode(s).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const load = async (url: string, ms: number) => { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(String(r.status)); return await r.text(); };

/** Schlanke Suchseite: die große antwortet Servern oft gar nicht mehr. */
export function parseLite(html: string, max = 5): WebHit[] {
  const out: WebHit[] = [];
  for (const part of html.split(/(?=<a\b[^>]*class=['"]result-link['"])/).slice(1)) {
    const a = /^<a\b([^>]*)>([\s\S]*?)<\/a>/.exec(part), href = a && /href=["']([^"']+)["']/.exec(a[1])?.[1];
    if (!a || !href) continue;
    let url = decode(href);
    if (/\/y\.js\?|ad_domain=/.test(url)) continue; // Werbung
    const uddg = /[?&]uddg=([^&]+)/.exec(url);           // DuckDuckGo leitet über eine eigene Adresse um
    if (uddg) url = decodeURIComponent(uddg[1]);
    if (url.startsWith("//")) url = "https:" + url;
    const ok = safeUrl(url); if (!ok || out.some((h) => h.url === ok)) continue;
    out.push({ url: ok, title: plain(a[2]), snippet: plain(/class=['"]result-snippet['"][^>]*>([\s\S]*?)<\/td>/.exec(part)?.[1] || "") });
    if (out.length >= max) break;
  }
  return out;
}
/** Nachrichten-Feed (RSS): Titel, Adresse, Zeit. */
export function parseFeed(xml: string, max = 6, source = ""): WebHit[] {
  const out: WebHit[] = [], get = (t: string, k: string) => (new RegExp(`<${k}\\b[^>]*>([\\s\\S]*?)</${k}>`).exec(t)?.[1] || "").replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, "");
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/g)) {
    const url = safeUrl(decode(get(m[1], "link")).trim()), title = plain(get(m[1], "title")); if (!url || !title) continue;
    const when = new Date(get(m[1], "pubDate")), text = source ? plain(get(m[1], "description")).slice(0, 300) : "";
    out.push({ url, title: source && !title.includes(source) ? `${title} – ${source}` : title, snippet: (isNaN(+when) ? "" : when.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" }) + " Uhr. ") + text });
    if (out.length >= max) break;
  }
  return out;
}
const NEWSY = /nachricht|\bnews\b|schlagzeil|headline|aktuell|\bheute\b|gestern|\btoday\b|latest|neuigkeit|ergebnis|spieltag|bundesliga|börse|aktie/i;
/** Fragt jemand nur nach „den Nachrichten“, zählen die Schlagzeilen des Tages statt einer Wortsuche. */
const JUST_NEWS = (q: string) => !q.toLowerCase().replace(/\b(?:ein|eine|zwei|drei|vier|fünf|zehn|three|five|ten|satz|sätzen?|je|kurz|mit|quellen?|die|der|des|das|den|aus|in|und|von|vom|für|am|zu|mit|the|of|in|and|top|wichtigsten?|wichtige|aktuellen?|aktuelle|neuesten?|neueste|letzten?|heutigen?|heute|gestern|tages|tag|tagesschau|nachrichten?|news|schlagzeilen?|headlines?|meldungen|überblick|zusammenfassung|deutschland|deutsche|germany|german|today|latest|welt|weltweit|politik|top|themen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|morgen|abend|uhr|januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|\d+)\b/g, " ").replace(/[^\p{L}]/gu, "");

export async function webSearch(query: string, max = 5): Promise<WebHit[]> {
  const q = encodeURIComponent(query), de = !/^[\x20-\x7e]*\b(?:the|today|latest|best|how|what|in|of)\b[\x20-\x7e]*$/i.test(query) || /\b(?:der|die|das|und|heute)\b/i.test(query);
  const edition = de ? "hl=de&gl=DE&ceid=DE:de" : "hl=en-US&gl=US&ceid=US:en", none = () => [] as WebHit[];
  const headlines = async () => {
    const [own, all] = await Promise.all([
      de ? load("https://www.tagesschau.de/index~rss2.xml", 7000).then((x) => parseFeed(x, max, "tagesschau.de")).catch(none) : Promise.resolve(none()),
      load(`https://news.google.com/rss?${edition}`, 7000).then((x) => parseFeed(x, max)).catch(none)]);
    return [...own, ...all].slice(0, max + 3);
  };
  if (NEWSY.test(query) && JUST_NEWS(query)) { const top = await headlines(); if (top.length) return top; }
  const [lite, news] = await Promise.all([
    load(`https://lite.duckduckgo.com/lite/?q=${q}`, 7000).then((x) => parseLite(x, max)).catch(none),
    NEWSY.test(query) ? load(`https://news.google.com/rss/search?q=${q}+when:7d&${edition}`, 7000).then((x) => parseFeed(x, 4)).catch(none) : Promise.resolve(none())]);
  console.log("webSearch", lite.length, news.length); // nur Zahlen, nie die Frage
  const hits = [...lite, ...news]; if (hits.length) return hits.slice(0, max + 3);
  // Ein Lexikon kennt keine Nachrichten: Hier lieber die Schlagzeilen des Tages oder ehrlich nichts.
  if (/nachricht|\bnews\b|schlagzeil|headline/i.test(query)) return await headlines();
  try {
    const lang = de ? "de" : "en", j = JSON.parse(await load(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=${max}&srsearch=${q}`, 7000));
    return (j?.query?.search ?? []).map((w: { title: string; snippet: string }) => ({ url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(w.title.replace(/ /g, "_"))}`, title: w.title, snippet: plain(w.snippet) }));
  } catch { return []; }
}

/** Seite laden und als reinen Text zurückgeben (plus gefundene Bild-Adressen, falls gewünscht). */
export async function readPage(url: string, maxChars = 6000): Promise<{ url: string; title: string; text: string; images: string[] } | null> {
  const ok = safeUrl(url); if (!ok) return null;
  try {
    const r = await fetch(ok, { headers: UA, signal: AbortSignal.timeout(12000), redirect: "follow" });
    if (!r.ok || !/html|text|json|xml/i.test(r.headers.get("content-type") || "html")) return null;
    const html = (await r.text()).slice(0, 600_000);
    const title = decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || "").replace(/\s+/g, " ")).trim().slice(0, 140);
    const images: string[] = [];
    for (const m of html.matchAll(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']|<img[^>]+src=["']([^"']+\.(?:jpe?g|png|webp)[^"']*)["']/gi)) {
      try { const u = safeUrl(new URL(decode(m[1] || m[2]), ok).toString()); if (u && !images.includes(u) && images.length < 8) images.push(u); } catch { /* egal */ }
    }
    const text = decode(html.replace(/<(script|style|noscript|svg|nav|footer)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    return { url: ok, title, text: text.slice(0, maxChars), images };
  } catch { return null; }
}

export type Media = { type: "image" | "video"; url: string; title: string; width?: number; height?: number; thumb?: string; source: string; page?: string };

/** Freie Fotos/Videos zum Thema von Wikimedia Commons (kein Schlüssel nötig). Suchbegriffe am besten englisch. */
export async function commonsMedia(query: string, type: "image" | "video", max = 6): Promise<Media[]> {
  try {
    const q = `${query} filetype:${type === "video" ? "video" : "bitmap"}`;
    const api = "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=" + (max * 3) +
      "&gsrsearch=" + encodeURIComponent(q) + "&prop=imageinfo|videoinfo&iiprop=url|mime|size&iiurlwidth=1280&viprop=url|mime|size|derivatives";
    const r = await fetch(api, { headers: UA, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return [];
    const pages = Object.values(((await r.json())?.query?.pages ?? {}) as Record<string, any>).sort((a: any, b: any) => (a.index ?? 0) - (b.index ?? 0));
    const out: Media[] = [];
    for (const p of pages) {
      const title = String(p.title || "").replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ");
      if (type === "video") {
        const v = p.videoinfo?.[0]; if (!v) continue;
        // Kleinere, überall abspielbare Fassung bevorzugen (720p/480p), nicht das riesige Original.
        const ders = (v.derivatives || []).filter((d: any) => /video\/(webm|mp4)/.test(String(d.type || "")) && d.src);
        const pick = ders.find((d: any) => /720p/.test(d.src)) || ders.find((d: any) => /480p/.test(d.src)) || ders[0];
        const url = pick?.src || v.url;
        // Keine langen Filme, keine historischen Stummfilme, nichts Winziges – gesucht sind kurze, ansehnliche Clips.
        if (!url || !v.duration || v.duration < 3 || v.duration > 180 || (v.width || 0) < 640 || /\((18|19)\d\d\)/.test(String(p.title))) continue;
        out.push({ type, url: url.startsWith("//") ? "https:" + url : url, title, width: v.width, height: v.height, thumb: v.thumburl, source: "Wikimedia Commons", page: v.descriptionurl });
      } else {
        const i = p.imageinfo?.[0]; if (!i || !/image\/(jpeg|png|webp)/.test(i.mime || "") || (i.width || 0) < 600) continue;
        out.push({ type, url: i.thumburl || i.url, title, width: i.thumbwidth || i.width, height: i.thumbheight || i.height, thumb: i.thumburl, source: "Wikimedia Commons", page: i.descriptionurl });
      }
      if (out.length >= max) break;
    }
    return out;
  } catch { return []; }
}

/** Stock-Fotos/-Videos von Pexels (nur wenn ein PEXELS_API_KEY hinterlegt ist; liefert MP4, läuft überall). */
export async function pexelsMedia(query: string, type: "image" | "video", key: string, max = 6): Promise<Media[]> {
  try {
    const url = type === "video" ? `https://api.pexels.com/videos/search?per_page=${max}&orientation=landscape&query=${encodeURIComponent(query)}` : `https://api.pexels.com/v1/search?per_page=${max}&query=${encodeURIComponent(query)}`;
    const r = await fetch(url, { headers: { Authorization: key }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) return [];
    const j = await r.json();
    if (type === "video") return (j.videos || []).map((v: any) => {
      const f = (v.video_files || []).filter((x: any) => x.file_type === "video/mp4").sort((a: any, b: any) => Math.abs((a.height || 0) - 720) - Math.abs((b.height || 0) - 720))[0];
      return f ? { type, url: f.link, title: String(v.url || "").split("/").filter(Boolean).pop()?.replace(/-\d+$/, "").replace(/-/g, " ") || query, width: f.width, height: f.height, thumb: v.image, source: "Pexels", page: v.url } : null;
    }).filter(Boolean) as Media[];
    return (j.photos || []).map((p: any) => ({ type, url: p.src?.large2x || p.src?.large, title: p.alt || query, width: p.width, height: p.height, thumb: p.src?.medium, source: "Pexels", page: p.url }));
  } catch { return []; }
}
