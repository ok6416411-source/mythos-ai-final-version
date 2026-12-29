// Laufzeit für Apps, die Mythos baut (Chat-Vorschau, Prüfung, veröffentlichte Apps unter /build/<name>):
// - localStorage/sessionStorage gehen auch in der abgeschotteten Ansicht (sonst „SecurityError“)
// - window.mythosDB: gemeinsamer Speicher. In einer veröffentlichten App sehen ALLE Besucher dieselben Daten
//   (Server, labs → app_data_*), in der Vorschau bleibt er auf diesem Gerät.
// - mythosDB.send/inbox/mark/busy: privater Eingang (Bestellungen, Termine, Anfragen). Besucher senden, nur der
//   Besitzer der Seite liest (labs → app_inbox_*).
// - localStorage überlebt das Neuladen: Die abgeschottete Seite meldet Änderungen, die Website merkt sie sich je App.
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { withGame } from "@/lib/gameEngine";

const RUNTIME = `<script data-mythos-runtime>(function(){
function mem(){var m={},s={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[String(k)]=String(v)},removeItem:function(k){delete m[String(k)]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null}};Object.defineProperty(s,"length",{get:function(){return Object.keys(m).length}});return s}
try{window.localStorage.length}catch(e){try{var LS=mem(),seed=window.__mythosSeed||{},lt=0;Object.keys(seed).forEach(function(k){LS.setItem(k,seed[k])});var tell=function(){if(lt)return;lt=setTimeout(function(){lt=0;var o={};for(var i=0;i<LS.length;i++)o[LS.key(i)]=LS.getItem(LS.key(i));try{parent.postMessage({__mythosLS:o},"*")}catch(e){}},150)};["setItem","removeItem","clear"].forEach(function(f){var g=LS[f];LS[f]=function(){g.apply(LS,arguments);tell()}});addEventListener("pagehide",function(){if(lt){clearTimeout(lt);lt=0;var o={};for(var i=0;i<LS.length;i++)o[LS.key(i)]=LS.getItem(LS.key(i));parent.postMessage({__mythosLS:o},"*")}});Object.defineProperty(window,"localStorage",{value:LS,configurable:true})}catch(e2){}}
try{window.sessionStorage.length}catch(e){try{Object.defineProperty(window,"sessionStorage",{value:mem(),configurable:true})}catch(e2){}}
var n=0,wait={},subs=[],cache={};
function emit(){var c=Object.assign({},cache);subs.forEach(function(f){try{f(c)}catch(e){}})}
function local(op,k,v){if(op==="get")return Object.prototype.hasOwnProperty.call(cache,k)?cache[k]:null;if(op==="set"){if(v==null)delete cache[k];else cache[k]=v;emit();return true}return Object.assign({},cache)}
function call(op,k,v){return new Promise(function(res){var id="db"+(++n);wait[id]=res;try{parent.postMessage({__mythosDB:id,op:op,key:k,value:v===undefined?null:v},"*")}catch(e){}setTimeout(function(){if(wait[id]){delete wait[id];res(local(op,k,v))}},2500)})}
function ask(op,k,v){return new Promise(function(res,rej){var id="db"+(++n);wait[id]=function(r){if(r&&r.error)rej(new Error(r.error));else res(r)};try{parent.postMessage({__mythosDB:id,op:op,key:k,value:v===undefined?null:JSON.parse(JSON.stringify(v))},"*")}catch(e){}if(parent===window){delete wait[id];return res(op==="busy"?[]:{preview:true})}setTimeout(function(){if(wait[id]){delete wait[id];rej(new Error("Keine Antwort vom Server"))}},20000)})}
window.addEventListener("message",function(e){var d=e.data;if(!d||typeof d!=="object")return;if(d.__mythosDBReply&&wait[d.__mythosDBReply]){var r=wait[d.__mythosDBReply];delete wait[d.__mythosDBReply];if(d.data)cache=d.data;r(d.result)}if(d.__mythosDBChange){cache=d.data||{};emit()}});
window.mythosDB={get:function(k){return call("get",String(k))},set:function(k,v){return call("set",String(k),JSON.parse(JSON.stringify(v)))},remove:function(k){return call("set",String(k),null)},all:function(){return call("all")},send:function(k,v){return ask("send",String(k),v)},inbox:function(){return ask("inbox").then(function(r){return r&&r.items||(r&&r.owner===false?null:undefined)})},mark:function(id,done){return ask("mark",String(id),done)},busy:function(){return ask("busy").then(function(r){return r&&r.items||r||[]})},subscribe:function(f){subs.push(f);call("all").then(function(d){cache=d||{};try{f(Object.assign({},cache))}catch(e){}});return function(){subs=subs.filter(function(x){return x!==f})}}};
})();</script>`;

const SEED = "mythos.applocal.", SEED_MAX = 600_000;
/** Der gemerkte localStorage-Inhalt einer App als Skript. Nur beim ersten Anzeigen einsetzen, sonst lädt die Seite neu. */
function seedScript(key?: string | null): string {
  if (!key) return "";
  let s = ""; try { s = localStorage.getItem(SEED + key) || ""; if (s) JSON.parse(s); } catch { return ""; }
  return s ? `<script data-mythos-seed>window.__mythosSeed=${s.replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")}</script>` : "";
}
function keepLocal(key: string, all: unknown) {
  if (!all || typeof all !== "object") return;
  try { const s = JSON.stringify(all); if (s.length < SEED_MAX) localStorage.setItem(SEED + key, s); } catch { /* voll */ }
}

