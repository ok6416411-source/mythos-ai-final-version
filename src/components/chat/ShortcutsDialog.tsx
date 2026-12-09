import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
const MOD = isMac ? "⌘" : "Strg";

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["Enter"], label: "Nachricht senden" },
  { keys: ["Umschalt", "Enter"], label: "Neue Zeile" },
  { keys: ["/"], label: "Befehle anzeigen (am Anfang der Nachricht)" },
  { keys: [MOD, "K"], label: "Chats durchsuchen" },
  { keys: [MOD, "Umschalt", "O"], label: "Neuer Chat" },
  { keys: [MOD, "."], label: "Vorschau ein- und ausblenden" },
  { keys: [MOD, "/"], label: "Diese Übersicht" },
  { keys: ["Esc"], label: "Dialog oder Menü schließen" },
];

export default function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Tastenkürzel</DialogTitle>
          <DialogDescription>Schneller arbeiten im Chat.</DialogDescription>
        </DialogHeader>
        <dl className="divide-y divide-border text-sm">
          {SHORTCUTS.map(s => (
            <div key={s.label} className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">{s.label}</dt>
              <dd className="flex shrink-0 items-center gap-1">
                {s.keys.map(k => <kbd key={k} className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">{k}</kbd>)}
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
