// Einstellungen über das Konto abgleichen (Web ↔ Mythos Code ↔ iPhone): Design, Farbe, Stimme.
// Je Einstellung gewinnt die neueste Änderung. Läuft unsichtbar, nur wenn angemeldet.
import { useEffect } from "react";
import { useTheme } from "next-themes";
import { supabase } from "@/integrations/supabase/client";
import { COLOR_THEMES, applyColorTheme, getColorTheme, type ColorThemeId } from "@/lib/colorTheme";
import { VOICES, getVoice, setVoice } from "@/lib/mythosVoice";

type Entry = { value: unknown; at: number };
const SEEN = "mythos.sync.seen";
const readSeen = (): Record<string, Entry> => { try { return JSON.parse(localStorage.getItem(SEEN) || "{}"); } catch { return {}; } };
const writeSeen = (v: Record<string, Entry>) => { try { localStorage.setItem(SEEN, JSON.stringify(v)); } catch { /* egal */ } };

export default function AccountSync() {
  const { theme, setTheme } = useTheme();
  useEffect(() => {
    let off = false, busy = false;
    const run = async () => {
      if (busy || document.hidden) return;
      const { data: s } = await supabase.auth.getSession();
      if (!s.session || off) return;
      busy = true;
      try {
        const local: Record<string, unknown> = { theme: theme === "light" || theme === "dark" ? theme : undefined, colorTheme: getColorTheme(), voice: getVoice() };
        const seen = readSeen(), now = Date.now(), out: Record<string, Entry> = {};
        for (const [k, v] of Object.entries(local)) {
          if (v === undefined) continue;
          // Hier geändert, seit wir zuletzt abgeglichen haben → mit jetzt-Zeitstempel hochladen.
          if (!seen[k] || JSON.stringify(seen[k].value) !== JSON.stringify(v)) out[k] = { value: v, at: seen[k] ? now : 1 };
          else out[k] = seen[k];
        }
        const { data } = await supabase.functions.invoke("remote", { body: { kind: "state_put", settings: out } });
        const remote: Record<string, Entry> = (data && data.settings) || {};
        const next = { ...out };
        for (const [k, r] of Object.entries(remote)) {
          if (!r || (out[k] && r.at <= out[k].at)) continue;
          if (k === "theme" && (r.value === "light" || r.value === "dark")) setTheme(r.value);
          else if (k === "colorTheme" && COLOR_THEMES.some((t) => t.id === r.value)) applyColorTheme(r.value as ColorThemeId);
          else if (k === "voice" && VOICES.some((v) => v.id === r.value)) setVoice(String(r.value));
          else continue;
          next[k] = r;
        }
        writeSeen(next);
      } catch { /* nächstes Mal */ } finally { busy = false; }
    };
    const first = setTimeout(run, 2500);
    const t = setInterval(run, 90_000);
    const onVis = () => { if (!document.hidden) void run(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { off = true; clearTimeout(first); clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [theme, setTheme]);
  return null;
}
