// Echte KI-Bilder über AI Create (kostenlos, ohne Konto). Der Browser fragt direkt an und speichert das Ergebnis
// bei den Chat-Dateien des Nutzers; angezeigt wird es wie jedes andere erzeugte Bild.
import { supabase } from "@/integrations/supabase/client";
import { askChat } from "@/lib/chatTitle";
import { kit, type Photo } from "@/lib/mythosKit";

export type MadeImage = { url: string; prompt: string } | { error: string };

/** Foto fürs Bearbeiten verkleinern: JPEG, lange Seite höchstens 1024, Kanten durch 16 teilbar. */
async function readPhoto(url: string): Promise<Photo> {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
  const side = (v: number) => Math.max(256, Math.round((v * k) / 16) * 16);
  const c = document.createElement("canvas");
  c.width = side(bmp.width); c.height = side(bmp.height);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = "high"; g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  let data = c.toDataURL("image/jpeg", 0.92);
  if (data.length > 2_900_000) data = c.toDataURL("image/jpeg", 0.75);
  return { data, width: c.width, height: c.height };
}

/** Aus dem Wunsch (und dem Verlauf) einen guten englischen Bild-Prompt machen; im Zweifel bleibt der Wunsch. */
export async function writeImagePrompt(wish: { mode: string; prompt: string }, recent: string): Promise<string> {
  const answer = await Promise.race([
    askChat(kit.imagePromptAsk(wish, recent), "Gib nur den englischen Text aus.").catch(() => ""),
    new Promise<string>((r) => setTimeout(() => r(""), 9000)),
  ]);
  return kit.imagePromptFrom(answer, wish);
}

/** Bild erstellen oder bearbeiten. `prompt` ist schon fertig (Englisch), `label` steht später am Bild. */
export async function makeImage(o: { mode: string; prompt: string; width?: number; height?: number; photoUrl?: string; label?: string }, userId: string, signal?: AbortSignal): Promise<MadeImage> {
  let photo: Photo | undefined;
  if (o.mode === "edit") {
    if (!o.photoUrl) return { error: "Zum Bearbeiten brauche ich ein Bild. Häng eins an und schreib dazu, was sich ändern soll." };
    try { photo = await readPhoto(o.photoUrl); } catch { return { error: "Dieses Bildformat kann ich nicht öffnen. Nimm am besten JPG oder PNG." }; }
  }
  const r = await kit.createImage({ mode: o.mode, prompt: o.prompt, width: o.width, height: o.height, photo }, { signal });
  if (!r.image) return { error: r.error === "aborted" ? "Abgebrochen." : kit.imageError(r, o.mode, o.prompt, o.label) };
  const bytes = Uint8Array.from(atob(r.image.data.replace(/^data:[^,]*,/, "")), (c) => c.charCodeAt(0));
  const ext = /webp/.test(r.image.mimeType) ? "webp" : /jpe?g/.test(r.image.mimeType) ? "jpg" : "png";
  const path = `${userId}/${Date.now()}-mythos-bild.${ext}`;
  const { error } = await supabase.storage.from("chat-uploads").upload(path, new Blob([bytes], { type: r.image.mimeType }), { contentType: r.image.mimeType });
  if (error) return { error: "Das Bild ist fertig, konnte aber nicht gespeichert werden. Versuch es bitte noch einmal." };
  return { url: supabase.storage.from("chat-uploads").getPublicUrl(path).data.publicUrl, prompt: o.label || o.prompt };
}
