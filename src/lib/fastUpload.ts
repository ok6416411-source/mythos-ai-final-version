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

/** Lädt eine Datei in den eigenen Ordner und gibt die öffentliche Adresse zurück. onProgress bekommt 0 bis 1. */
export async function uploadFast(file: File, folder: string, onProgress?: (part: number) => void): Promise<{ url: string; mime: string }> {
  const f = await shrinkPhoto(file);
  const safe = f.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "datei";
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe}`;
  const bucket = supabase.storage.from("chat-uploads");
  const url = bucket.getPublicUrl(path).data.publicUrl, mime = f.type || file.type;
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  // XMLHttpRequest statt fetch: nur damit meldet der Browser, wie viel schon hochgeladen ist.
  if (token && typeof XMLHttpRequest !== "undefined") {
    await new Promise<void>((done, fail) => {
      const x = new XMLHttpRequest();
      x.open("POST", url.replace("/object/public/", "/object/"));
      x.setRequestHeader("authorization", `Bearer ${token}`);
      x.setRequestHeader("apikey", import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
      x.setRequestHeader("content-type", mime || "application/octet-stream");
      x.setRequestHeader("cache-control", "max-age=31536000");
      x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
      x.onload = () => (x.status >= 200 && x.status < 300 ? done() : fail(new Error(`HTTP ${x.status}`)));
      x.onerror = () => fail(new Error("Verbindung unterbrochen"));
      x.send(f);
    });
    return { url, mime };
  }
  const { error } = await bucket.upload(path, f, { contentType: f.type || undefined, cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return { url, mime };
}
