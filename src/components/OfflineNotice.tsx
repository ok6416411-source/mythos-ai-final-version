import { useEffect } from "react";
import { toast } from "sonner";

/** Meldet Verbindungsabbrüche, damit niemand auf eine Antwort wartet, die nicht kommen kann. */
export default function OfflineNotice() {
  useEffect(() => {
    const ID = "mythos-offline";
    let wasOffline = false;
    const off = () => { wasOffline = true; toast.warning("Keine Internetverbindung", {
      id: ID, duration: Infinity,
      description: "Mythos braucht eine Verbindung für Antworten. Sobald du wieder online bist, kannst du weitermachen.",
    }); };
    const on = () => { if (!wasOffline) return; wasOffline = false; toast.dismiss(ID); toast.success("Wieder online", { duration: 2500 }); };
    if (!navigator.onLine) off();
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => { window.removeEventListener("offline", off); window.removeEventListener("online", on); };
  }, []);
  return null;
}
