// Privater Eingang veröffentlichter Seiten: Buchungen ohne Doppelbelegung, nur der richtige Ordner, Löschen gibt frei.
import { describe, expect, it } from "vitest";
import { addEntry, busyTimes, dropInbox, listEntries, markEntry, tooFast, type Bucket } from "../../supabase/functions/_shared/inbox";

function fake(): Bucket & { files: Map<string, string> } {
  const files = new Map<string, string>();
  return {
    files,
    list: async (p, o) => { let l = [...files.keys()].filter((k) => k.startsWith(p + "/")).map((k) => ({ name: k.slice(p.length + 1) })).sort((a, b) => a.name.localeCompare(b.name)); if (o?.sortBy?.order === "desc") l = l.reverse(); return { data: l.slice(0, o?.limit ?? 100), error: null }; },
    download: async (p) => files.has(p) ? { data: { text: async () => files.get(p)! }, error: null } : { data: null, error: { message: "not found" } },
    upload: async (p, b, o) => { const t = await new Promise<string>((r) => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.readAsText(b); }); if (files.has(p) && !o.upsert) return { error: { message: "The resource already exists" } }; files.set(p, t); return { error: null }; },
    remove: async (l) => { l.forEach((p) => files.delete(p)); return { error: null }; },
  };
}
const day = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
const termin = (from: number, more = {}) => ({ day, from, len: 45, staff: "Jörg", service: "Schnitt", customer: { name: "Kim", telefon: "0" }, ...more });

describe("Eingang", () => {
  it("nimmt eine Buchung nur einmal an, auch exakt gleichzeitig", async () => {
    const b = fake(), r = await Promise.all([1, 2, 3].map(() => addEntry(b, "salon", "o1", "bookings", termin(600))));
    expect(r.map((x) => x.status).sort()).toEqual([200, 409, 409]);
    expect((await addEntry(b, "salon", "o1", "bookings", termin(630))).status).toBe(409);
    expect((await addEntry(b, "salon", "o1", "bookings", termin(645))).status).toBe(200);
    expect((await addEntry(b, "salon", "o1", "bookings", termin(600, { staff: "Ana" }))).status).toBe(200);
  });
  it("lässt so viele zu, wie Plätze da sind", async () => {
    const b = fake(), r = []; for (let i = 0; i < 4; i++) r.push((await addEntry(b, "kurs", "o1", "bookings", termin(600, { cap: 3, staff: "" }))).status);
    expect(r).toEqual([200, 200, 200, 409]);
  });
  it("zeigt Besuchern nur Zeiten, nie Namen, und gibt gelöschte Termine frei", async () => {
    const b = fake(); await addEntry(b, "salon", "o1", "bookings", termin(600));
    const busy = await busyTimes(b, "salon", "o1");
    expect(busy.body.items).toEqual([{ day, from: 600, len: 45, staff: "jo-rg" }]);
    expect(JSON.stringify(busy)).not.toContain("Kim");
    const e = (await listEntries(b, "salon", "o1")).body.items as { id: string; value: { customer: { name: string } } }[];
    expect(e[0].value.customer.name).toBe("Kim");
    expect((await markEntry(b, "salon", "o1", e[0].id, true)).status).toBe(200);
    expect(((await listEntries(b, "salon", "o1")).body.items as { done: boolean }[])[0].done).toBe(true);
    await markEntry(b, "salon", "o1", e[0].id, null);
    expect((await busyTimes(b, "salon", "o1")).body.items).toEqual([]);
    expect((await addEntry(b, "salon", "o1", "bookings", termin(600))).status).toBe(200);
  });
  it("ein späterer Besitzer derselben Adresse sieht nichts vom früheren", async () => {
    const b = fake(); await addEntry(b, "laden", "alt", "orders", { nr: 1, total: 5 });
    expect((await listEntries(b, "laden", "neu")).body.items).toEqual([]);
    await dropInbox(b, "laden", "alt"); expect(b.files.size).toBe(0);
  });
  it("weist Unsinn ab", async () => {
    const b = fake();
    expect((await addEntry(b, "x", "o", "users", {})).status).toBe(400);
    expect((await addEntry(b, "x", "o", "forms", "text")).status).toBe(400);
    expect((await addEntry(b, "x", "o", "forms", { t: "a".repeat(20000) })).status).toBe(413);
    expect((await addEntry(b, "x", "o", "bookings", { day: "morgen", from: 1 })).status).toBe(400);
    expect((await addEntry(b, "x", "o", "bookings", { ...termin(600), day: "2031-01-01" })).status).toBe(400);
    expect((await markEntry(b, "x", "o", "../../apps/y", null)).status).toBe(400);
    expect(b.files.size).toBe(0);
  });
  it("bremst Massen-Einsendungen", () => {
    const t = Date.now(); let n = 0; for (let i = 0; i < 20; i++) if (!tooFast("a", t)) n++;
    expect(n).toBe(12); expect(tooFast("b", t)).toBe(false); expect(tooFast("a", t + 61_000)).toBe(false);
  });
});
