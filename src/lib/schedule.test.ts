import { expect, it } from "vitest";
import { nextRun } from "../../supabase/functions/_shared/schedule";
const iso = (a: string, r: string, now: string, tz = "Europe/Berlin") => nextRun(a, r, tz, new Date(now))?.toISOString() ?? null;
it("nächster Termin einer Routine", () => {
  expect(iso("2026-12-30T07:00:00Z", "daily", "2026-12-30T07:02:00Z")).toBe("2026-12-31T07:00:00.000Z");
  expect(iso("2026-03-28T07:00:00Z", "daily", "2026-03-28T07:02:00Z")).toBe("2026-03-29T06:00:00.000Z"); // Sommerzeit: weiter 8 Uhr
  expect(iso("2027-01-01T07:00:00Z", "weekdays", "2027-01-01T07:02:00Z")).toBe("2027-01-04T07:00:00.000Z"); // Freitag → Montag
  expect(iso("2026-12-30T07:00:00Z", "weekly", "2027-01-10T00:00:00Z")).toBe("2027-01-13T07:00:00.000Z"); // Verpasstes wird übersprungen
  expect(iso("2027-01-31T07:00:00Z", "monthly", "2027-01-31T07:02:00Z")).toBe("2027-02-28T07:00:00.000Z");
  expect(iso("2026-12-30T07:00:00Z", "once", "2026-12-30T07:02:00Z")).toBeNull();
  expect(iso("2026-12-30T07:00:00Z", "daily", "2026-12-30T07:02:00Z", "Quatsch")).toBe("2026-12-31T07:00:00.000Z");
});
