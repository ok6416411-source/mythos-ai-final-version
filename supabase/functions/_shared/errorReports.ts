// Fehlerberichte: säubern (nichts Persönliches) und gleiche Fehler zusammenzählen.
export type ErrorReport = { client: string; version: string; route: string; message: string; stack: string };
export type ErrorEntry = ErrorReport & { id: string; count: number; first: string; last: string };
const CLIENTS = new Set(["web", "code", "ios", "cli"]);
const MAX = 200;

/** E-Mails, Schlüssel, IDs und Adress-Parameter entfernen. */
export const scrub = (t: unknown, max: number) => String(t ?? "")
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[E-Mail]")
  .replace(/\b(Bearer\s+)?(sk-|sbp_|sb_|nvapi-|AIza|gh[pousr]_|eyJ)[\w.\-]{8,}/g, "[Schlüssel]")
  .replace(/(https?:\/\/[^\s?#"')]+)[?#][^\s"')]*/g, "$1")
  .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}\b/gi, "[ID]")
  .replace(/([A-Z]:\\Users\\|\/Users\/|\/home\/)[^\\/\s]+/g, "$1…")
  .slice(0, max);

export function cleanReport(b: any): ErrorReport | null {
  const message = scrub(b?.message, 300).trim();
  if (!message) return null;
  return {
    client: CLIENTS.has(b?.client) ? b.client : "web",
    version: scrub(b?.version, 30), route: scrub(b?.route, 80).replace(/[?#].*$/, ""),
    message, stack: scrub(b?.stack, 1500),
  };
}

export function addReport(list: ErrorEntry[], id: string, e: ErrorReport, now: string): ErrorEntry[] {
  const old = list.find((x) => x.id === id);
  const entry: ErrorEntry = old ? { ...old, ...e, count: old.count + 1, last: now } : { ...e, id, count: 1, first: now, last: now };
  return [entry, ...list.filter((x) => x.id !== id)].slice(0, MAX);
}
