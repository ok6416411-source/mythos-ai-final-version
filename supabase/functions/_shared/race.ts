// Wettrennen zwischen Anbietern – mit Vorrang für die besseren.
// Vorher gewann immer das erste Wort, also praktisch immer das kleinste Modell. Bei schweren Aufgaben zählt aber
// das Ergebnis: Hier wird eine schnelle Antwort kurz festgehalten und bekommt erst den Zuschlag, wenn bis zum Ende
// des Zeitfensters kein besserer Anbieter geliefert hat (oder alle besseren ausgefallen sind).
// Ohne Zeitfenster (0) gewinnt wie bisher einfach der Erste.

export type Runner = {
  /** 0 = am besten. */
  rank: number;
  run: (signal: AbortSignal) => Promise<Response | null>;
};

export function rankedRace(runners: Runner[], windowMs: number, onWin?: (rank: number, ms: number) => void): Promise<Response | null> {
  if (!runners.length) return Promise.resolve(null);
  return new Promise((resolve) => {
    const t0 = Date.now();
    const ctls = runners.map(() => new AbortController());
    const open = new Set(runners.map((_, i) => i));
    const ready = new Map<number, Response>();
    let lastBad: Response | null = null, done = false, late = windowMs <= 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (winner: number | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      ctls.forEach((c, i) => { if (i !== winner) c.abort(); });
      for (const [i, r] of ready) if (i !== winner) r.body?.cancel().catch(() => {});
      if (winner === null) return resolve(lastBad);
      onWin?.(runners[winner].rank, Date.now() - t0);
      resolve(ready.get(winner)!);
    };
    const check = () => {
      if (done) return;
      let best: number | null = null;
      for (const i of ready.keys()) if (best === null || runners[i].rank < runners[best].rank) best = i;
      if (best === null) { if (!open.size) finish(null); return; }
      const better = [...open].some((i) => runners[i].rank < runners[best!].rank);
      if (late || !better) finish(best);
    };

    if (!late) timer = setTimeout(() => { late = true; check(); }, windowMs);
    runners.forEach((x, i) => {
      x.run(ctls[i].signal).then((r) => {
        open.delete(i);
        if (done) { r?.body?.cancel().catch(() => {}); return; }
        if (r?.ok) ready.set(i, r); else if (r) lastBad = r;
        check();
      }, () => { open.delete(i); check(); });
    });
  });
}

/** Merkt sich, ob die starken Anbieter gerade rechtzeitig liefern. Verpassen sie das Fenster, wird es kürzer –
 *  so kostet ein ausgefallener Anbieter nicht bei jedem Arbeitsschritt wieder die volle Wartezeit. */
export function strongWindow(fullMs: number, forgetMs = 180_000) {
  let misses = 0, at = 0;
  return {
    ms(now = Date.now()): number {
      if (now - at > forgetMs) misses = 0;
      return Math.round(fullMs / 2 ** Math.min(misses, 3));
    },
    report(rank: number, now = Date.now()) { misses = rank === 0 ? 0 : misses + 1; at = now; },
  };
}
