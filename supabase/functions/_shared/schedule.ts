// Nächster Termin einer Routine. Gerechnet wird in der Zeitzone des Nutzers, damit „7 Uhr“ auch nach der Zeitumstellung 7 Uhr bleibt.
const partsIn = (d: Date, tz: string) => {
  const p: Record<string, number> = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(d)) if (x.type !== "literal") p[x.type] = +x.value;
  return p;
};
const offset = (d: Date, tz: string) => { const p = partsIn(d, tz); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(d.getTime() / 1000) * 1000; };
const toUtc = (y: number, m: number, day: number, h: number, min: number, tz: string) => {
  const wall = Date.UTC(y, m, day, h, min);
  let t = wall - offset(new Date(wall), tz);
  t = wall - offset(new Date(t), tz);
  return new Date(t);
};
export const zone = (tz: unknown) => { try { new Intl.DateTimeFormat("en-US", { timeZone: String(tz) }); return tz ? String(tz) : "Europe/Berlin"; } catch { return "Europe/Berlin"; } };

/** Erster Termin nach `now`, passend zum Rhythmus. null = einmalige Aufgabe. */
export function nextRun(at: string | Date, recurrence: string, tzRaw: unknown, now = new Date()): Date | null {
  if (!["daily", "weekdays", "weekly", "monthly"].includes(recurrence)) return null;
  const tz = zone(tzRaw), s = partsIn(new Date(at), tz);
  for (let i = 1; i < 4000; i++) {
    let d: Date;
    if (recurrence === "monthly") {
      const last = new Date(Date.UTC(s.year, s.month - 1 + i + 1, 0)).getUTCDate(); // der 31. wird in kurzen Monaten der letzte Tag
      d = toUtc(s.year, s.month - 1 + i, Math.min(s.day, last), s.hour, s.minute, tz);
    } else {
      const plus = recurrence === "weekly" ? i * 7 : i;
      const wd = new Date(Date.UTC(s.year, s.month - 1, s.day + plus)).getUTCDay();
      if (recurrence === "weekdays" && (wd === 0 || wd === 6)) continue;
      d = toUtc(s.year, s.month - 1, s.day + plus, s.hour, s.minute, tz);
    }
    if (d > now) return d;
  }
  return null;
}