/** Laufzeit vor allen anderen Skripten einsetzen. key = Name der App für den gemerkten Speicher. */
export function withAppRuntime(source: string, key?: string | null): string {
  const html = withGame(source), APP_RUNTIME_SCRIPT = seedScript(key) + RUNTIME;
  if (!html || html.includes("data-mythos-runtime")) return html;
  const head = html.match(/<head[^>]*>/i);
  if (head) return html.replace(head[0], head[0] + APP_RUNTIME_SCRIPT);
  const doctype = html.match(/^\s*<!doctype[^>]*>/i);
  return doctype ? doctype[0] + APP_RUNTIME_SCRIPT + html.slice(doctype[0].length) : APP_RUNTIME_SCRIPT + html;
}

type Store = { get: () => Promise<{ data: Record<string, unknown>; rev: number } | null>; set: (k: string, v: unknown) => Promise<boolean>; since?: (rev: number) => Promise<{ data?: Record<string, unknown>; rev: number; unchanged?: boolean } | null> };

/** Vorschau: Daten bleiben auf diesem Gerät (je Datei). */
function localStore(key: string): Store {
  const k = "mythos.appdb." + key;
  const read = (): Record<string, unknown> => { try { return JSON.parse(localStorage.getItem(k) || "{}"); } catch { return {}; } };
  return {
    get: async () => ({ data: read(), rev: 0 }),
    set: async (key2, v) => {
      const d = read();
      if (v === null || v === undefined) delete d[key2]; else d[key2] = v;
      try { localStorage.setItem(k, JSON.stringify(d)); } catch { return false; }
      return true;
    },
  };
}

/** Veröffentlichte App: gemeinsamer Speicher auf dem Server. */
function serverStore(slug: string): Store {
  const get = async (since = 0) => {
    const { data } = await supabase.functions.invoke("labs", { body: { kind: "app_data_get", slug, since } });
    return data && typeof data.rev === "number" ? data : null;
  };
  return {
    get: async () => { const d = await get(); return d ? { data: d.data || {}, rev: d.rev } : null; },
    since: (rev) => get(rev),
    set: async (key, value) => {
      const { data } = await supabase.functions.invoke("labs", { body: { kind: "app_data_set", slug, key, value } });
      return !!data?.ok;
    },
  };
}

/** Eingang auf dem Server. Fehler kommen als { error } zurück, damit die Seite sie ehrlich anzeigt. */
async function inboxCall(slug: string, op: string, key: unknown, value: unknown): Promise<unknown> {
  const body = op === "send" ? { kind: "app_inbox_add", slug, type: key, value } : op === "inbox" ? { kind: "app_inbox_list", slug }
    : op === "mark" ? { kind: "app_inbox_mark", slug, id: key, done: value } : { kind: "app_busy", slug };
  const { data, error } = await supabase.functions.invoke("labs", { body });
  if (!error && data && !data.error) return data;
  if (op === "busy") return { items: [] };
  const ctx = (error as { context?: Response } | null)?.context, r = data?.error ? data : ctx && typeof ctx.json === "function" ? await ctx.json().catch(() => null) : null;
  if (op === "inbox" && (r?.owner === false || ctx?.status === 401)) return { owner: false };
  return { error: ctx?.status === 401 || /Unbekannt/.test(r?.error || "") ? "Der Eingang ist auf diesem Server noch nicht freigeschaltet." : r?.error || "Der Server ist gerade nicht erreichbar." };
}

/** Beantwortet mythosDB-Anfragen eines iframes. slug = veröffentlichte App, sonst Vorschau mit lokalem Speicher. */
export function useAppBridge(frame: React.RefObject<HTMLIFrameElement>, opts: { slug?: string | null; localKey?: string | null; seedKey?: string | null }) {
  const { slug, localKey, seedKey } = opts;
  useEffect(() => {
    if (!slug && !localKey) return;
    const store = slug ? serverStore(slug) : localStore(localKey!);
    let data: Record<string, unknown> = {}, rev = 0, dead = false;
    const post = (msg: unknown) => { try { frame.current?.contentWindow?.postMessage(msg, "*"); } catch { /* weg */ } };
    const ready = store.get().then((d) => { if (d) { data = d.data; rev = d.rev; } });
    const onMsg = async (e: MessageEvent) => {
      const d = e.data;
      if (!d || typeof d !== "object" || e.source !== frame.current?.contentWindow) return;
      if (d.__mythosLS) { keepLocal(slug || seedKey || localKey!, d.__mythosLS); return; }
      if (!d.__mythosDB) return;
      if (["send", "inbox", "mark", "busy"].includes(d.op)) {
        const result = slug ? await inboxCall(slug, d.op, d.key, d.value).catch(() => ({ error: "Der Server ist gerade nicht erreichbar." })) : d.op === "busy" ? { items: [] } : { preview: true };
        post({ __mythosDBReply: d.__mythosDB, result }); return;
      }
      await ready;
      let result: unknown = null;
      if (d.op === "get") result = d.key in data ? data[d.key] : null;
      else if (d.op === "all") result = { ...data };
      else if (d.op === "set") {
        if (d.value === null || d.value === undefined) delete data[d.key]; else data[d.key] = d.value;
        result = await store.set(String(d.key), d.value);
        post({ __mythosDBChange: true, data: { ...data } });
      }
      post({ __mythosDBReply: d.__mythosDB, result, data: { ...data } });
    };
    window.addEventListener("message", onMsg);
    // Änderungen anderer Besucher alle 3 Sekunden holen.
    const poll = slug && store.since ? setInterval(async () => {
      if (dead || document.hidden) return;
      const d = await store.since!(rev).catch(() => null);
      if (d && !d.unchanged && d.data) { data = d.data; rev = d.rev; post({ __mythosDBChange: true, data: { ...data } }); }
    }, 3000) : undefined;
    return () => { dead = true; window.removeEventListener("message", onMsg); if (poll) clearInterval(poll); };
  }, [frame, slug, localKey, seedKey]);
}
