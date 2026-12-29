// Aufträge aus dem Live-Anruf: Das Gespräch läuft weiter, die Coding-KI arbeitet im Hintergrund in einem eigenen Chat.
// Fertige Seiten und Spiele werden vorher ausprobiert und bei Fehlern nachgebessert (selfCheck.ts).
import { authHeader } from "@/lib/authHeader";
import { supabase } from "@/integrations/supabase/client";
import { kit } from "@/lib/mythosKit";
import { MAX_REPAIRS, checkAnswer, repairPrompt } from "@/lib/selfCheck";

type Msg = { role: "user" | "assistant" | "system"; content: unknown };

/** Eine Antwort der chat-Function als Stream. */
export async function streamChat(body: Record<string, unknown> & { messages: Msg[] }, signal?: AbortSignal, onText?: (full: string) => void): Promise<string> {
  const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`, {
    method: "POST", signal,
    headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, ...(await authHeader()) },
    body: JSON.stringify(body),
  });
  if (!resp.ok || !resp.body) {
    console.error("[chat]", resp.status, await resp.text().catch(() => ""));
    throw new Error(resp.status === 429 ? "Gerade zu viele Anfragen – sag es gleich nochmal." : "Mythos ist gerade nicht erreichbar.");
  }
  const reader = resp.body.getReader();
  const dec = new TextDecoder();
  let buf = "", full = "";
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, i).replace(/\r$/, ""); buf = buf.slice(i + 1);
      if (!line.startsWith("data: ")) continue;
      const j = line.slice(6).trim(); if (j === "[DONE]") continue;
      try { const c = JSON.parse(j).choices?.[0]?.delta?.content; if (c) { full += c; onText?.(full); } } catch { /* unvollständig */ }
    }
  }
  return full;
}

/** Ganze Antwort holen: Abgebrochenes wird behalten und fortgesetzt, Netzfehler werden wiederholt. */
async function complete(base: Record<string, unknown>, messages: Msg[], signal?: AbortSignal, onPart?: (t: string) => void): Promise<string> {
  let got = "", fails = 0;
  for (let leg = 0; leg < 12; leg++) {
    let part = "";
    try {
      await streamChat({ ...base, messages: got ? [...messages, { role: "assistant", content: got }, { role: "user", content: kit.CONTINUE }] : messages }, signal, (t) => { part = t; onPart?.(t); });
      got = got ? kit.joinCut(got, part) : part;
      if (got && !kit.cutOff(got)) return got;
    } catch (e) {
      if (signal?.aborted) throw e;
      if (part) got = got ? kit.joinCut(got, part) : part;
      if (++fails > 6) { if (got) return got; throw e; }
      await new Promise((r) => setTimeout(r, Math.min(30_000, 2_000 * fails)));
    }
  }
  return got;
}

type JobOpts = {
  /** Chat, aus dem man spricht: Dort liegt der Code, dorthin geht die Nachricht. Ohne: eigener neuer Chat. */
  chatId?: string | null;
  /** Was der Coder gerade tut. */
  onStep?: (step: string) => void;
  signal?: AbortSignal;
};
/** Nachrichten an denselben Chat laufen nacheinander. */
let line: Promise<unknown> = Promise.resolve();
export function runVoiceTask(task: string, userId: string, model: string, o: JobOpts = {}) {
  const run = line.then(() => work(task, userId, model, o));
  line = run.catch(() => undefined);
  return run;
}

async function work(task: string, userId: string, model: string, o: JobOpts): Promise<{ id: string | null; text: string; ok: boolean }> {
  let id: string | null = o.chatId ?? null;
  o.onStep?.("");
  const save = async (role: string, content: string, metadata: Record<string, unknown> = {}) => {
    if (id) await supabase.from("messages").insert([{ conversation_id: id, role, content, metadata: { ...metadata, voiceTask: true } }]);
  };
  try {
    let earlier: { role: "user" | "assistant"; content: string }[] = [];
    if (id) {
      const { data } = await supabase.from("messages").select("role,content").eq("conversation_id", id).order("created_at", { ascending: false }).limit(12);
      earlier = ((data as { role: string; content: string }[] | null) ?? []).filter((m) => (m.role === "user" || m.role === "assistant") && m.content).reverse() as typeof earlier;
    } else {
      const { data } = await supabase.from("conversations").insert({ user_id: userId, title: task.slice(0, 50), mode: "general" }).select("id").single();
      id = (data as { id: string } | null)?.id ?? null;
    }
    await save("user", task);
    const base = { userId, mode: "general", mythos: model };
    const code = [...earlier].reverse().find((m) => m.role === "assistant" && /```/.test(m.content))?.content ?? "";
    const engine = kit.enginePrompt(task, code, false, !!code);
    const messages: Msg[] = [...(engine ? [{ role: "system" as const, content: engine }] : []), ...kit.lastTurn([...earlier, { role: "user" as const, content: task }], { edits: !!code })];
    const step = (t: string) => o.onStep?.(/```/.test(t) ? "schreibt den Code" : "plant die Änderung");
    let answer = await complete(base, messages, o.signal, step), problems: string[] = [];
    // Bei Änderungen kommen nur die geänderten Stellen – daraus die ganze Datei zusammensetzen.
    const first = code ? kit.applyAnswer(answer, messages as { role: string; content: unknown }[]) : null;
    if (first?.applied) answer = first.text;
    for (let round = 1; round <= MAX_REPAIRS; round++) {
      problems = await checkAnswer(answer).catch(() => [] as string[]);
      if (!problems.length) break;
      messages.push({ role: "assistant", content: answer }, { role: "user", content: repairPrompt(problems, round) });
      o.onStep?.("testet und verbessert das Ergebnis");
      const next = await complete(base, kit.lastTurn(messages, { edits: true })), patch = kit.applyAnswer(next, messages);
      answer = patch ? (patch.applied ? patch.text : answer) : next;
    }
    await save("assistant", answer);
    return { id, text: answer, ok: !!answer };
  } catch (e) {
    if (o.signal?.aborted) { await save("assistant", "Gestoppt.").catch(() => undefined); return { id, text: "", ok: false }; }
    console.error("[voice] Auftrag", e);
    await save("assistant", "Der Auftrag aus dem Gespräch hat nicht geklappt: " + (e instanceof Error ? e.message : "Verbindung unterbrochen") + ". Schreib ihn hier noch einmal, dann mache ich weiter.").catch(() => undefined);
    return { id, text: "", ok: false };
  }
}
