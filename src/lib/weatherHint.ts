// Hilfen für Wetterfragen im Chat: zuletzt gefragten Ort merken und – nur wenn schon freigegeben –
// den ungefähren Standort mitschicken. Die Erkennung ist dieselbe wie auf dem Server.
import { isWeatherQuestion, type WeatherHint } from "../../supabase/functions/_shared/weather";

const KEY = "mythos.weatherPlace";

export { isWeatherQuestion };

export function rememberWeatherPlace(place: string) {
  try { if (place && place !== "Dein Standort") localStorage.setItem(KEY, place.slice(0, 80)); } catch { /* privat */ }
}

const round = (n: number) => Math.round(n * 100) / 100; // ~1 km genau, mehr braucht das Wetter nicht

function position(timeout = 6000): Promise<GeolocationPosition | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { maximumAge: 30 * 60_000, timeout, enableHighAccuracy: false });
  });
}

/** Für Wetterfragen: Ort-Hinweise für den Server. Fragt nie selbst nach dem Standort. */
export async function weatherHint(text: string, prev = ""): Promise<WeatherHint | undefined> {
  if (!isWeatherQuestion(text, prev)) return undefined;
  const hint: WeatherHint = {};
  try { hint.place = localStorage.getItem(KEY) || undefined; } catch { /* privat */ }
  try {
    const st = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
    if (st?.state === "granted") {
      const pos = await position(4000);
      if (pos) { hint.lat = round(pos.coords.latitude); hint.lon = round(pos.coords.longitude); }
    }
  } catch { /* Browser ohne Permissions-API */ }
  return hint;
}

/** Standort aktiv freigeben lassen (Klick im Menü). true = freigegeben. */
export async function requestWeatherLocation(): Promise<boolean> {
  return !!(await position(10000));
}

/** Gemerkter Wetter-Ort (für die Einstellungen). */
export function getWeatherPlace(): string {
  try { return localStorage.getItem(KEY) || ""; } catch { return ""; }
}

/** Wetter-Ort festlegen; leer = vergessen. */
export function setWeatherPlace(place: string) {
  try {
    const p = place.trim().slice(0, 80);
    if (p) localStorage.setItem(KEY, p); else localStorage.removeItem(KEY);
  } catch { /* privat */ }
}
