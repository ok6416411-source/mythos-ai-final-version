// Privater Eingang für veröffentlichte Seiten (/build/<name>): Bestellungen, Termine, Anfragen aus Formularen.
// Besucher können nur senden, lesen kann nur das Konto, dem die Seite gehört. Belegte Zeiten sind öffentlich, aber
// ohne Namen oder Angaben. Je Eintrag eine Datei: Zwei Besucher gleichzeitig überschreiben sich nie.
type Listing = { name: string }[];
/** Nur das, was hier gebraucht wird (Supabase Storage-Bucket oder Nachbau im Test). */
export type Bucket = {
  list(path: string, o?: { limit?: number; sortBy?: { column: string; order: string } }): Promise<{ data: Listing | null; error: { message: string } | null }>;
  download(path: string): Promise<{ data: { text(): Promise<string> } | null; error: unknown }>;
  upload(path: string, body: Blob, o: { upsert: boolean; contentType: string }): Promise<{ error: { message: string } | null }>;
  remove(paths: string[]): Promise<{ error: { message: string } | null }>;
};
export type Entry = { id: string; kind: string; value: Record<string, unknown>; done: boolean; created_at: string; busy?: string };
export type Reply = { status: number; body: Record<string, unknown> };
const KINDS = ["orders", "bookings", "forms"], MAX_OPEN = 1000, MAX_BYTES = 16_000;
const dir = (slug: string, owner: string) => `app-inbox/${slug}/${owner}`, busyDir = (slug: string, owner: string) => `app-busy/${slug}/${owner}`;
const no = (error: string, status = 400): Reply => ({ status, body: { error } });
const json = (v: unknown) => new Blob([JSON.stringify(v)], { type: "application/json" });
const plain = (v: unknown) => String(v ?? "").normalize("NFKD").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 40);

/** 2026-12-30_600_45_anna_0.json → { day, from, len, staff }. Der Name der Person mit Termin steht nie darin. */
async function busyOf(b: Bucket, slug: string, owner: string) {
  const { data } = await b.list(busyDir(slug, owner), { limit: 1000, sortBy: { column: "name", order: "desc" } });
  return (data || []).map((f) => /^(\d{4}-\d\d-\d\d)_(\d+)_(\d+)_(.*)_(\d+)\.json$/.exec(f.name)).filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ file: m[0], day: m[1], from: +m[2], len: +m[3], key: m[4], n: +m[5] }));
}

/** Besucher sendet etwas. staffKeys bleiben lesbar, damit der Kalender die richtige Person sperrt. */
export async function addEntry(b: Bucket, slug: string, owner: string, kind: unknown, value: unknown): Promise<Reply> {
  const k = String(kind || "");
  if (!KINDS.includes(k)) return no("Unbekannte Art");
  if (!value || typeof value !== "object" || Array.isArray(value)) return no("Keine Angaben");
  if (JSON.stringify(value).length > MAX_BYTES) return no("Zu viele Angaben (höchstens 16 KB)", 413);
  const v = value as Record<string, unknown>, now = Date.now();
  const { data: have } = await b.list(dir(slug, owner), { limit: MAX_OPEN });
  if ((have || []).length >= MAX_OPEN) return no("Der Eingang dieser Seite ist voll. Bitte melde dich direkt beim Betreiber.", 413);
  let busy = "";
  if (k === "bookings") {
    const day = String(v.day || ""), from = Math.round(Number(v.from)), len = Math.max(1, Math.min(1440, Math.round(Number(v.len) || 30)));
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !(from >= 0 && from < 1440)) return no("Der Termin ist ungültig");
    if (Date.parse(day) < now - 2 * 864e5 || Date.parse(day) > now + 800 * 864e5) return no("Der Tag liegt zu weit weg");
    const cap = Math.max(1, Math.min(50, Math.round(Number(v.cap) || 1))), key = plain(v.staff);
    const clash = (await busyOf(b, slug, owner)).filter((x) => x.day === day && (!key || !x.key || x.key === key) && x.from < from + len && x.from + x.len > from);
    if (clash.length >= cap) return no("Diese Zeit wurde gerade vergeben. Bitte wähle eine andere.", 409);
    // Exakt gleichzeitig: Die Datei gibt es nur einmal, der Zweite bekommt den nächsten Platz oder eine klare Absage.
    for (let n = 0; n < cap && !busy; n++) {
      const file = `${day}_${from}_${len}_${key}_${n}.json`;
      const { error } = await b.upload(`${busyDir(slug, owner)}/${file}`, json({}), { upsert: false, contentType: "application/json" });
      if (!error) busy = file; else if (!/exist|duplicate/i.test(error.message)) return no("Senden hat nicht geklappt", 502);
    }
    if (!busy) return no("Diese Zeit wurde gerade vergeben. Bitte wähle eine andere.", 409);
  }
  const id = `${now.toString(36)}-${crypto.randomUUID()}`;
  const entry: Entry = { id, kind: k, value: v, done: false, created_at: new Date(now).toISOString(), ...(busy ? { busy } : {}) };
  const { error } = await b.upload(`${dir(slug, owner)}/${id}.json`, json(entry), { upsert: false, contentType: "application/json" });
  if (error) { if (busy) await b.remove([`${busyDir(slug, owner)}/${busy}`]); return no("Senden hat nicht geklappt", 502); }
  return { status: 200, body: { ok: true, id } };
}

