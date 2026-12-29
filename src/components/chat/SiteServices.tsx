// Unter einer fertigen Website: Welcher Dienst würde ihr helfen? Höchstens zwei Zeilen, ein Klick zum Verbinden oder Einrichten.
import { useState } from "react";
import { X } from "lucide-react";
import ConnectorLogo from "@/components/chat/ConnectorLogo";
import { SMART_UI_SEND } from "@/components/chat/SmartUI";
import { kit } from "@/lib/mythosKit";

type Props = { /** Alles, was der Nutzer in diesem Chat geschrieben hat. */ ask: string; answer: string; connected: { name: string }[]; onConnect: (name: string) => void };

export default function SiteServices({ ask, answer, connected, onConnect }: Props) {
  const [gone, setGone] = useState(false);
  if (gone || !kit.usesSite(answer)) return null;
  const list = kit.siteServices(ask, connected, kit.langOf(ask), answer);
  if (!list.length) return null;
  return (
    <div className="not-prose mt-3 max-w-xl rounded-xl border border-border bg-card" data-testid="site-services">
      <div className="flex items-center justify-between py-1.5 pl-3.5 pr-1.5">
        <span className="text-xs text-muted-foreground">Passt zu deiner Website</span>
        <button onClick={() => setGone(true)} aria-label="Vorschläge ausblenden" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"><X className="h-3.5 w-3.5" /></button>
      </div>
      {list.map((s) => (
        <div key={s.id} className="flex items-center gap-3 border-t border-border px-3.5 py-2.5">
          <ConnectorLogo id={s.id} name={s.name} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">{s.name}</div>
            <div className="text-xs leading-snug text-muted-foreground">{s.why}</div>
          </div>
          <button onClick={() => (s.connected ? window.dispatchEvent(new CustomEvent(SMART_UI_SEND, { detail: s.ask })) : onConnect(s.name))}
            className="shrink-0 rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:opacity-90">
            {s.connected ? "Einrichten" : "Verbinden"}
          </button>
        </div>
      ))}
    </div>
  );
}
