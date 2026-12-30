// Mythos vom Handy schreiben: Messenger für die Mythos-Code-App auf dem PC. Angemeldet kommt der Schlüssel
// vom Konto (remote kind "account"), sonst aus dem /koppeln-Link (…/code#k=…). Die Nachrichten
// laufen Ende-zu-Ende verschlüsselt über ntfy.sh (siehe src/lib/mythosRelay.ts).
import { useEffect, useRef, useState } from "react";
import TopNav from "@/components/TopNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Folder, Loader2, MessageSquare, MonitorSmartphone, Send, Unlink } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { RELAY, open, relayKeys, send as relaySend, type RelayKeys } from "@/lib/mythosRelay";

const LS_KEY = "mythos.relayKey";
const LS_TASKS = "mythos.relayTasks"; // Verlauf wie in einem Messenger
const LS_SINCE = "mythos.relaySince";
type Task = { id: string; prompt: string; status: "pending" | "running" | "done" | "error"; result?: string; parts?: string[]; steps?: string[]; total?: number; now?: string };
type Project = { path: string; name: string; active?: boolean; chats?: { id: string; title: string; updated: number }[] };
type Msg = { t: string; id?: string; status?: string; part?: number; of?: number; text?: string; steps?: string[]; total?: number; now?: string };

const QUICK = [
  { label: "Status", text: "status" },
  { label: "Stopp", text: "stop" },
  { label: "Ziel setzen", text: "/goal ", fill: true },
  { label: "Weiter", text: "/weiter" },
];

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* egal */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* egal */ } },
};

