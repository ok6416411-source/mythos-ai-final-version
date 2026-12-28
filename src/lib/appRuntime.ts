// Laufzeit für Apps, die Mythos baut (Chat-Vorschau, Prüfung, veröffentlichte Apps unter /build/<name>):
// - localStorage/sessionStorage gehen auch in der abgeschotteten Ansicht (sonst „SecurityError“)
// - window.mythosDB: gemeinsamer Speicher. In einer veröffentlichten App sehen ALLE Besucher dieselben Daten
//   (Server, labs → app_data_*), in der Vorschau bleibt er auf diesem Gerät.
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { withGame } from "@/lib/gameEngine";

export const APP_RUNTIME_SCRIPT = `<script data-mythos-runtime>(function(){
function mem(){var m={},s={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[String(k)]=String(v)},removeItem:function(k){delete m[String(k)]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null}};Object.defineProperty(s,"length",{get:function(){return Object.keys(m).length}});return s}
try{window.localStorage.length}catch(e){try{Object.defineProperty(window,"localStorage",{value:mem(),configurable:true})}catch(e2){}}
try{window.sessionStorage.length}catch(e){try{Object.defineProperty(window,"sessionStorage",{value:mem(),configurable:true})}catch(e2){}}
var n=0,wait={},subs=[],cache={};
function emit(){var c=Object.assign({},cache);subs.forEach(function(f){try{f(c)}catch(e){}})}
function local(op,k,v){if(op==="get")return Object.prototype.hasOwnProperty.call(cache,k)?cache[k]:null;if(op==="set"){if(v==null)delete cache[k];else cache[k]=v;emit();return true}return Object.assign({},cache)}
function call(op,k,v){return new Promise(function(res){var id="db"+(++n);wait[id]=res;try{parent.postMessage({__mythosDB:id,op:op,key:k,value:v===undefined?null:v},"*")}catch(e){}setTimeout(function(){if(wait[id]){delete wait[id];res(local(op,k,v))}},2500)})}
window.addEventListener("message",function(e){var d=e.data;if(!d||typeof d!=="object")return;if(d.__mythosDBReply&&wait[d.__mythosDBReply]){var r=wait[d.__mythosDBReply];delete wait[d.__mythosDBReply];if(d.data)cache=d.data;r(d.result)}if(d.__mythosDBChange){cache=d.data||{};emit()}});
window.mythosDB={get:function(k){return call("get",String(k))},set:function(k,v){return call("set",String(k),JSON.parse(JSON.stringify(v)))},remove:function(k){return call("set",String(k),null)},all:function(){return call("all")},subscribe:function(f){subs.push(f);call("all").then(function(d){cache=d||{};try{f(Object.assign({},cache))}catch(e){}});return function(){subs=subs.filter(function(x){return x!==f})}}};
})();</script>`;

/** Laufzeit vor allen anderen Skripten einsetzen. */
export function withAppRuntime(source: string): string {
  const html = withGame(source);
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

/** Beantwortet mythosDB-Anfragen eines iframes. slug = veröffentlichte App, sonst Vorschau mit lokalem Speicher. */
export function useAppBridge(frame: React.RefObject<HTMLIFrameElement>, opts: { slug?: string | null; localKey?: string | null }) {
  const { slug, localKey } = opts;
  useEffect(() => {
    if (!slug && !localKey) return;
    const store = slug ? serverStore(slug) : localStore(localKey!);
    let data: Record<string, unknown> = {}, rev = 0, dead = false;
    const post = (msg: unknown) => { try { frame.current?.contentWindow?.postMessage(msg, "*"); } catch { /* weg */ } };
    const ready = store.get().then((d) => { if (d) { data = d.data; rev = d.rev; } });
    const onMsg = async (e: MessageEvent) => {
      const d = e.data;
      if (!d || typeof d !== "object" || !d.__mythosDB || e.source !== frame.current?.contentWindow) return;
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
  }, [frame, slug, localKey]);
}
