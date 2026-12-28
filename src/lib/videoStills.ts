// Standbilder aus einem Video als ein Bild (12 Momente mit Zeit): Kann der Server das Video gerade nicht ansehen,
// sieht Mythos trotzdem, was darin passiert.
const COLS = 4, ROWS = 3;

const once = (el: HTMLVideoElement, ok: string, ms = 8000) => new Promise<void>((done, fail) => {
  const t = setTimeout(() => fail(new Error("Zeit um")), ms);
  el.addEventListener(ok, () => { clearTimeout(t); done(); }, { once: true });
  el.addEventListener("error", () => { clearTimeout(t); fail(new Error("Video nicht lesbar")); }, { once: true });
});

export async function videoStills(file: File): Promise<File | null> {
  const src = URL.createObjectURL(file), v = document.createElement("video");
  try {
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = src;
    if (v.readyState < 2) await once(v, "loadeddata");
    const n = COLS * ROWS, w = 400, h = Math.round(w * (v.videoHeight / v.videoWidth || 0.5625));
    if (!Number.isFinite(v.duration) || !v.videoWidth) return null;
    const cv = document.createElement("canvas"); cv.width = COLS * w; cv.height = ROWS * h;
    const c = cv.getContext("2d")!;
    for (let i = 0; i < n; i++) {
      const t = (v.duration * (i + 0.5)) / n, x = (i % COLS) * w, y = Math.floor(i / COLS) * h;
      const seen = once(v, "seeked", 4000); v.currentTime = t; await seen;
      c.drawImage(v, x, y, w, h);
      c.fillStyle = "rgba(0,0,0,.65)"; c.fillRect(x, y, 64, 22);
      c.fillStyle = "#fff"; c.font = "bold 15px sans-serif"; c.fillText(t.toFixed(1) + " s", x + 6, y + 16);
    }
    const blob = await new Promise<Blob | null>((done) => cv.toBlob(done, "image/jpeg", 0.8));
    return blob && new File([blob], file.name.replace(/\.[^.]+$/, "") + "-standbilder.jpg", { type: "image/jpeg" });
  } catch { return null; } finally { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(src); }
}
export const STILLS_NOTE = "\n[Das nächste Bild sind 12 Standbilder mit Zeitangabe aus dem Video davor. Kannst du das Video selbst nicht ansehen, beantworte die Frage damit, statt aufzugeben. Töne und schnelle Bewegungen fehlen darin.]";
