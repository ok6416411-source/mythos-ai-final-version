// Wetter im Chat: Erkennung der Frage, Ort und Tag, plus die Wetter-Karte.
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { extractPlace, focusDayOf, isWeatherQuestion, placeFromMemories, weatherLabel, type Weather } from "../../supabase/functions/_shared/weather";
import WeatherCard from "@/components/chat/WeatherCard";

describe("Wetterfragen erkennen", () => {
  it("erkennt echte Wetterfragen", () => {
    for (const q of ["Wie wird das Wetter morgen in Berlin?", "Regnet es heute?", "/wetter Paris", "Brauche ich heute einen Regenschirm?", "Wie warm wird es am Samstag in Wien", "Wie viel Grad hat es draußen?", "Temperatur in Rom", "Wie heiß wird es übermorgen?"]) {
      expect(isWeatherQuestion(q), q).toBe(true);
    }
  });
  it("lässt andere Fragen in Ruhe", () => {
    for (const q of ["Schreib mir eine Wetter-App in HTML", "Erklär mir den Regenwald", "Was ist die Temperatur der Sonne?", "Wie viel Grad hat ein rechter Winkel?", "Sturm und Drang Epoche erklären"]) {
      expect(isWeatherQuestion(q), q).toBe(false);
    }
  });
  it("versteht kurze Nachfragen", () => {
    expect(isWeatherQuestion("und morgen?", "Wie ist das Wetter in Köln?")).toBe(true);
    expect(isWeatherQuestion("und morgen?", "Erzähl einen Witz")).toBe(false);
  });
});

describe("Ort und Tag", () => {
  it("liest den Ort", () => {
    expect(extractPlace("Regnet es heute in Frankfurt am Main?")).toBe("Frankfurt am Main");
    expect(extractPlace("Wetter München")).toBe("München");
    expect(extractPlace("Hamburg Wetter")).toBe("Hamburg");
    expect(extractPlace("/wetter paris")).toBe("Paris");
    expect(extractPlace("wie wird das wetter in chemnitz morgen?")).toBe("Chemnitz");
    expect(extractPlace("regnet es heute in frankfurt am main")).toBe("Frankfurt am Main");
    expect(extractPlace("wie wird das wetter in der nacht")).toBe(null);
    expect(extractPlace("wird es in zukunft wärmer")).toBe(null);
    expect(extractPlace("Wird es am Wochenende in St. Gallen schneien?")).toBe("St. Gallen");
    expect(extractPlace("Wetter für Neustadt, Sachsen")).toBe("Neustadt, Sachsen");
    expect(extractPlace("wie ist das wetter?")).toBeNull();
    expect(extractPlace("Wetter in der Nähe")).toBeNull();
  });
  it("liest den Tag", () => {
    const wednesday = new Date("2026-12-09T12:00:00Z");
    expect(focusDayOf("heute", wednesday)).toBe(0);
    expect(focusDayOf("morgen", wednesday)).toBe(1);
    expect(focusDayOf("übermorgen", wednesday)).toBe(2);
    expect(focusDayOf("am Samstag", wednesday)).toBe(3);
    expect(focusDayOf("am Wochenende", wednesday)).toBe(3);
    expect(focusDayOf("Guten Morgen! Wie ist das Wetter?", wednesday)).toBe(0);
  });
  it("findet den Wohnort in Erinnerungen", () => {
    expect(placeFromMemories([{ content: "Mag Pizza" }, { content: "Wohnt in Köln" }])).toBe("Köln");
    expect(placeFromMemories([{ content: "Spielt gern Minecraft" }])).toBeNull();
  });
  it("übersetzt Wettercodes", () => {
    expect(weatherLabel(0)).toBe("Klar");
    expect(weatherLabel(63)).toBe("Regen");
    expect(weatherLabel(95)).toBe("Gewitter");
  });
});

describe("Wetter-Karte", () => {
  const days = Array.from({ length: 7 }, (_, i) => ({
    date: `2026-12-${String(9 + i).padStart(2, "0")}`, code: i === 1 ? 61 : 3, label: i === 1 ? "Leichter Regen" : "Bedeckt",
    max: 5 + i, min: i, rainChance: i === 1 ? 80 : 10, rainMm: i === 1 ? 4 : 0, windMax: 12, uv: 1, sunrise: "2026-12-09T08:10", sunset: "2026-12-09T16:25",
  }));
  const data: Weather = {
    place: "Berlin", region: "Berlin", country: "Deutschland", lat: 52.52, lon: 13.41, timezone: "Europe/Berlin", localTime: "2026-12-09T12:15",
    current: { temp: 3, feels: -1, humidity: 88, wind: 14, gusts: 30, precip: 0, code: 3, label: "Bedeckt", isDay: true },
    hours: Array.from({ length: 24 }, (_, i) => ({ time: `2026-12-09T${String((12 + i) % 24).padStart(2, "0")}:00`, temp: 3, code: 3, rainChance: 20, isDay: true })),
    days, focusDay: 1, source: "Open-Meteo",
  };

  it("zeigt Ort, aktuelle Werte und 7 Tage", () => {
    render(<WeatherCard data={data} />);
    expect(screen.getByLabelText("Wetter für Berlin")).toBeTruthy();
    expect(screen.getByText("Bedeckt")).toBeTruthy();
    expect(screen.getByText(/Gefühlt -1°/)).toBeTruthy();
    expect(screen.getByText("Morgen")).toBeTruthy();
    expect(screen.getAllByRole("listitem").length).toBe(24 + 7);
    expect(screen.getByText("Open-Meteo")).toBeTruthy();
  });
});
