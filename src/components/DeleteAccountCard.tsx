import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const CONFIRM = "KONTO LÖSCHEN";

/** Konto endgültig löschen (DSGVO Art. 17) – mit getippter Bestätigung. */
export default function DeleteAccountCard() {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("delete-account", { body: { confirm: CONFIRM } });
    setBusy(false);
    if (error || !data?.ok) {
      let msg = data?.error as string | undefined;
      const ctx = (error as { context?: Response } | null)?.context;
      if (!msg && ctx && typeof ctx.json === "function") msg = (await ctx.json().catch(() => null))?.error;
      toast.error("Konto nicht gelöscht", { description: msg || "Bitte versuch es später noch einmal." });
      return;
    }
    setOpen(false);
    try { localStorage.removeItem("mythos.weatherPlace"); sessionStorage.removeItem("mythos.chatDraft"); } catch { /* egal */ }
    // Das Login gibt es nicht mehr: nur die lokale Sitzung beenden.
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    toast.success("Dein Konto wurde gelöscht.");
    nav("/", { replace: true });
  };

  return (
    <div className="mt-8">
      <h2 className="px-1 mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">Konto löschen</h2>
      <Card className="p-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="flex-1 text-sm text-muted-foreground">
          Löscht dein Konto mit allen Chats, Erinnerungen, Personas, API-Keys und Einstellungen endgültig. Das lässt sich nicht rückgängig machen.
        </p>
        <AlertDialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setText(""); }}>
          <AlertDialogTrigger asChild>
            <Button variant="outline" className="shrink-0 border-destructive/50 text-red-700 hover:bg-destructive/10 hover:text-red-800 dark:text-red-400 dark:hover:text-red-300">
              <Trash2 className="h-4 w-4 mr-1.5" aria-hidden /> Konto löschen
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Konto wirklich löschen?</AlertDialogTitle>
              <AlertDialogDescription>
                Alle deine Daten bei Mythos AI werden sofort und endgültig gelöscht. Ein laufendes Abo musst du vorher bei PayPal kündigen.
                Tippe zur Bestätigung <strong className="text-foreground">{CONFIRM}</strong> ein.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !busy && text.trim().toUpperCase() === CONFIRM) remove(); }} placeholder={CONFIRM} aria-label="Bestätigung" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Abbrechen</AlertDialogCancel>
              <Button variant="destructive" disabled={busy || text.trim().toUpperCase() !== CONFIRM} onClick={remove}>
                {busy ? "Wird gelöscht…" : "Endgültig löschen"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Card>
    </div>
  );
}
