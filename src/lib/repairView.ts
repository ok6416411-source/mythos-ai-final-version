// Mythos testet Ergebnisse selbst und bessert still nach. Der Nutzer soll davon nur EINE Fassung sehen, nicht jede
// kaputte Zwischenversion samt Prüfbericht. Reine Anzeigeregel: gilt live, für gespeicherte und für alte Chats.
type Row = { role: string; content?: string; status?: string; metadata?: { selfCheck?: boolean } | null };

/** hide = Zeilen, die nicht gezeigt werden; live = Zeile, deren bessere Fassung gerade im Hintergrund entsteht. */
export function repairView(rows: Row[], sending: boolean): { hide: Set<number>; live: number } {
  const hide = new Set<number>();
  let live = -1;
  rows.forEach((m, i) => {
    if (m.role !== "user" || !m.metadata?.selfCheck) return;
    hide.add(i);
    let before = i - 1;
    while (before >= 0 && rows[before].role !== "assistant") before--;
    const after = rows.findIndex((r, k) => k > i && r.role === "assistant");
    if (before < 0 || after < 0) return;
    if (sending && after === rows.length - 1) { hide.add(after); live = before; }
    // Kam nur Text ohne neue Datei, bleibt die Fassung davor stehen, sonst wäre das Ergebnis weg.
    else if (/```/.test(rows[after].content || "")) hide.add(before);
  });
  return { hide, live };
}
