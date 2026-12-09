// Echtes Live-Wetter für den Chat: Ort erkennen, bei Open-Meteo nachschlagen (kostenlos, ohne Schlüssel)
// und als kompakte Daten an die KI und an die Wetter-Karte im Chat geben.

export type WeatherHint = { place?: string; lat?: number; lon?: number };

export type WeatherDay = { date: string; code: number; label: string; max: number; min: number; rainChance: number | null; rainMm: number | null; windMax: number | null; uv: number | null; sunrise: string | null; sunset: string | null };
export type WeatherHour = { time: string; temp: number; code: number; rainChance: number | null; isDay: boolean };
export type Weather = {
  place: string;
  region?: string;
  country?: string;
  lat: number;
  lon: number;
  timezone: string;
  /** Ortszeit beim Abruf, z. B. "2026-12-09T14:15" */
  localTime: string;
  current: { temp: number; feels: number; humidity: number; wind: number; gusts: number | null; precip: number; code: number; label: string; isDay: boolean };
  hours: WeatherHour[];
  days: WeatherDay[];
  /** Welcher Tag gefragt war (0 = heute, 1 = morgen, …) */
  focusDay: number;
  source: "Open-Meteo";
};

const UA = { "User-Agent": "MythosAI/1.0 (weather)" };

/** WMO-Wettercodes auf Deutsch. */
export function weatherLabel(code: number): string {
  if (code === 0) return "Klar";
  if (code === 1) return "Überwiegend klar";
  if (code === 2) return "Teilweise bewölkt";
  if (code === 3) return "Bedeckt";
  if (code === 45 || code === 48) return "Nebel";
  if (code >= 51 && code <= 55) return "Nieselregen";
  if (code === 56 || code === 57) return "Gefrierender Niesel";
  if (code === 61) return "Leichter Regen";
  if (code === 63) return "Regen";
  if (code === 65) return "Starker Regen";
  if (code === 66 || code === 67) return "Gefrierender Regen";
  if (code === 71) return "Leichter Schneefall";
  if (code === 73) return "Schneefall";
  if (code === 75) return "Starker Schneefall";
  if (code === 77) return "Schneegriesel";
  if (code === 80) return "Leichte Regenschauer";
  if (code === 81) return "Regenschauer";
  if (code === 82) return "Heftige Regenschauer";
  if (code === 85 || code === 86) return "Schneeschauer";
  if (code === 95) return "Gewitter";
  if (code === 96 || code === 99) return "Gewitter mit Hagel";
  return "Wechselhaft";
}

