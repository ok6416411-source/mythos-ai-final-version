// Chatliste in der Seitenleiste: angepinnte Chats, Code-Sitzungen (Repo) und die Chats aus Mythos Code am PC.
// Alles kommt über das Konto (AccountSync.tsx); gleiches Format wie ChatPins/RepoBindings in der iPhone-App.
export type PcProject = { path: string; name: string; chats: { id: string; title: string; updated: number }[] };
export type ChatRow = { id: string; title: string; at: number; code: boolean; pc?: { project: string; chat: string; name: string } };
export type ChatFilter = "all" | "chat" | "code";

const PINS = "mythos.pinnedChats", REPOS = "mythos.repoChats", PC = "mythos.pcProjects", FILTER = "mythos.chatFilter";
const read = <T,>(k: string, fallback: T): T => { try { return (JSON.parse(localStorage.getItem(k) || "null") as T) ?? fallback; } catch { return fallback; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* Speicher blockiert */ } };

export function parsePins(v: unknown): string[] | null {
  try {
    const list = typeof v === "string" ? JSON.parse(v) : v;
    return Array.isArray(list) ? [...new Set(list.filter((x): x is string => typeof x === "string"))].slice(0, 100) : null;
  } catch { return null; }
}
export const packPins = (list: string[]) => JSON.stringify(parsePins(list) || []);
export const getPins = () => parsePins(read<unknown>(PINS, [])) || [];
export const setPins = (list: string[]) => { write(PINS, parsePins(list) || []); window.dispatchEvent(new Event("mythos-prefs")); };
export const togglePin = (id: string) => setPins(getPins().includes(id) ? getPins().filter((x) => x !== id) : [id, ...getPins()]);
export const mergePins = (account: string[], device: string[]) => [...account, ...device.filter((x) => !account.includes(x))];

/** Chats, die auf dem iPhone in einem Repo arbeiten (nur lesen). */
export const getRepoChats = (): string[] => read<string[]>(REPOS, []);
export function takeRepoChats(v: unknown) {
  try { write(REPOS, Object.keys(typeof v === "string" ? JSON.parse(v) : {})); } catch { /* unlesbar: alte Liste behalten */ }
}

export const getPcProjects = (): PcProject[] => read<PcProject[]>(PC, []);
export function takePcProjects(v: unknown) {
  if (!Array.isArray(v)) return;
  write(PC, v.filter((p) => p && typeof p.path === "string").map((p) => ({
    path: p.path, name: String(p.name || p.path).slice(0, 80),
    chats: (Array.isArray(p.chats) ? p.chats : []).filter((c: { id?: unknown }) => typeof c?.id === "string")
      .map((c: { id: string; title?: string; updated?: number }) => ({ id: c.id, title: String(c.title || "Chat").slice(0, 120), updated: Number(c.updated) || 0 })),
  })));
}
export const clearChatList = () => { for (const k of [PINS, REPOS, PC]) try { localStorage.removeItem(k); } catch { /* egal */ } };

export const getChatFilter = () => read<ChatFilter>(FILTER, "all");
export const setChatFilter = (f: ChatFilter) => write(FILTER, f);

/** Eine Liste aus Chats und PC-Chats, neueste zuerst; Angepinntes steht getrennt in der Reihenfolge des Nutzers. */
export function chatRows(
  convs: { id: string; title: string; mode: string; updated_at: string }[],
  o: { pc?: PcProject[]; repos?: string[]; pins?: string[]; filter?: ChatFilter } = {},
): { pinned: ChatRow[]; recent: ChatRow[] } {
  const repos = new Set(o.repos || []), pins = o.pins || [], filter = o.filter || "all";
  const own = convs.map((c): ChatRow => ({ id: c.id, title: c.title, at: Date.parse(c.updated_at) || 0, code: c.mode === "code" || repos.has(c.id) }));
  const pc = (o.pc || []).flatMap((p) => p.chats.map((c): ChatRow => ({
    id: `pc:${p.path}|${c.id}`, title: c.title, at: c.updated, code: true, pc: { project: p.path, chat: c.id, name: p.name },
  })));
  const all = pc.length ? [...own, ...pc].sort((a, b) => b.at - a.at) : own;
  return {
    pinned: pins.map((id) => all.find((r) => r.id === id)).filter((r): r is ChatRow => !!r),
    recent: all.filter((r) => !pins.includes(r.id) && (filter === "all" || r.code === (filter === "code"))),
  };
}
