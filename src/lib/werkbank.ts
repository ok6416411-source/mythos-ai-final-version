// Werkbank auf der Website: Große Wünsche baut Mythos selbst, Schritt für Schritt, in mehreren Dateien (mythos-code-shared/werkbank.js).
// Nach jedem Schritt läuft das Projekt unsichtbar in einer abgeschotteten Seite, und der Bericht geht in den nächsten Schritt.
import "@/lib/mythos-code-shared/werkmuster.js";
import "@/lib/mythos-code-shared/werkgross.js";
import "@/lib/mythos-code-shared/werkbank.js";
import { withAppRuntime } from "@/lib/appRuntime";

export type BankFiles = Record<string, string>;
export type BankChange = { path: string; kind: "neu" | "write" | "edit"; lines: number; n?: number; plus?: number; minus?: number };
export type BankState = { v: number; wish: string; files: BankFiles; log: string[]; n: number; report: string; good: BankFiles | null; idle: number; acts?: BankAct[] };
export type BankRun = { errors: string[]; look: string; m?: Record<string, number> | null };
export type BankStep = { say: string; changed: BankChange[]; check: unknown[] | null; done: boolean; problems: string[] };
/** Was an einer Schritt-Nachricht hängt. */
export type BankMeta = { n: number; changed: { path: string; kind: string; lines: number; n?: number }[]; ok?: boolean; note?: string; acts?: BankAct[] };

/** Ein einzelner Arbeitsschritt zum Aufklappen: Datei mit Code oder Lauf mit Ausgabe. */
export type BankAct = { kind: "write" | "edit" | "run"; title: string; code?: string; out?: string; ok?: boolean; pass?: number; all?: number };
/** Das ganze Projekt, hängt an der letzten Nachricht des Laufs. */
export type BankProject = { title: string; files: BankFiles; wish: string; log: string[] };

type Bank = {
  system(s: BankState | string): string; begin(wish: string): BankState; hear(s: BankState, tasks: string[]): BankState; heavy(s: BankState, partial: string): string; take(s: BankState, reply: string): BankStep; next(s: BankState, max?: number): string;
  report(s: BankState, r: BankRun, problems?: string[]): string; bundle(files: BankFiles, extra?: string): string; isGame(s: { wish: string }): boolean; size(s: { wish: string }): [number, number]; sum(acts: BankAct[]): string; EYES: string;
};
export const bank = (globalThis as unknown as { MythosBank: Bank }).MythosBank;

export const MAX_STEPS = 32;

/** Projekt starten, bedienen und beschreiben lassen, ohne Zugriff auf die Website. */
export function runBank(state: BankState, steps: unknown[] | null, signal?: AbortSignal, ms = 45_000): Promise<BankRun> {
  if (!state.files["index.html"]) return Promise.resolve({ errors: ["index.html fehlt noch."], look: "" });
  // Im Hintergrund zeichnen Browser nicht: mit der Prüfung warten, bis die Seite wieder zu sehen ist.
  if (document.hidden) return new Promise<void>((r) => { const on = () => { if (document.hidden && !signal?.aborted) return; document.removeEventListener("visibilitychange", on); signal?.removeEventListener("abort", on); r(); }; document.addEventListener("visibilitychange", on); signal?.addEventListener("abort", on); }).then(() => (signal?.aborted ? { errors: [], look: "" } : runBank(state, steps, signal, ms)));
  return new Promise((resolve) => {
    const id = "bank" + Math.random().toString(36).slice(2);
    const go = `<script>addEventListener("load",function(){setTimeout(function(){__augen.run(${JSON.stringify(steps || []).replace(/</g, "\\u003c")},${bank.isGame(state)}).then(function(r){parent.postMessage({__bank:"${id}",r:r},"*")})},2200)})</script>`;
    const doc = withAppRuntime(bank.bundle(state.files, bank.EYES + go));
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts"); f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
    // Fast durchsichtig im Bild lassen: Außerhalb halten Browser die Animation an.
    const [w, h] = bank.size(state);
    f.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;opacity:.001;z-index:-1;pointer-events:none;border:0`;
    let timer = 0;
    const done = (r: BankRun) => { clearTimeout(timer); window.removeEventListener("message", onMsg); signal?.removeEventListener("abort", stop); f.remove(); resolve(r); };
    const stop = () => done({ errors: [], look: "" });
    const onMsg = (e: MessageEvent) => {
      if (e.source !== f.contentWindow || e.data?.__bank !== id) return;
      const r = e.data.r || {};
      done({ errors: (Array.isArray(r.errors) ? r.errors : []).slice(0, 10).map(String), look: String(r.look || "").slice(0, 12_000), m: r.m && typeof r.m === "object" ? r.m : null });
    };
    window.addEventListener("message", onMsg);
    signal?.addEventListener("abort", stop);
    timer = window.setTimeout(() => done({ errors: ["Die Seite antwortet nicht mehr (Endlosschleife oder viel zu langsam)."], look: "" }), ms);
    f.srcdoc = doc;
    document.body.appendChild(f);
  });
}

/** Welche Datei wird gerade geschrieben? Für die Statuszeile, während der Text ankommt. */
export function bankView(reply: string): { say: string; status: string } {
  const at = reply.search(/<tool|```/), say = (at < 0 ? reply : reply.slice(0, at)).replace(/<[a-z]*$/i, "").trim();
  const open = [...reply.matchAll(/<tool name="(write|edit)" path="([^"]+)"/g)].pop();
  if (!open) return { say, status: at < 0 ? "Überlegt den nächsten Schritt …" : "Schreibt Code …" };
  const lines = reply.slice(open.index).split("\n").length;
  return { say, status: open[1] === "edit" ? `Ändert ${open[2]} …` : `Schreibt ${open[2]} (${lines} Zeilen) …` };
}

export const projectTitle = (files: BankFiles) => (/<title>([^<]{1,60})<\/title>/i.exec(files["index.html"] || "")?.[1] || "Projekt").trim();

// Laufender Bau überlebt ein Neuladen der Seite.
const KEY = (conv: string) => "mythos.bank." + conv;
export const saveBank = (conv: string, s: BankState) => { try { localStorage.setItem(KEY(conv), JSON.stringify(s)); } catch { /* voll: dann eben ohne */ } };
export const loadBank = (conv: string): BankState | null => { try { return JSON.parse(localStorage.getItem(KEY(conv)) || "null"); } catch { return null; } };
export const dropBank = (conv: string) => { try { localStorage.removeItem(KEY(conv)); } catch { /* egal */ } };