// JavaScripts \b kennt keine Umlaute („übermorgen“, „heiß“) – darum eigene Wortgrenzen.
const words = (body: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${body})(?![\\p{L}\\p{N}])`, "iu");

// Eindeutige Wetterwörter zählen immer; mehrdeutige („Temperatur“, „Grad“, „Sturm“) nur mit Ort oder Zeitangabe.
const WEATHER_WORDS = words("wetter|wetterbericht|wettervorhersage|regnet|regnen|regen|schneit|schneien|schnee|gewitter|hagel|unwetter|bewölkt|wolkig|glatteis|regenschirm|weather|forecast|rain(?:ing)?|snow(?:ing)?");
const WEAK_WORDS = words("vorhersage|sturm|temperatur|temperaturen|grad|celsius|sonnig|sonne scheint|nebel|frost|hitze|uv[- ]?index|luftfeuchtigkeit|sunny|temperature");
const WHEN = words("heute|morgen|übermorgen|draußen|gerade|jetzt|wochenende|nachher|heute abend|today|tomorrow|outside");
const WARM_COLD = words("wie (?:warm|kalt|heiß|heiss|windig|nass)|(?:brauche|brauch|nehm|nehme) ich (?:eine?n? )?(?:jacke|regenschirm|schirm|mütze)|draußen.*(?:warm|kalt)");
const NOT_WEATHER = words("wetter-?app|wetterstation bauen|programmier\\p{L}*|code|html|javascript|python|script|api|wetter[- ]?widget|minecraft wetter|/weather clear");
const FOLLOW_UP = new RegExp(`^(?:und|wie|was|wird|ist|am|in|für|bei|übermorgen|morgen|heute)(?![\\p{L}\\p{N}])`, "iu");

/** Ist das eine Wetterfrage? Kurze Nachfragen („und morgen?“) nach einer Wetterfrage zählen mit. */
export function isWeatherQuestion(text: string, prev = ""): boolean {
  const t = text.trim();
  if (!t || t.length > 400) return false;
  if (/^\/(?:wetter|weather)\b/i.test(t)) return true;
  if (t.startsWith("/")) return false;
  if (NOT_WEATHER.test(t)) return false;
  if (WEATHER_WORDS.test(t) || WARM_COLD.test(t)) return true;
  if (WEAK_WORDS.test(t) && (WHEN.test(t) || extractPlace(t))) return true;
  // „und morgen?“, „und in Hamburg?“, „wie wird das Wochenende?“
  if (prev && t.length < 60 && FOLLOW_UP.test(t) && isWeatherQuestion(prev)) return true;
  return false;
}

const DAY_WORDS: [RegExp, number][] = [
  [words("übermorgen|day after tomorrow"), 2],
  [words("morgen|tomorrow"), 1],
  [words("heute|jetzt|gerade|today|now"), 0],
];
const WEEKDAYS = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];

/** Welcher Tag ist gemeint (0 = heute)? Wochentage relativ zum heutigen Tag, Wochenende = nächster Samstag. */
export function focusDayOf(text: string, today = new Date()): number {
  text = text.replace(/guten morgen/gi, " ");
  for (const [re, d] of DAY_WORDS) if (re.test(text)) return d;
  const t = text.toLowerCase();
  const dow = today.getDay();
  if (/\bwochenende\b|\bweekend\b/.test(t)) return dow === 6 || dow === 0 ? 0 : 6 - dow;
  for (let i = 0; i < 7; i++) {
    if (words(WEEKDAYS[i]).test(t)) return ((i - dow + 7) % 7) || 0;
  }
  return 0;
}

// Wörter, die nach „in/für/bei“ kein Ort sind.
const NOT_PLACE = /^(der|die|das|den|dem|des|ein|eine|einem|einer|meiner|meinem|meine|unserer|unserem|deiner|der nähe|nähe|zukunft|kürze|ordnung|grad|celsius|fahrenheit|stunden?|tagen?|minuten?|woche|wochen|zeit|moment|prozent|mm|km|meiner gegend|meiner stadt|hier|draußen|drinnen|summe|letzter|naher|allgemeinen|deutschland\?)$/i;
const TRAILING = /\s+(?:heute|morgen|übermorgen|jetzt|gerade|am (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|wochenende|abend|morgen|nachmittag|vormittag)|diese[nmrs]?|nächste[nmrs]?|kommende[nmrs]?|in den|im laufe|abend|abends|nachmittag|vormittag|früh|wochenende|aus|so|eigentlich|denn|aktuell|momentan|werden|wird|sein|ist|war|regnen|schneien|geben|haben|today|tomorrow|this|next|now|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b.*$/i;

function cleanPlace(raw: string): string | null {
  let p = raw.replace(TRAILING, "").replace(/[?!.,;:"„“”']+$/g, "").replace(/\s+/g, " ").trim();
  p = p.replace(/^(?:der stadt|die stadt|stadt)\s+/i, "");
  if (!p || p.length < 2 || p.length > 60 || NOT_PLACE.test(p) || /^\d+$/.test(p)) return null;
  // Orte beginnen groß (auch „St. Gallen“, „Frankfurt am Main“); kleingeschriebene Wörter sind meist keine Orte.
  if (!/^[\p{Lu}]/u.test(p)) return null;
  return p;
}

/** Ort aus der Frage lesen: „Wetter in Berlin“, „Regnet es morgen in Frankfurt am Main?“, „/wetter Paris“, „Hamburg Wetter“. */
export function extractPlace(text: string): string | null {
  const t = text.trim();
  const cmd = /^\/(?:wetter|weather)\s+(.+)$/i.exec(t);
  if (cmd) {
    const p = cmd[1].replace(TRAILING, "").replace(/[?!.]+$/, "").trim();
    return p ? p.charAt(0).toUpperCase() + p.slice(1) : null;
  }
  const preps = /\b(?:in|für|fuer|bei|um|nahe|near|at|for)\s+((?:[\p{Lu}][\p{L}\-'.]*)(?:\s+(?:am|an der|im|ob der|upon|on|de|del|la|le|sur|[\p{Lu}][\p{L}\-'.]*))*(?:\s+[\p{Lu}][\p{L}\-'.]*)?)/gu;
  let m: RegExpExecArray | null;
  while ((m = preps.exec(t)) !== null) {
    const p = cleanPlace(m[1]);
    if (!p) continue;
    // „Neustadt, Sachsen“: Region nach dem Komma hilft bei mehrdeutigen Orten.
    const region = /^,\s*([\p{Lu}][\p{L}-]+)/u.exec(t.slice(m.index + m[0].length));
    return region && p === cleanPlace(m[1].trim()) ? `${p}, ${region[1]}` : p;
  }
  // „Wetter Berlin“, „Wetter München morgen“
  const after = /\b[Ww]etter(?:vorhersage|bericht)?\s+([\p{Lu}][\p{L}\-'.]*(?:\s+[\p{Lu}][\p{L}\-'.]*)?)/u.exec(t);
  if (after) { const p = cleanPlace(after[1]); if (p) return p; }
  // „Berlin Wetter“
  const before = /^([\p{Lu}][\p{L}\-'.]*(?:\s+[\p{Lu}][\p{L}\-'.]*)?)\s+[Ww]etter\b/u.exec(t);
  if (before) { const p = cleanPlace(before[1]); if (p && !/^(Wie|Was|Das|Ist|Wird|Gibt)$/i.test(p)) return p; }
  // Am Handy oft kleingeschrieben: „wetter in chemnitz morgen?“ – nur das letzte „in/für/bei X“ einer Wetterfrage,
  // damit „in der nacht“ oder „in zukunft“ nicht als Ort gelten. Der Geocoder prüft den Namen danach ohnehin.
  if (WEATHER_WORDS.test(t) || WEAK_WORDS.test(t) || WARM_COLD.test(t)) {
    const low = /(?:^|\s)(?:in|für|fuer|bei)\s+([\p{Ll}][\p{L}\-']{2,}(?:\s+(?:am|an der|im)\s+[\p{L}][\p{L}\-']+)?)\s*(?:(?:heute|morgen|übermorgen|jetzt|gerade|am wochenende|diese woche|nächste woche|abends?|früh)\s*)*[?!.]*\s*$/iu.exec(t);
    if (low && !NOT_PLACE.test(low[1]) && !/^(?:der|die|das|den|dem|ein|eine|meiner|unserer|deiner|nähe|zukunft|kürze|woche|zeit|hier|draußen|drinnen|grad|celsius|deutschland)$/i.test(low[1].split(/\s+/)[0])) {
      const p = low[1].replace(/(^|\s|-)(\p{Ll})/gu, (_m, a: string, c: string) => a + c.toUpperCase()).replace(/ Am | An Der | Im /g, (x) => x.toLowerCase());
      return cleanPlace(p);
    }
  }
  return null;
}

/** Wohnort aus gespeicherten Erinnerungen („Wohnt in Köln“, „lebt in Wien“). */
export function placeFromMemories(memories: { content: string }[]): string | null {
  const key = /\b(?:wohnt|lebt|wohne|lebe|wohnhaft|zuhause|zu hause|kommt aus|komme aus|stammt aus|lives in|based in)\s+(?:in\s+|im\s+|aus\s+)?/i;
  for (const m of memories) {
    const text = String(m.content || "");
    const k = key.exec(text);
    if (!k) continue;
    const r = /^([\p{Lu}][\p{L}\-'.]*(?:\s+(?:am|an der|im)\s+[\p{Lu}][\p{L}\-'.]*)?)/u.exec(text.slice(k.index + k[0].length));
    if (r) { const p = cleanPlace(r[1]); if (p) return p; }
  }
  return null;
}

type Geo = { name: string; lat: number; lon: number; region?: string; country?: string; timezone?: string };

/** JSON holen; bei kurzem Netzwerkfehler oder 5xx genau einmal neu versuchen (nicht bei Zeitüberschreitung). */
async function getJson(url: string, ms: number): Promise<unknown> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
      if (r.ok) return await r.json();
      if (r.status < 500) return null;
    } catch (e) {
      if ((e as Error)?.name === "TimeoutError") return null;
    }
    await new Promise((res) => setTimeout(res, 250));
  }
  return null;
}

// Orte ändern sich nicht – pro Server-Instanz merken, spart bei jeder Nachfrage eine Anfrage.
const geoCache = new Map<string, Geo>();

async function geocode(place: string): Promise<Geo | null> {
  // Komma-Angaben („Neustadt, Sachsen“) – erst den Ort suchen, dann nach Region filtern.
  const [name, hint] = place.split(/\s*,\s*/, 2);
  const key = place.trim().toLowerCase();
  const cached = geoCache.get(key);
  if (cached) return cached;
  type Hit = { name: string; latitude: number; longitude: number; admin1?: string; admin2?: string; country?: string; country_code?: string; timezone?: string };
  const j = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=8&language=de&format=json`, 5000) as { results?: Hit[] } | null;
  const list = j?.results ?? [];
  if (!list.length) return null;
  const h = hint?.toLowerCase();
  const pick = (h && list.find((x) => [x.admin1, x.admin2, x.country, x.country_code].some((v: unknown) => String(v || "").toLowerCase().includes(h)))) || list[0];
  const geo: Geo = { name: pick.name, lat: pick.latitude, lon: pick.longitude, region: pick.admin1 || undefined, country: pick.country || undefined, timezone: pick.timezone };
  if (geoCache.size > 200) geoCache.delete(geoCache.keys().next().value as string);
  geoCache.set(key, geo);
  return geo;
}

