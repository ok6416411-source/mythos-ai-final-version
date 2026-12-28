// Selbst prüfen wie Claude: Nach einer Antwort mit Dateien testet der Chat das Ergebnis
// und lässt Mythos bei Problemen selbst nachbessern (höchstens MAX_REPAIRS Runden).
// - .bbmodel: lässt sich bauen? genug Würfel (Detail)?
// - .html: startet die Seite ohne Fehler, zeichnet sie etwas, reagiert ein Spiel auf Start und Tasten?
import { splitFiles } from "@/lib/chatFileParts";
import { finishBBModel } from "@/lib/bbmodel";
import { extOf } from "@/lib/chatFiles";
import { withAppRuntime } from "@/lib/appRuntime";
import { kit } from "@/lib/mythosKit";

export const MIN_CUBES = 20;
export const MAX_REPAIRS = 3;

/** HTML unsichtbar starten, bedienen (Start drücken, Tasten halten, tippen) und Probleme einsammeln – ohne Zugriff auf die Seite. */
export function runHtml(html: string, ms = 20000): Promise<string[]> {
  return new Promise((resolve) => {
    if (typeof document === "undefined") { resolve([]); return; }
    const id = "chk" + Math.random().toString(36).slice(2);
    const probe = `<script>window.__mythosPlay=function(e){parent.postMessage({__mythosCheck:${JSON.stringify(id)},list:e},"*")};${kit.PAGE_TEST}</script>`;
    const rt = withAppRuntime(html);
    const doc = /<head[^>]*>/i.test(rt) ? rt.replace(/<head[^>]*>/i, (h) => h + probe) : probe + rt;
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts");
    f.setAttribute("aria-hidden", "true");
    f.tabIndex = -1;
    // Im Bild lassen (fast durchsichtig, hinter allem): Browser halten die Animation von Seiten außerhalb des Bildes an.
    f.style.cssText = "position:fixed;left:0;top:0;width:800px;height:600px;opacity:.001;z-index:-1;pointer-events:none;border:0";
    let timer = 0;
    const done = (list: string[]) => { clearTimeout(timer); window.removeEventListener("message", onMsg); f.remove(); resolve(list); };
    const onMsg = (e: MessageEvent) => { if (e.source === f.contentWindow && e.data?.__mythosCheck === id) done([...new Set((e.data.list as unknown[]).map(String))].slice(0, 8)); };
    window.addEventListener("message", onMsg);
    timer = window.setTimeout(() => done([]), ms);
    f.srcdoc = doc;
    document.body.appendChild(f);
  });
}

/** Probleme in den Dateien einer Antwort (leer = alles gut). */
export async function checkAnswer(content: string): Promise<string[]> {
  const problems: string[] = [];
  const { files } = splitFiles(content);
  for (const f of files) {
    const e = extOf(f.name);
    if (e === "bbmodel") {
      const r = finishBBModel(f.content);
      if (r.ok === false) problems.push(`${f.name}: ${r.error}.`);
      else if (r.cubes < MIN_CUBES) problems.push(`${f.name} hat nur ${r.cubes} Würfel – viel zu wenig Detail (mindestens ${MIN_CUBES}, besser 30–60).`);
    } else if (e === "html" || e === "htm") {
      if (/<html/i.test(f.content) && !/<\/html>/i.test(f.content)) problems.push(`${f.name} ist abgeschnitten: Das Ende (</html>) fehlt.`);
      else for (const x of await runHtml(f.content)) problems.push(`${f.name}: ${x}`);
    } else if (e === "json") {
      try { JSON.parse(f.content); } catch (err) { problems.push(`${f.name} ist kein gültiges JSON (${(err as Error).message}).`); }
    }
  }
  return problems;
}

export const repairPrompt = (problems: string[], round = 1) =>
  problems.some((p) => /\.html?\b/i.test(p)) ? kit.gameFix(problems, round)
    : "Automatische Prüfung hat Probleme gefunden:\n" + problems.map((p) => "- " + p).join("\n") +
      "\n\nBitte behebe ALLE Punkte und schicke die betroffene(n) Datei(en) komplett und verbessert neu (am Ende der Antwort). Kurz sagen, was du geändert hast.";