/** Eingang für den Besitzer, neueste zuerst. */
export async function listEntries(b: Bucket, slug: string, owner: string): Promise<Reply> {
  const { data, error } = await b.list(dir(slug, owner), { limit: 300, sortBy: { column: "name", order: "desc" } });
  if (error) return no("Der Eingang ist gerade nicht erreichbar", 502);
  const names = (data || []).filter((f) => f.name.endsWith(".json")).map((f) => f.name), items: Entry[] = [];
  for (let i = 0; i < names.length; i += 25) {
    const part = await Promise.all(names.slice(i, i + 25).map(async (n) => {
      const r = await b.download(`${dir(slug, owner)}/${n}`); if (r.error || !r.data) return null;
      try { return JSON.parse(await r.data.text()) as Entry; } catch { return null; }
    }));
    items.push(...part.filter((x): x is Entry => !!x));
  }
  return { status: 200, body: { items: items.map(({ busy: _b, ...x }) => x) } };
}

/** Erledigt setzen oder löschen (done = null). Ein gelöschter Termin gibt die Zeit wieder frei. */
export async function markEntry(b: Bucket, slug: string, owner: string, id: unknown, done: unknown): Promise<Reply> {
  const key = String(id || "");
  if (!/^[a-z0-9]{1,12}-[0-9a-f-]{36}$/.test(key)) return no("Unbekannter Eintrag");
  const path = `${dir(slug, owner)}/${key}.json`, r = await b.download(path);
  if (r.error || !r.data) return no("Diesen Eintrag gibt es nicht mehr", 404);
  const e = JSON.parse(await r.data.text()) as Entry;
  if (done === null || done === undefined) {
    const { error } = await b.remove([path, ...(e.busy ? [`${busyDir(slug, owner)}/${e.busy}`] : [])]);
    return error ? no("Löschen hat nicht geklappt", 502) : { status: 200, body: { ok: true } };
  }
  const { error } = await b.upload(path, json({ ...e, done: !!done }), { upsert: true, contentType: "application/json" });
  return error ? no("Speichern hat nicht geklappt", 502) : { status: 200, body: { ok: true } };
}

/** Belegte Zeiten für den Kalender: Tag, Beginn, Dauer und Kürzel der Mitarbeiter, sonst nichts. */
export async function busyTimes(b: Bucket, slug: string, owner: string): Promise<Reply> {
  const from = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  return { status: 200, body: { items: (await busyOf(b, slug, owner)).filter((x) => x.day >= from).map(({ day, from, len, key }) => ({ day, from, len, staff: key })) } };
}

/** Alles einer Seite löschen (beim Zurückziehen). */
export async function dropInbox(b: Bucket, slug: string, owner: string) {
  for (const d of [dir(slug, owner), busyDir(slug, owner)]) for (let i = 0; i < 5; i++) {
    const { data } = await b.list(d, { limit: 1000 }); if (!data?.length) break;
    await b.remove(data.map((f) => `${d}/${f.name}`));
  }
}

/** Bremse gegen Massen-Einsendungen: höchstens 12 pro Minute und Absender (je Server-Instanz). */
const seen = new Map<string, number[]>();
export function tooFast(who: string, now = Date.now()): boolean {
  const l = (seen.get(who) || []).filter((t) => now - t < 60_000); l.push(now); seen.set(who, l);
  if (seen.size > 5000) seen.clear();
  return l.length > 12;
}
