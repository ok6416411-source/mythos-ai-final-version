// Mythos benutzt seinen eigenen Computer direkt im Chat: derselbe Agent und dasselbe Terminal wie auf der Cloud-PC-Seite,
// nur ohne eigene Seite. Der Chat zeigt jeden Schritt in der Statuszeile, am Ende stehen Ergebnis und Dateien.
import { runAgent } from "./agent";
import { buildPage } from "./project";
import { killRunning, readWeb } from "./runtimes";
import { Shell } from "./shell";
import { Vfs, norm } from "./vfs";

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Seite kurz unsichtbar laufen lassen und JavaScript-Fehler sammeln. */
async function tryPage(html: string): Promise<string[]> {
  const errors: string[] = [], frame = document.createElement("iframe");
  const onMsg = (e: MessageEvent) => { if (e.source === frame.contentWindow && typeof e.data?.mythosPcError === "string") errors.push(e.data.mythosPcError); };
  window.addEventListener("message", onMsg);
  frame.setAttribute("sandbox", "allow-scripts");
  frame.style.cssText = "position:fixed;left:-9999px;top:0;width:1024px;height:700px;visibility:hidden";
  frame.srcdoc = html;
  document.body.appendChild(frame);
  await wait(1800);
  window.removeEventListener("message", onMsg);
  frame.remove();
  return [...new Set(errors)];
}

export type PcResult = { text: string; files: [string, string][]; ok: boolean };

export async function computerInChat(task: string, o: { status: (text: string) => void; stopped: () => boolean }): Promise<PcResult> {
  const fs = new Vfs(), shell = new Shell(fs, { open: () => undefined, clear: () => undefined });
  let text = "", ok = false;
  const watch = window.setInterval(() => { if (o.stopped()) killRunning(); }, 400);
  try {
    await runAgent(task, fs, {
      emit: (ev) => {
        if (ev.kind === "plan") o.status(ev.text.slice(0, 140));
        else if (ev.kind === "done") { text = ev.summary; ok = true; }
        else if (ev.kind === "stopped") text = "Angehalten.";
        else if (ev.kind === "error") text = "Auf meinem Computer ging es gerade nicht weiter: " + ev.text;
      },
      stopped: o.stopped,
      waitIfPaused: async () => undefined,
      takeHints: () => [],
      write: async (path, content) => { fs.write(norm(path), content); },
      run: (cmd) => shell.exec(cmd, () => undefined),
      open: async (target) => {
        if (/^(https?:|www\.)/i.test(target)) return (await readWeb(target)).slice(0, 3000);
        const p = norm(target);
        if (!fs.isFile(p)) throw new Error(`${target} gibt es nicht`);
        if (!/\.html?$/i.test(p)) return fs.read(p).slice(0, 3000);
        const errs = await tryPage(buildPage(fs, p));
        return errs.length ? `JavaScript-FEHLER auf der Seite:\n${errs.slice(0, 8).join("\n")}` : "Keine JavaScript-Fehler.";
      },
    });
  } finally { clearInterval(watch); }
  return { text: text || "Fertig.", files: fs.all().filter(([, c]) => c.length < 200_000).slice(0, 20), ok };
}

/** Antwort für den Chat: Ergebnis und darunter die entstandenen Dateien als Karten. */
export const pcAnswer = (r: PcResult) => r.text + r.files.map(([p, c]) => {
  const fence = c.includes("```") ? "~~~" : "```";
  return `\n\n${fence}datei:${p.replace(/^\//, "")}\n${c.replace(/\n$/, "")}\n${fence}`;
}).join("");
