/**
 * Mythos-Stimme (Fish Audio) für HTML-Animationen in Vorschau-Fenstern (iframes ohne eigene Anmeldung):
 * Die Seite ruft window.mythosVoice.speak(text) auf, das Elternfenster vertont den Satz über den Server
 * (mit der Anmeldung der Website – die Seite bekommt keinen Schlüssel) und spielt ihn ab.
 * Klappt das nicht (nicht angemeldet, kein Kontingent), spricht die Seite selbst mit der Gerätestimme.
 */
import { withGame } from "@/lib/gameEngine";

/** Standard-Stimme für Animationen: immer eine Fish-Audio-Stimme (Jonas), außer der Nutzer hat eine andere Fish-Stimme gewählt. */
const FISH_DEFAULT = "90042f762dbf49baa2e7776d011eee6b";
async function fishAudio(text: string): Promise<ArrayBuffer | null> {
  const { cloudAudio, cloudVoice } = await import("@/lib/mythosVoice");
  const v = cloudVoice();
  return cloudAudio(text, v && /^[0-9a-f]{32}$/.test(v) ? v : FISH_DEFAULT);
}

export const VOICE_BRIDGE_SCRIPT = `<script>(function(){if(window.mythosVoice)return;var n=0,cb={};
addEventListener('message',function(e){var d=e.data;if(d&&d.type==='mythos-voice-done'&&cb[d.id]){var f=cb[d.id];delete cb[d.id];f(!!d.ok)}});
function call(m){return new Promise(function(r){var id=++n;cb[id]=r;try{parent.postMessage(Object.assign({type:'mythos-voice',id:id},m),'*')}catch(e){delete cb[id];r(false)}setTimeout(function(){if(cb[id]){delete cb[id];r(false)}},45000)})}
function sys(t){return new Promise(function(r){try{var u=new SpeechSynthesisUtterance(t);u.lang=document.documentElement.lang||'de-DE';u.onend=u.onerror=function(){r()};speechSynthesis.speak(u)}catch(e){r()}})}
window.mythosVoice={fish:true,prepare:function(l){return call({op:'prepare',lines:(l||[]).map(String)})},
speak:function(t){t=String(t||'').trim();if(!t)return Promise.resolve();return call({op:'speak',text:t}).then(function(ok){if(!ok)return sys(t)})},
stop:function(){try{speechSynthesis.cancel()}catch(e){}return call({op:'stop'})}};})();</script>`;

/** Brücke vor den Inhalt einer HTML-Seite setzen (nur bei HTML, nicht bei SVG/Text). */
export function withVoiceBridge(source: string): string {
  const html = withGame(source);
  if (!/<(html|body|script|canvas|div)\b/i.test(html) || html.includes("mythos-voice'")) return html;
  const head = html.match(/<head[^>]*>/i);
  if (head) return html.replace(head[0], head[0] + VOICE_BRIDGE_SCRIPT);
  const doctype = html.match(/^\s*<!doctype[^>]*>/i);
  return doctype ? doctype[0] + VOICE_BRIDGE_SCRIPT + html.slice(doctype[0].length) : VOICE_BRIDGE_SCRIPT + html;
}

let installed = false;
const cache = new Map<string, Promise<ArrayBuffer | null>>();
let current: { audio: HTMLAudioElement; url: string; done: () => void } | null = null;
let recent: number[] = [];

function audioFor(text: string) {
  const key = text.slice(0, 800);
  let p = cache.get(key);
  if (!p) {
    p = fishAudio(key).catch(() => null);
    cache.set(key, p);
    if (cache.size > 60) cache.delete(cache.keys().next().value as string);
  }
  return p;
}

function stopCurrent() {
  if (!current) return;
  const c = current; current = null;
  c.audio.pause(); URL.revokeObjectURL(c.url); c.done();
}

/** Einmal pro Seite: Anfragen aus Vorschau-iframes beantworten. */
export function installVoiceBridge() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("message", (e: MessageEvent) => {
    const d = e.data as { type?: string; id?: number; op?: string; text?: string; lines?: string[] } | null;
    if (!d || d.type !== "mythos-voice" || typeof d.id !== "number" || !e.source) return;
    // Nur Vorschau-Fenster dieser Seite (iframes), keine fremden Fenster.
    const fromFrame = Array.from(document.querySelectorAll("iframe")).some((f) => f.contentWindow === e.source);
    if (!fromFrame) return;
    const source = e.source as Window;
    const reply = (ok: boolean) => { try { source.postMessage({ type: "mythos-voice-done", id: d.id, ok }, "*"); } catch { /* Fenster weg */ } };
    const now = Date.now();
    recent = recent.filter((t) => now - t < 60_000);
    if (d.op === "stop") { stopCurrent(); return reply(true); }
    if (recent.length > 80) return reply(false);
    if (d.op === "prepare") {
      const lines = (d.lines || []).filter((l) => typeof l === "string" && l.trim()).slice(0, 12);
      lines.forEach((l) => { recent.push(now); void audioFor(l.trim()); });
      Promise.all(lines.slice(0, 2).map((l) => audioFor(l.trim()))).then(() => reply(true));
      return;
    }
    if (d.op === "speak" && typeof d.text === "string" && d.text.trim()) {
      recent.push(now);
      stopCurrent();
      audioFor(d.text.trim()).then((buf) => {
        if (!buf) return reply(false);
        const url = URL.createObjectURL(new Blob([buf], { type: "audio/mpeg" }));
        const audio = new Audio(url);
        let finished = false;
        const done = () => { if (!finished) { finished = true; reply(true); } };
        current = { audio, url, done };
        audio.onended = () => { if (current?.audio === audio) { current = null; URL.revokeObjectURL(url); } done(); };
        audio.play().catch(() => { if (current?.audio === audio) { current = null; URL.revokeObjectURL(url); } if (!finished) { finished = true; reply(false); } });
      });
    }
  });
}
