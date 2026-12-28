// Schnell hochladen: Fotos vorher verkleinern (die KI sieht trotzdem alles), mehrere Dateien gleichzeitig.
import { supabase } from "@/integrations/supabase/client";

const MAX_SIDE = 1600;

/** Foto auf höchstens 1600 px verkleinern. GIF, SVG und schon kleine Bilder bleiben, wie sie sind. */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp|heic|heif|bmp|avif)$/i.test(file.type) || file.size < 350_000) return file;
  try {
    const img = await createImageBitmap(file);
    const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
    cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
    img.close();
    // WebP behält Durchsichtigkeit; Browser ohne WebP-Ausgabe liefern PNG, dann zählt nur die Größe.
    const blob = await new Promise<Blob | null>((done) => cv.toBlob(done, "image/webp", 0.82));
    if (!blob || blob.size >= file.size) return file;
    const ext = blob.type === "image/webp" ? ".webp" : ".png";
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ext, { type: blob.type });
  } catch { return file; }
}

/** Lädt eine Datei in den eigenen Ordner und gibt die öffentliche Adresse zurück. */
export async function uploadFast(file: File, folder: string): Promise<{ url: string; mime: string }> {
  const f = await shrinkPhoto(file);
  const safe = f.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "datei";
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe}`;
  const { error } = await supabase.storage.from("chat-uploads").upload(path, f, { contentType: f.type || undefined, cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return { url: supabase.storage.from("chat-uploads").getPublicUrl(path).data.publicUrl, mime: f.type || file.type };
}
