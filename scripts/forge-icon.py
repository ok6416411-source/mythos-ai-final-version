"""Zeichnet das App-Icon von Forge (Flamme auf glühendem Hintergrund) in allen iPhone-Größen."""
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

S = 1024


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


FLAME = [  # Kubische Bézier-Segmente einer Flamme (1024er Raster), Spitze leicht nach rechts
    ((512, 905), (330, 905), (225, 780), (240, 620)),
    ((240, 620), (252, 490), (340, 420), (365, 300)),
    ((365, 300), (420, 360), (445, 410), (455, 465)),
    ((455, 465), (475, 330), (560, 220), (605, 105)),
    ((605, 105), (650, 260), (770, 330), (792, 520)),
    ((792, 520), (815, 700), (720, 905), (512, 905)),
]


def flame_points(cx, cy, w, h, steps=40):
    """Flamme, skaliert auf Breite w / Höhe h um den Mittelpunkt (cx, cy)."""
    pts = []
    for p0, p1, p2, p3 in FLAME:
        for i in range(steps):
            t = i / steps
            x = (1 - t) ** 3 * p0[0] + 3 * (1 - t) ** 2 * t * p1[0] + 3 * (1 - t) * t * t * p2[0] + t ** 3 * p3[0]
            y = (1 - t) ** 3 * p0[1] + 3 * (1 - t) ** 2 * t * p1[1] + 3 * (1 - t) * t * t * p2[1] + t ** 3 * p3[1]
            pts.append((cx + (x - 516) / 575 * w, cy + (y - 505) / 800 * h))
    return pts


def draw():
    img = Image.new("RGB", (S, S))
    px = img.load()
    top, bottom = (255, 140, 40), (200, 40, 10)
    for y in range(S):
        for x in range(S):
            d = math.hypot(x - S * 0.5, y - S * 0.62) / (S * 0.8)
            t = min(1, y / S * 0.7 + d * 0.5)
            px[x, y] = lerp(top, bottom, t)
    glow = Image.new("L", (S, S), 0)
    ImageDraw.Draw(glow).ellipse((S * 0.18, S * 0.3, S * 0.82, S * 0.94), fill=150)
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    img.paste(Image.new("RGB", (S, S), (255, 214, 90)), mask=glow)

    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).polygon(flame_points(S * 0.5, S * 0.54, S * 0.6, S * 0.8), fill=(90, 20, 0, 120))
    shadow = shadow.filter(ImageFilter.GaussianBlur(28))
    img.paste(shadow, (0, 24), shadow)
    d.polygon(flame_points(S * 0.5, S * 0.52, S * 0.6, S * 0.8), fill=(255, 255, 255, 255))
    d.polygon(flame_points(S * 0.5, S * 0.64, S * 0.36, S * 0.48), fill=(255, 176, 40, 255))
    d.polygon(flame_points(S * 0.5, S * 0.73, S * 0.17, S * 0.22), fill=(255, 238, 170, 255))
    img.paste(layer, (0, 0), layer)
    return img


def main(dest: Path):
    icon = draw()
    manifest = json.loads((dest / "Contents.json").read_text())
    for entry in manifest["images"]:
        size = round(float(entry["size"].split("x")[0]) * float(entry["scale"].rstrip("x")))
        icon.resize((size, size), Image.Resampling.LANCZOS).save(dest / entry["filename"])
    icon.save(dest / "icon-1024.png")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
