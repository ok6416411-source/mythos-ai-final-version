import { useEffect, useRef } from "react";
import type { Song, SongSpec } from "@/lib/musik";

/** Ein Song im Chat. Neue Songs starten von selbst, ältere werden erst beim Abspielen berechnet. */
export default function SongPlayer({ song, onSpec }: { song: Song; onSpec?: (spec: SongSpec) => void }) {
  const host = useRef<HTMLDivElement>(null), change = useRef(onSpec), first = useRef(song);
  change.current = onSpec;
  useEffect(() => {
    let gone = false, player: { stop(): void } | null = null;
    void import("@/lib/musik").then(({ mountSong, songSpec }) => {
      if (gone || !host.current) return;
      const s = first.current, fresh = !!s.createdAt && Date.now() - s.createdAt < 60_000;
      player = mountSong(host.current, { spec: s.spec ?? songSpec(s.prompt, { seconds: s.duration }), fresh, lazy: !fresh, onSpec: (x) => change.current?.(x) });
    });
    return () => { gone = true; player?.stop(); };
  }, []);
  return <div ref={host} className="my-3 min-h-[9.5rem] w-full max-w-[30rem] [--mk-accent:hsl(var(--primary))] [--mk-on:hsl(var(--primary-foreground))]" />;
}
