// Musik auf der Website: die Engine (mythos-code-shared/musikkit.js) komponiert im Browser, der Player ist überall derselbe.
import "@/lib/mythos-code-shared/musikkit.js";
import "@/lib/mythos-code-shared/musikui.js";

export type SongSpec = { v: number; genre: string; label: string; bpm: number; key: number; mode: "min" | "maj"; keyName: string; seconds: number; seed: number; title: string; noDrums?: boolean; wantsVocals?: boolean };
export type Song = { prompt: string; spec?: SongSpec; title?: string; duration?: number; createdAt?: number };
type Player = { pause(): void; stop(): void };
type MountOptions = { spec: SongSpec; fresh?: boolean; lazy?: boolean; onSpec?: (s: SongSpec) => void };
const w = window as unknown as {
  MythosMusik: { spec(wish: string, o?: { seconds?: number; salt?: string; from?: SongSpec }): SongSpec };
  MythosMusikUI: { mount(el: HTMLElement, o: MountOptions): Player };
};

export const songSpec = (prompt: string, o: { seconds?: number; from?: SongSpec } = {}): SongSpec => w.MythosMusik.spec(prompt, { ...o, salt: String(Date.now()) });
export const mountSong = (el: HTMLElement, o: MountOptions): Player => w.MythosMusikUI.mount(el, o);
