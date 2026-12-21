// „Dein Mythos <Jahr>“ – Jahresrückblick im Story-Format wie Spotify Wrapped.
// Tippen rechts/links (oder Pfeiltasten) blättert, Gedrückthalten pausiert, jede Folie läuft von selbst weiter.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Download, Pause, Play, RotateCcw, Share2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { MONTHS, WEEKDAYS, computeWrapped, niceNumber, wrappedYear, type WConv, type WMsg, type WUsage, type Wrapped as W } from "@/lib/wrapped";

const SLIDE_MS = 6500;
const PAGE = 1000;

type Look = { bg: string; fg: string; accent: string };
const LOOKS: Look[] = [
  { bg: "#0d2b22", fg: "#f3ffe8", accent: "#c6f432" },
  { bg: "#2b1765", fg: "#fff3fb", accent: "#ff8fd8" },
  { bg: "#ff5a1f", fg: "#1c0d05", accent: "#fff1c9" },
  { bg: "#1d4ed8", fg: "#f2f6ff", accent: "#fde047" },
  { bg: "#111111", fg: "#f5f5f5", accent: "#c6f432" },
  { bg: "#ff4f9a", fg: "#1a0b2e", accent: "#1a0b2e" },
  { bg: "#f4ecd8", fg: "#1c1a14", accent: "#ff5a1f" },
];

async function pageAll<T>(q: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, cap: number): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < cap; from += PAGE) {
    const { data, error } = await q(from, from + PAGE - 1);
    if (error || !data) break;
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

async function loadWrapped(userId: string, year: number): Promise<W> {
  const start = new Date(year, 0, 1).toISOString(), end = new Date(year + 1, 0, 1).toISOString();
  const convs = await pageAll<WConv>((a, b) => supabase.from("conversations").select("id,title,created_at,updated_at")
    .eq("user_id", userId).gte("updated_at", start).order("created_at", { ascending: true }).range(a, b), 20_000);
  const ids = convs.map((c) => c.id);
  const msgs: WMsg[] = [];
  for (let i = 0; i < ids.length && msgs.length < 80_000; i += 80) {
    const chunk = ids.slice(i, i + 80);
    msgs.push(...await pageAll<WMsg>((a, b) => supabase.from("messages").select("created_at,role,conversation_id")
      .in("conversation_id", chunk).gte("created_at", start).lt("created_at", end).range(a, b), 20_000));
  }
  const usage = await pageAll<WUsage>((a, b) => supabase.from("mythos_token_usage").select("total_tokens,model,source,created_at")
    .eq("user_id", userId).gte("created_at", start).lt("created_at", end).range(a, b), 60_000);
  return computeWrapped(year, convs, msgs, usage);
}

/** Zählt beim Erscheinen von 0 auf den Wert hoch. */
function Count({ value, run, format = (n: number) => Math.round(n).toLocaleString("de-DE") }: { value: number; run: boolean; format?: (n: number) => string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run) { setN(0); return; }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(value); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1400);
      setN(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, run]);
  return <>{format(n)}</>;
}

const fmtDate = (iso: string) => new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("de-DE", { day: "numeric", month: "long" });

type Slide = { key: string; look: Look; body: (active: boolean) => ReactNode };