/** Schlüssel aus dem Link (#k=…) übernehmen und aus der Adresszeile entfernen. */
function takeKeyFromLink(): { key: string | null; fresh: boolean } {
  const m = window.location.hash.match(/[#&]k=([\w-]{40,})/);
  if (m) {
    if (ls.get(LS_KEY) !== m[1]) { ls.del(LS_TASKS); ls.del(LS_SINCE); }
    ls.set(LS_KEY, m[1]);
    window.history.replaceState(null, "", window.location.pathname);
    return { key: m[1], fresh: true };
  }
  return { key: ls.get(LS_KEY), fresh: false };
}

const CodeControl = () => {
  const [{ key, fresh }] = useState(takeKeyFromLink);
  const [pairKey, setPairKey] = useState(key);
  const [keys, setKeys] = useState<RelayKeys | null>(null);
  const [online, setOnline] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [tasks, setTasks] = useState<Task[]>(() => {
    try { return JSON.parse(ls.get(LS_TASKS) || "[]"); } catch { return []; }
  });
  const end = useRef<HTMLDivElement>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [device, setDevice] = useState<string | null>(null);
  const [target, setTarget] = useState<{ project?: string; chat?: string; label: string } | null>(null);

  // Projekte der Mythos-Code-App über das Konto (ohne Koppeln) – alle 30 s auffrischen.
  useEffect(() => {
    let off = false;
    const load = async () => {
      const { data: s } = await supabase.auth.getSession();
      if (off) return;
      setSignedIn(!!s.session);
      if (!s.session) return;
      const { data } = await supabase.functions.invoke("remote", { body: { kind: "state_get" } });
      if (off || !data) return;
      setProjects(Array.isArray(data.projects) ? data.projects : []);
      setDevice(data.device || null);
    };
    void load();
    const t = setInterval(() => { if (!document.hidden) void load(); }, 30000);
    return () => { off = true; clearInterval(t); };
  }, []);

  // Aus der Chatliste geöffnet (/code?project=…&chat=…): Nachrichten gehen gleich an diesen Chat.
  const [params] = useSearchParams();
  const wantProject = params.get("project"), wantChat = params.get("chat");
  useEffect(() => {
    const p = wantProject && projects.find((x) => x.path === wantProject);
    if (!p) return;
    const c = p.chats?.find((x) => x.id === wantChat);
    setTarget({ project: p.path, chat: c?.id, label: p.name + " · " + (c?.title || "neuer Chat") });
  }, [wantProject, wantChat, projects.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Angemeldet? Dann den Schlüssel des Kontos holen – PC und Browser finden sich ohne Link (wie bei Claude).
  useEffect(() => {
    let off = false;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session || off) return;
      const { data: acc } = await supabase.functions.invoke("remote", { body: { kind: "account" } });
      const k = (acc as { relay_key?: string } | null)?.relay_key;
      if (!k || off || k === ls.get(LS_KEY)) return;
      ls.del(LS_TASKS); ls.del(LS_SINCE); ls.set(LS_KEY, k); setTasks([]); setPairKey(k);
    }).catch(() => {});
    return () => { off = true; };
  }, []);

  useEffect(() => { ls.set(LS_TASKS, JSON.stringify(tasks.slice(-60))); }, [tasks]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [tasks]);

  useEffect(() => {
    if (!pairKey) return;
    let cancelled = false;
    let es: EventSource | null = null;
    const seen = new Set<string>();
    relayKeys(pairKey).then((k) => {
      if (cancelled) return;
      setKeys(k);
      es = new EventSource(RELAY + k.outbox + "/sse?since=" + (ls.get(LS_SINCE) || "1h"));
      es.onmessage = async (ev) => {
        let m: { event?: string; id: string; message: string };
        try { m = JSON.parse(ev.data); } catch { return; }
        if (m.event !== "message" || seen.has(m.id)) return;
        seen.add(m.id);
        let msg: Msg;
        try { msg = await open<Msg>(k.aes, m.message); } catch { return; }
        ls.set(LS_SINCE, m.id);
        if (msg.t === "online") { setOnline(true); return; }
        setTasks((prev) => prev.map((t) => {
          if (t.id !== msg.id || t.status === "done" || t.status === "error") return t;
          if (msg.t === "ack") return { ...t, status: "running" };
          if (msg.t === "progress") return { ...t, status: "running", steps: msg.steps || t.steps, total: msg.total, now: msg.now || undefined };
          if (msg.t !== "result") return t;
          const parts = [...(t.parts || [])];
          parts[msg.part ?? 0] = msg.text || "";
          const complete = parts.filter((p) => p != null).length >= (msg.of || 1);
          return complete
            ? { id: t.id, prompt: t.prompt, status: msg.status === "error" ? "error" : "done", result: parts.join(""), steps: t.steps, total: t.total }
            : { ...t, status: "running", parts };
        }));
      };
      // Ist der PC an? Er antwortet auf "hello" mit "online".
      relaySend(k, { t: "hello", quiet: !fresh }).catch(() => {});
    }).catch(() => {
      toast.error("Der Kopplungs-Link ist ungültig. Bitte am PC /koppeln neu eingeben.");
      ls.del(LS_KEY); setPairKey(null);
    });
    return () => { cancelled = true; es?.close(); };
  }, [pairKey, fresh]);

  const disconnect = () => {
    ls.del(LS_KEY); ls.del(LS_TASKS); ls.del(LS_SINCE);
    setPairKey(null); setKeys(null); setTasks([]); setOnline(false);
  };

  const send = async (override?: string) => {
    const text = (override ?? prompt).trim();
    if (!keys || !text) return;
    if (override == null) setPrompt("");
    const task: Task = { id: crypto.randomUUID(), prompt: text, status: "pending" };
    setTasks((prev) => [...prev, task]);
    try {
      await relaySend(keys, { t: "task", id: task.id, text, ...(target?.project ? { project: target.project } : {}), ...(target?.chat ? { chat: target.chat } : {}) });
    } catch (e) {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: "error", result: (e as Error).message } : t)));
    }
  };

  return (
    <div className="min-h-screen">
      <TopNav />
      <main className="container py-8 max-w-md pb-28">
        {!pairKey ? (
          <div className="glass-strong rounded-2xl p-6 text-center space-y-4">
            <div className="inline-flex h-14 w-14 rounded-2xl bg-white/5 border border-white/10 items-center justify-center">
              <MonitorSmartphone className="h-7 w-7" />
            </div>
            <h1 className="font-display text-2xl font-bold">Mythos vom Handy schreiben</h1>
            <p className="text-sm text-muted-foreground">
              {signedIn === false
                ? "Melde dich mit demselben Konto an wie in der Mythos-Code-App auf deinem PC – dann erscheinen hier deine Projekte, ganz ohne Koppeln."
                : "Öffne Mythos Code auf deinem PC und melde dich dort mit diesem Konto an – dann verbindet sich alles von selbst."}
            </p>
            {signedIn === false && <Button asChild><Link to="/auth?next=/code">Anmelden</Link></Button>}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="glass rounded-xl px-4 py-3 flex items-center justify-between">
              <span className="text-sm flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${online ? "bg-green-500" : "bg-yellow-500"}`} />
                {online ? "PC ist online" : "Verbunden, warte auf den PC …"}
              </span>
              <Button variant="ghost" size="sm" onClick={disconnect} className="text-muted-foreground"><Unlink className="h-3.5 w-3.5 mr-1" /> Trennen</Button>
            </div>
            {projects.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-sm font-semibold">Projekte{device ? ` auf ${device}` : ""}</h2>
                  {target && <button type="button" onClick={() => setTarget(null)} className="text-xs text-muted-foreground hover:text-foreground">Aktuellen Chat am PC nutzen</button>}
                </div>
                <div className="space-y-1.5">
                  {projects.map((p) => (
                    <details key={p.path} className="glass rounded-xl px-3 py-2" open={p.active}>
                      <summary className="flex cursor-pointer items-center gap-2 text-sm">
                        <Folder className="h-4 w-4 text-muted-foreground" />
                        <span className="flex-1 truncate font-medium">{p.name}</span>
                        {p.active && <span className="text-[11px] text-emerald-500">offen</span>}
                        <button type="button" onClick={(e) => { e.preventDefault(); setTarget({ project: p.path, label: p.name + " · neuer Chat" }); }}
                          className={`rounded-md px-2 py-0.5 text-xs ${target?.project === p.path && !target.chat ? "bg-foreground text-background" : "hover:bg-muted"}`}>Neuer Chat</button>
                      </summary>
                      <div className="mt-1.5 space-y-0.5">
                        {(p.chats || []).map((ch) => (
                          <button key={ch.id} type="button" onClick={() => setTarget({ project: p.path, chat: ch.id, label: p.name + " · " + ch.title })}
                            className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs ${target?.chat === ch.id ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60"}`}>
                            <MessageSquare className="h-3.5 w-3.5 shrink-0" /><span className="flex-1 truncate">{ch.title}</span>
                            <span className="shrink-0 opacity-60">{new Date(ch.updated).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}</span>
                          </button>
                        ))}
                        {!(p.chats || []).length && <p className="px-2 py-1 text-xs text-muted-foreground">Noch keine Chats.</p>}
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            )}
            <p className="text-xs text-muted-foreground">{target ? <>Nachrichten gehen an <b>{target.label}</b>.</> : "Schreib Mythos wie in einem Messenger. Ohne Auswahl laufen Aufgaben im gerade am PC geöffneten Chat. Ist der PC aus, kommen sie an, sobald er wieder läuft."}</p>
            <div className="flex flex-wrap gap-2">
              {QUICK.map((q) => (
                <Button key={q.label} size="sm" variant="outline" disabled={!keys} onClick={() => (q.fill ? setPrompt(q.text) : send(q.text))}>{q.label}</Button>
              ))}
            </div>
            <div className="space-y-3">
              {tasks.map((t) => (
                <div key={t.id} className="space-y-1.5">
                  <div className="glass rounded-xl rounded-br-sm px-3.5 py-2.5 ml-8 text-sm whitespace-pre-wrap">{t.prompt}</div>
                  {t.steps && t.steps.length > 0 && (
                    <details open={t.status === "pending" || t.status === "running"} className="glass rounded-xl mr-8 px-3.5 py-2 text-sm">
                      <summary className="cursor-pointer flex items-center gap-2 text-muted-foreground">
                        {t.status === "running" || t.status === "pending" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span className="text-green-500">✓</span>}
                        <span className="truncate">{t.status === "running" || t.status === "pending" ? (t.now || t.steps[t.steps.length - 1]) : (t.total || t.steps.length) + " Schritte erledigt"}</span>
                      </summary>
                      <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                        {(t.total || 0) > t.steps.length && <li className="opacity-60">… {(t.total || 0) - t.steps.length} frühere Schritte</li>}
                        {t.steps.map((s, k) => <li key={k} className="flex gap-2"><span className="opacity-60">•</span><span>{s}</span></li>)}
                      </ul>
                    </details>
                  )}
                  <div className="glass-strong rounded-xl rounded-bl-sm px-3.5 py-2.5 mr-8 text-sm whitespace-pre-wrap break-words">
                    {t.status === "pending" || t.status === "running" ? (
                      <span className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {t.status === "running" ? (t.now || "Mythos arbeitet …") : "Wartet auf den PC …"}</span>
                    ) : (t.result || "(keine Antwort)")}
                  </div>
                </div>
              ))}
              <div ref={end} />
            </div>
            <div className="fixed bottom-0 left-0 right-0 border-t border-white/10 bg-background/95 backdrop-blur p-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] flex gap-2 max-w-md mx-auto">
              <Input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Nachricht an Mythos …"
                onKeyDown={(e) => { if (e.key === "Enter") void send(); }} />
              <Button onClick={() => send()} disabled={!prompt.trim() || !keys} size="icon" className="shrink-0 bg-gradient-primary text-primary-foreground hover:opacity-90">
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default CodeControl;
