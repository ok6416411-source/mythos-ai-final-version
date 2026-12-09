import { describe, it, expect, afterEach, vi } from "vitest";
import { fetchWeather } from "../../supabase/functions/_shared/weather";

// Server-Code (Deno) mit gestubtem fetch. jsdom kennt AbortSignal.timeout nicht – hier nachrüsten.
if (typeof AbortSignal.timeout !== "function") {
  (AbortSignal as unknown as { timeout: (ms: number) => AbortSignal }).timeout = () => new AbortController().signal;
}

describe("Wetterabruf (Server)", () => {
  const forecast = {
    current: { time: "2026-12-09T12:00", temperature_2m: 4, apparent_temperature: 1, relative_humidity_2m: 80, precipitation: 0, weather_code: 3, wind_speed_10m: 10, wind_gusts_10m: 20, is_day: 1 },
    hourly: { time: ["2026-12-09T12:00"], temperature_2m: [4], precipitation_probability: [10], weather_code: [3], is_day: [1] },
    daily: { time: ["2026-12-09"], weather_code: [3], temperature_2m_max: [6], temperature_2m_min: [1], precipitation_probability_max: [20], precipitation_sum: [0], wind_speed_10m_max: [15], uv_index_max: [1], sunrise: ["2026-12-09T08:10"], sunset: ["2026-12-09T16:20"] },
  };
  afterEach(() => { vi.unstubAllGlobals(); });

  it("versucht es nach einem Netzfehler einmal neu und merkt sich den Ort", async () => {
    const calls: string[] = [];
    let fail = true;
    vi.stubGlobal("fetch", vi.fn(async (input: string) => {
      const geo = String(input).includes("geocoding");
      calls.push(geo ? "geo" : "fc");
      if (geo && fail) { fail = false; throw new TypeError("connection reset"); }
      return new Response(JSON.stringify(geo ? { results: [{ name: "Lübeck", latitude: 53.87, longitude: 10.69, admin1: "Schleswig-Holstein", country: "Deutschland" }] } : forecast));
    }));
    const w = await fetchWeather({ place: "Lübeck" });
    expect(w?.place).toBe("Lübeck");
    expect(w?.current.temp).toBe(4);
    expect(calls).toEqual(["geo", "geo", "fc"]);
    calls.length = 0;
    await fetchWeather({ place: "lübeck" });
    expect(calls).toEqual(["fc"]);
  });

  it("liefert null statt zu raten, wenn der Dienst ablehnt", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
    expect(await fetchWeather({ place: "Atlantis" })).toBeNull();
  });
});