function Kicker({ children }: { children: ReactNode }) {
  return <div className="text-[13px] font-semibold uppercase tracking-[0.14em] opacity-75">{children}</div>;
}
function Big({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={"font-sans font-extrabold leading-[0.92] tracking-[-0.04em] " + className}>{children}</div>;
}
/** Ruhige geometrische Formen im Hintergrund, je Folie anders gedreht – ohne Verläufe. */
function Shapes({ look, seed }: { look: Look; seed: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="wr-float absolute rounded-full" style={{ width: 260, height: 260, background: look.accent, opacity: 0.9, right: -90 + (seed % 3) * 20, top: -80 + (seed % 2) * 40 }} />
      <div className="wr-float2 absolute" style={{ width: 150, height: 150, border: `14px solid ${look.accent}`, borderRadius: seed % 2 ? 36 : 999, right: -60, bottom: 40 + (seed % 4) * 18, opacity: 0.5 }} />
    </div>
  );
}

function buildSlides(w: W, name: string): Slide[] {
  const L = (i: number) => LOOKS[i % LOOKS.length];
  const s: Slide[] = [];
  s.push({ key: "intro", look: L(0), body: () => (
    <div className="flex h-full flex-col justify-end gap-5">
      <Kicker>{name ? `Für ${name}` : "Dein Jahresrückblick"}</Kicker>
      <Big className="text-[64px]">Dein<br />Mythos<br /><span style={{ color: L(0).accent }}>{w.year}</span></Big>
      <p className="max-w-[18rem] text-lg leading-snug opacity-85">Ein Jahr voller Fragen, Ideen und Code. Lass uns zurückschauen.</p>
    </div>
  ) });
  if (w.questions < 3) {
    s.push({ key: "empty", look: L(1), body: () => (
      <div className="flex h-full flex-col justify-center gap-4">
        <Big className="text-5xl">Dein Jahr fängt gerade erst an.</Big>
        <p className="text-lg opacity-85">Schreib Mythos ein paar Mal – dann gibt es hier deine Zahlen, Themen und Rekorde.</p>
      </div>
    ) });
    return s;
  }
  if (w.firstChat) s.push({ key: "first", look: L(6), body: () => (
    <div className="flex h-full flex-col justify-center gap-5">
      <Kicker>Alles fing an am {fmtDate(w.firstChat!.date)}</Kicker>
      <Big className="text-[44px]">„{w.firstChat!.title}“</Big>
      <p className="text-lg opacity-80">Das war dein erster Chat in diesem Jahr. Seitdem ist einiges passiert.</p>
    </div>
  ) });
  s.push({ key: "asks", look: L(1), body: (a) => (
    <div className="flex h-full flex-col justify-center gap-3">
      <Kicker>Du hast Mythos dieses Jahr</Kicker>
      <Big className="text-[88px] tabular-nums" ><span style={{ color: L(1).accent }}><Count value={w.questions} run={a} /></span></Big>
      <Big className="text-4xl">Fragen gestellt.</Big>
      <p className="mt-4 text-lg opacity-85">In {w.chats.toLocaleString("de-DE")} Chats, an {w.activeDays.toLocaleString("de-DE")} Tagen.</p>
    </div>
  ) });
  if (w.tokens > 0) s.push({ key: "tokens", look: L(3), body: (a) => (
    <div className="flex h-full flex-col justify-center gap-3">
      <Kicker>Zusammen haben wir</Kicker>
      <Big className="text-[72px] tabular-nums"><span style={{ color: L(3).accent }}><Count value={w.tokens} run={a} format={niceNumber} /></span></Big>
      <Big className="text-3xl">MythosAI-Tokens bewegt.</Big>
      {w.novels >= 0.5 && <p className="mt-4 text-lg opacity-90">Das sind ungefähr <b>{w.novels.toLocaleString("de-DE")} Romane</b> voller Text.</p>}
    </div>
  ) });
  if (w.topics.length) s.push({ key: "topics", look: L(4), body: (a) => (
    <div className="flex h-full flex-col justify-center gap-6">
      <div><Kicker>Deine Top-Themen</Kicker><Big className="mt-2 text-4xl">Darüber hast du am meisten geredet</Big></div>
      <ol className="space-y-4">
        {w.topics.map((t, i) => (
          <li key={t.label} className="wr-rise" style={{ animationDelay: `${a ? 150 + i * 160 : 0}ms` }}>
            <div className="flex items-baseline gap-3">
              <span className="w-7 text-2xl font-extrabold tabular-nums" style={{ color: L(4).accent }}>{i + 1}</span>
              <span className="text-2xl font-bold tracking-tight">{t.label}</span>
            </div>
            <div className="ml-10 mt-1.5 h-1.5 rounded-full bg-white/15">
              <div className="h-full rounded-full transition-[width] duration-1000 ease-out" style={{ width: a ? `${Math.max(6, t.share * 100)}%` : "0%", background: L(4).accent }} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  ) });
  if (w.topMonth) s.push({ key: "months", look: L(2), body: (a) => {
    const top = Math.max(...w.months, 1);
    return (
      <div className="flex h-full flex-col justify-center gap-6">
        <div><Kicker>Dein stärkster Monat</Kicker><Big className="mt-2 text-6xl">{MONTHS[w.topMonth!.month]}</Big>
          <p className="mt-3 text-lg opacity-85">{w.topMonth!.count.toLocaleString("de-DE")} Fragen in einem Monat.</p></div>
        <div className="flex h-40 items-end gap-1.5">
          {w.months.map((m, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
              <div className="w-full rounded-md transition-[height] duration-700 ease-out" style={{ height: a ? `${Math.max(4, (m / top) * 128)}px` : "4px", transitionDelay: `${i * 50}ms`, background: i === w.topMonth!.month ? L(2).fg : "rgba(0,0,0,.22)" }} />
              <span className="text-[10px] font-semibold opacity-70">{MONTHS[i].slice(0, 1)}</span>
            </div>
          ))}
        </div>
      </div>
    );
  } });
  s.push({ key: "rhythm", look: L(5), body: () => (
    <div className="flex h-full flex-col justify-center gap-4">
      <Kicker>Dein Rhythmus</Kicker>
      <Big className="text-6xl">{w.chronotype.title}</Big>
      <p className="text-xl leading-snug">{w.chronotype.line}</p>
      {w.peakHour !== null && <p className="mt-4 text-lg opacity-85">Am liebsten gegen {w.peakHour} Uhr{w.topWeekday !== null ? `, am häufigsten an einem ${WEEKDAYS[w.topWeekday]}` : ""}.</p>}
    </div>
  ) });
  s.push({ key: "records", look: L(0), body: (a) => (
    <div className="flex h-full flex-col justify-center gap-7">
      <Kicker>Deine Rekorde</Kicker>
      <div>
        <Big className="text-[64px] tabular-nums"><span style={{ color: L(0).accent }}><Count value={w.longestStreak} run={a} /></span> {w.longestStreak === 1 ? "Tag" : "Tage"}</Big>
        <p className="mt-1 text-lg opacity-85">am Stück mit Mythos – deine längste Serie.</p>
      </div>
      {w.topDay && <div><Big className="text-3xl">{fmtDate(w.topDay.date)}</Big><p className="mt-1 text-lg opacity-85">Dein vollster Tag: {w.topDay.count} Fragen.</p></div>}
      {w.longestChat && <div><Big className="text-2xl leading-tight">„{w.longestChat.title}“</Big><p className="mt-1 text-lg opacity-85">Dein längster Chat mit {w.longestChat.count} Fragen.</p></div>}
    </div>
  ) });
  if (w.places.length || w.models.length) s.push({ key: "where", look: L(3), body: () => (
    <div className="flex h-full flex-col justify-center gap-7">
      {w.places[0] && <div><Kicker>Am meisten warst du in</Kicker><Big className="mt-2 text-5xl">{w.places[0].label}</Big>
        <p className="mt-2 text-lg opacity-85">{Math.round(w.places[0].share * 100)} % deiner Tokens.{w.places[1] ? ` Danach: ${w.places.slice(1).map((p) => p.label).join(", ")}.` : ""}</p></div>}
      {w.models[0] && <div><Kicker>Dein Lieblingsmodell</Kicker><Big className="mt-2 text-5xl" ><span style={{ color: L(3).accent }}>{w.models[0].label}</span></Big></div>}
    </div>
  ) });
  s.push({ key: "persona", look: L(1), body: () => (
    <div className="flex h-full flex-col justify-center gap-5 text-center">
      <Kicker>Dein Mythos-Typ {w.year}</Kicker>
      <Big className="wr-pop text-[56px]"><span style={{ color: L(1).accent }}>{w.persona.title}</span></Big>
      <p className="mx-auto max-w-[18rem] text-xl leading-snug">{w.persona.line}</p>
    </div>
  ) });
  return s;
}

/** Zusammenfassung als Bild (1080 × 1920) zum Speichern und Teilen. */
function drawSummary(w: W, name: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 1080; c.height = 1920;
  const g = c.getContext("2d")!;
  const look = LOOKS[4];
  g.fillStyle = look.bg; g.fillRect(0, 0, 1080, 1920);
  g.fillStyle = look.accent; g.beginPath(); g.arc(980, 120, 260, 0, Math.PI * 2); g.fill();
  const font = (px: number, weight = 800) => `${weight} ${px}px Inter, "Segoe UI", system-ui, sans-serif`;
  g.fillStyle = look.fg; g.font = font(40, 600); g.fillText(name ? `${name}s Jahr mit Mythos` : "Mein Jahr mit Mythos", 90, 160);
  g.font = font(150); g.fillText("Mythos", 90, 400); g.fillStyle = look.accent; g.fillText(String(w.year), 90, 560);
  const stats: [string, string][] = [
    ["Fragen", w.questions.toLocaleString("de-DE")],
    ["Chats", w.chats.toLocaleString("de-DE")],
    ["Tage aktiv", w.activeDays.toLocaleString("de-DE")],
    ["Längste Serie", `${w.longestStreak} ${w.longestStreak === 1 ? "Tag" : "Tage"}`],
    ["Tokens", niceNumber(w.tokens)],
    ["Rhythmus", w.chronotype.title],
  ];
  stats.forEach(([k, v], i) => {
    const x = 90 + (i % 2) * 470, y = 720 + Math.floor(i / 2) * 210;
    g.fillStyle = "rgba(255,255,255,.6)"; g.font = font(34, 600); g.fillText(k, x, y);
    g.fillStyle = look.fg; g.font = font(72); g.fillText(v, x, y + 82, 430);
  });
  g.fillStyle = "rgba(255,255,255,.6)"; g.font = font(34, 600); g.fillText("Top-Themen", 90, 1400);
  g.fillStyle = look.fg; g.font = font(50, 700);
  w.topics.slice(0, 3).forEach((t, i) => g.fillText(`${i + 1}  ${t.label}`, 90, 1480 + i * 70));
  g.fillStyle = look.accent; g.font = font(58); g.fillText(w.persona.title, 90, 1760, 900);
  g.fillStyle = "rgba(255,255,255,.55)"; g.font = font(30, 600); g.fillText("mythos · Jahresrückblick", 90, 1850);
  return c;
}

export default function Wrapped() {
  const { user, profile } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const year = Number(params.get("jahr")) || wrappedYear();
  const [data, setData] = useState<W | null>(null);
  const [error, setError] = useState(false);
  const [i, setI] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const name = (profile?.display_name || "").trim().split(/\s+/)[0] || "";

  useEffect(() => {
    if (!user) return;
    let alive = true;
    loadWrapped(user.id, year).then((w) => alive && setData(w)).catch(() => alive && setError(true));
    return () => { alive = false; };
  }, [user, year]);

  const slides = useMemo(() => (data ? buildSlides(data, name) : []), [data, name]);
  const total = slides.length + 1; // + Zusammenfassung
  const last = i >= total - 1;

  const go = useCallback((d: number) => { setI((x) => Math.max(0, Math.min(total - 1, x + d))); setElapsed(0); }, [total]);

  // Automatisch weiter; auf der letzten Folie bleibt es stehen. Pause behält den Fortschritt der Folie.
  const elapsedRef = useRef(0);
  elapsedRef.current = elapsed;
  useEffect(() => {
    if (!data || paused || last) return;
    let raf = 0;
    const start = performance.now(), base = elapsedRef.current;
    const loop = (t: number) => {
      const e = base + (t - start);
      if (e >= SLIDE_MS) { go(1); return; }
      setElapsed(e);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [data, paused, i, last, go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "Escape") nav("/app");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, nav]);

  const holdTimer = useRef<number | null>(null);
  const held = useRef(false);
  const onDown = () => { held.current = false; holdTimer.current = window.setTimeout(() => { held.current = true; setPaused(true); }, 220); };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (held.current) { setPaused(false); return; }
    const r = e.currentTarget.getBoundingClientRect();
    go(e.clientX - r.left < r.width * 0.3 ? -1 : 1);
  };

  const [saved, setSaved] = useState(false);
  const saveImage = async (share: boolean) => {
    if (!data) return;
    const canvas = drawSummary(data, name);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/png"));
    if (!blob) return;
    const file = new File([blob], `mythos-${data.year}.png`, { type: "image/png" });
    if (share && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: `Mein Mythos ${data.year}` }); return; } catch { /* abgebrochen */ }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setSaved(true); setTimeout(() => setSaved(false), 1800);
  };

  const look = last ? LOOKS[4] : slides[i]?.look ?? LOOKS[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black">
      <style>{`
        @keyframes wrFloat{0%,100%{translate:0 0}50%{translate:-18px 22px}}
        @keyframes wrRise{from{opacity:0;translate:0 14px}to{opacity:1;translate:0 0}}
        @keyframes wrPop{0%{scale:.6;opacity:0}60%{scale:1.06;opacity:1}100%{scale:1}}
        @keyframes wrIn{from{opacity:0;translate:0 18px}to{opacity:1;translate:0 0}}
        .wr-float{animation:wrFloat 9s ease-in-out infinite}.wr-float2{animation:wrFloat 12s ease-in-out infinite reverse}
        .wr-rise{animation:wrRise .5s cubic-bezier(.2,.8,.2,1) both}.wr-pop{animation:wrPop .7s cubic-bezier(.34,1.56,.64,1) both}
        .wr-in{animation:wrIn .5s cubic-bezier(.2,.8,.2,1) both}
        @media (prefers-reduced-motion:reduce){.wr-float,.wr-float2,.wr-rise,.wr-pop,.wr-in{animation:none}}
      `}</style>
      <div
        className="relative h-[100dvh] w-full max-w-[460px] select-none overflow-hidden sm:h-[min(880px,94vh)] sm:rounded-[28px]"
        style={{ background: look.bg, color: look.fg, transition: "background .45s ease, color .45s ease" }}
      >
        {/* Fortschritt */}
        <div className="absolute inset-x-0 top-0 z-20 flex gap-1 px-3 pt-3">
          {Array.from({ length: data ? total : 1 }).map((_, k) => (
            <div key={k} className="h-[3px] flex-1 overflow-hidden rounded-full" style={{ background: "currentColor", opacity: 0.25 }}>
              <div className="h-full rounded-full" style={{ background: "currentColor", opacity: 1, width: k < i ? "100%" : k === i ? `${last ? 100 : (elapsed / SLIDE_MS) * 100}%` : "0%" }} />
            </div>
          ))}
        </div>
        <div className="absolute right-2 top-6 z-30 flex gap-1">
          {data && !last && (
            <button onClick={() => setPaused((p) => !p)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/10" aria-label={paused ? "Weiter" : "Pause"}>
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          )}
          <button onClick={() => nav("/app")} className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/10" aria-label="Schließen"><X className="h-5 w-5" /></button>
        </div>

        {!data ? (
          <div className="flex h-full flex-col justify-end gap-4 p-8 pb-16">
            <Big className="text-5xl">{error ? "Das hat nicht geklappt." : `Dein Mythos ${year}`}</Big>
            <p className="text-lg opacity-80">{error ? "Dein Rückblick konnte nicht geladen werden. Versuch es gleich nochmal." : "Wir zählen gerade deine Fragen, Themen und Rekorde zusammen …"}</p>
            {!error && <div className="h-1 w-40 overflow-hidden rounded-full bg-white/15"><div className="h-full w-1/3 animate-pulse rounded-full" style={{ background: look.accent }} /></div>}
          </div>
        ) : last ? (
          <div key="summary" className="wr-in flex h-full flex-col gap-5 overflow-y-auto p-7 pt-16">
            <Kicker>{name ? `${name}s Jahr` : "Dein Jahr"} in einem Bild</Kicker>
            <Big className="text-5xl">Mythos <span style={{ color: look.accent }}>{data.year}</span></Big>
            <div className="grid grid-cols-2 gap-x-5 gap-y-4">
              {([["Fragen", data.questions.toLocaleString("de-DE")], ["Chats", data.chats.toLocaleString("de-DE")], ["Tage aktiv", String(data.activeDays)], ["Längste Serie", `${data.longestStreak} ${data.longestStreak === 1 ? "Tag" : "Tage"}`], ["Tokens", niceNumber(data.tokens)], ["Rhythmus", data.chronotype.title]] as const).map(([k, v]) => (
                <div key={k}><div className="text-[13px] font-semibold opacity-60">{k}</div><div className="text-2xl font-extrabold tracking-tight">{v}</div></div>
              ))}
            </div>
            {data.topics.length > 0 && <div><div className="text-[13px] font-semibold opacity-60">Top-Themen</div>
              <ol className="mt-1 space-y-0.5 text-lg font-bold">{data.topics.slice(0, 3).map((t, k) => <li key={t.label}>{k + 1}. {t.label}</li>)}</ol></div>}
            <div className="text-3xl font-extrabold tracking-tight" style={{ color: look.accent }}>{data.persona.title}</div>
            <div className="mt-auto flex flex-wrap gap-2 pb-2">
              <button onClick={() => saveImage(true)} className="inline-flex h-11 items-center gap-2 rounded-full px-5 font-semibold" style={{ background: look.accent, color: look.bg }}>
                <Share2 className="h-4 w-4" />Teilen
              </button>
              <button onClick={() => saveImage(false)} className="inline-flex h-11 items-center gap-2 rounded-full bg-white/10 px-5 font-semibold">
                <Download className="h-4 w-4" />{saved ? "Gespeichert ✓" : "Bild speichern"}
              </button>
              <button onClick={() => { setI(0); setElapsed(0); }} className="inline-flex h-11 items-center gap-2 rounded-full bg-white/10 px-5 font-semibold">
                <RotateCcw className="h-4 w-4" />Nochmal
              </button>
            </div>
          </div>
        ) : (
          <div className="absolute inset-0" onPointerDown={onDown} onPointerUp={onUp} onPointerLeave={() => { if (held.current) setPaused(false); }}>
            <Shapes look={look} seed={i} />
            <div key={slides[i].key} className="wr-in relative z-10 h-full p-8 pb-14 pt-16">{slides[i].body(true)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