/** Ortsname zu Koordinaten (für Standort-Freigabe im Browser). */
async function reverseName(lat: number, lon: number): Promise<string | null> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=de&lat=${lat}&lon=${lon}`, { headers: UA, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const a = (await r.json())?.address ?? {};
    return a.city || a.town || a.village || a.municipality || a.county || null;
  } catch { return null; }
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Wetter für einen Ort oder Koordinaten holen. */
export async function fetchWeather(target: { place?: string | null; lat?: number; lon?: number }, focusDay = 0): Promise<Weather | null> {
  let geo: Geo | null = null;
  if (target.place) geo = await geocode(target.place);
  if (!geo && typeof target.lat === "number" && typeof target.lon === "number" && Math.abs(target.lat) <= 90 && Math.abs(target.lon) <= 180) {
    // Koordinaten auf ~1 km runden: genau genug fürs Wetter, ohne den genauen Standort weiterzugeben.
    const lat = Math.round(target.lat * 100) / 100, lon = Math.round(target.lon * 100) / 100;
    geo = { name: (await reverseName(lat, lon)) || "Dein Standort", lat, lon };
  }
  if (!geo) return null;
  const q = new URLSearchParams({
    latitude: String(geo.lat), longitude: String(geo.lon), timezone: "auto", forecast_days: "8",
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,is_day",
    hourly: "temperature_2m,precipitation_probability,weather_code,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset",
  });
  try {
    const j = await getJson(`https://api.open-meteo.com/v1/forecast?${q}`, 7000) as Awaited<ReturnType<Response["json"]>>;
    if (!j) return null;
    const c = j.current ?? {};
    const localTime = String(c.time || "");
    const hTimes: string[] = j.hourly?.time ?? [];
    const start = Math.max(0, hTimes.findIndex((t) => t >= localTime.slice(0, 13)));
    const hours: WeatherHour[] = hTimes.slice(start, start + 24).map((t, k) => {
      const i = start + k;
      return { time: t, temp: Math.round(j.hourly.temperature_2m[i]), code: j.hourly.weather_code[i], rainChance: num(j.hourly.precipitation_probability?.[i]), isDay: j.hourly.is_day?.[i] === 1 };
    });
    const days: WeatherDay[] = (j.daily?.time ?? []).map((d: string, i: number) => ({
      date: d,
      code: j.daily.weather_code[i],
      label: weatherLabel(j.daily.weather_code[i]),
      max: Math.round(j.daily.temperature_2m_max[i]),
      min: Math.round(j.daily.temperature_2m_min[i]),
      rainChance: num(j.daily.precipitation_probability_max?.[i]),
      rainMm: num(j.daily.precipitation_sum?.[i]),
      windMax: num(j.daily.wind_speed_10m_max?.[i]) !== null ? Math.round(j.daily.wind_speed_10m_max[i]) : null,
      uv: num(j.daily.uv_index_max?.[i]),
      sunrise: j.daily.sunrise?.[i] ?? null,
      sunset: j.daily.sunset?.[i] ?? null,
    }));
    if (!days.length || typeof c.temperature_2m !== "number") return null;
    return {
      place: geo.name, region: geo.region, country: geo.country, lat: geo.lat, lon: geo.lon,
      timezone: String(j.timezone || geo.timezone || "UTC"), localTime,
      current: {
        temp: Math.round(c.temperature_2m), feels: Math.round(c.apparent_temperature ?? c.temperature_2m), humidity: Math.round(c.relative_humidity_2m ?? 0),
        wind: Math.round(c.wind_speed_10m ?? 0), gusts: num(c.wind_gusts_10m) !== null ? Math.round(c.wind_gusts_10m) : null,
        precip: c.precipitation ?? 0, code: c.weather_code ?? 0, label: weatherLabel(c.weather_code ?? 0), isDay: c.is_day === 1,
      },
      hours, days, focusDay: Math.min(Math.max(0, focusDay), days.length - 1), source: "Open-Meteo",
    };
  } catch { return null; }
}

const WD = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const dayName = (iso: string, i: number) => (i === 0 ? "Heute" : i === 1 ? "Morgen" : WD.format(new Date(`${iso}T12:00:00Z`)));

/** Kompakter Text für die KI – nur Fakten, damit sie nichts erfinden muss. */
export function weatherPrompt(w: Weather, card = true): string {
  const where = [w.place, w.region, w.country].filter(Boolean).join(", ");
  const d = w.days[w.focusDay];
  const hourly = w.hours.filter((_, i) => i % 3 === 0).slice(0, 8)
    .map((h) => `${h.time.slice(11, 16)} ${h.temp}°C ${weatherLabel(h.code)}${h.rainChance !== null ? `, Regen ${h.rainChance}%` : ""}`).join(" · ");
  const daily = w.days.slice(0, 7).map((x, i) =>
    `- ${dayName(x.date, i)} (${x.date}): ${x.label}, ${x.min}–${x.max}°C${x.rainChance !== null ? `, Regenrisiko ${x.rainChance}%` : ""}${x.rainMm ? `, ${x.rainMm} mm` : ""}${x.windMax !== null ? `, Wind bis ${x.windMax} km/h` : ""}${x.uv !== null ? `, UV ${Math.round(x.uv)}` : ""}`).join("\n");
  return `## Live-Wetter (gerade von Open-Meteo abgerufen, verbindlich)
Ort: ${where} · Ortszeit ${w.localTime.replace("T", " ")} (${w.timezone})
Jetzt: ${w.current.label}, ${w.current.temp}°C (gefühlt ${w.current.feels}°C), Luftfeuchte ${w.current.humidity}%, Wind ${w.current.wind} km/h${w.current.gusts ? ` (Böen ${w.current.gusts} km/h)` : ""}${w.current.precip ? `, Niederschlag ${w.current.precip} mm` : ""}
Nächste Stunden: ${hourly}
7 Tage:
${daily}
Gefragt ist vor allem: ${dayName(d.date, w.focusDay)}.

${card
    ? "So antwortest du: Der Nutzer sieht über deiner Antwort schon eine Wetter-Karte mit diesen Zahlen. Wiederhole deshalb nicht alle Werte, sondern fasse in 2–4 Sätzen zusammen, was für die Frage wichtig ist (z. B. ob es regnet, ob man eine Jacke oder einen Schirm braucht, wann es am schönsten wird)."
    : "So antwortest du: Fasse knapp zusammen, was für die Frage wichtig ist (Temperatur, Regen, Wind, ob man eine Jacke oder einen Schirm braucht)."} Nenne nur Werte aus diesem Block, erfinde keine. Ist der Ort mehrdeutig, sag kurz, welchen du genommen hast. Quelle: Open-Meteo.`;
}
