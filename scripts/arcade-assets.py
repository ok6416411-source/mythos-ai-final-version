"""Erzeugt App-Icon (kippende Dominosteine) und Soundeffekte für Chaos Arcade."""
import json
import math
import random
import struct
import sys
import wave
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

S = 1024


def icon():
    img = Image.new("RGB", (S, S))
    px = img.load()
    top, bottom = (120, 40, 220), (255, 90, 120)
    for y in range(S):
        t = y / S
        for x in range(S):
            u = min(1, t * 0.85 + (x / S) * 0.25)
            px[x, y] = tuple(int(top[i] + (bottom[i] - top[i]) * u) for i in range(3))
    glow = Image.new("L", (S, S), 0)
    ImageDraw.Draw(glow).ellipse((S * 0.55, S * 0.1, S * 1.1, S * 0.62), fill=170)
    img.paste(Image.new("RGB", (S, S), (255, 214, 90)), mask=glow.filter(ImageFilter.GaussianBlur(110)))
    # Boden
    d = ImageDraw.Draw(img)
    d.rectangle((0, S * 0.8, S, S), fill=(40, 20, 80))
    # Dominosteine, von links nach rechts immer stärker gekippt
    w, h = 92, 330
    for i in range(5):
        angle = [0, 0, 8, 30, 62][i]
        tile = Image.new("RGBA", (w + 40, h + 40), (0, 0, 0, 0))
        td = ImageDraw.Draw(tile)
        td.rounded_rectangle((20, 20, 20 + w, 20 + h), 22, fill=(255, 250, 240, 255), outline=(30, 20, 50, 255), width=10)
        td.line((30, 20 + h / 2, 10 + w, 20 + h / 2), fill=(30, 20, 50, 255), width=8)
        for cy in (20 + h * 0.25, 20 + h * 0.75):
            td.ellipse((20 + w / 2 - 15, cy - 15, 20 + w / 2 + 15, cy + 15), fill=(30, 20, 50, 255))
        rot = tile.rotate(-angle, resample=Image.Resampling.BICUBIC, expand=True)
        # Drehpunkt: rechte untere Ecke auf dem Boden
        bx = 150 + i * 165
        rad = math.radians(angle)
        cx = bx + (w / 2) * math.cos(rad) - (-h / 2) * math.sin(rad) - w / 2 * 0 + (h / 2) * math.sin(rad)
        cy = S * 0.8 - h / 2 * math.cos(rad) - (w / 2) * math.sin(rad) * 0
        img.paste(rot, (int(cx - rot.width / 2), int(cy - rot.height / 2)), rot)
    # Funken
    rnd = random.Random(3)
    for _ in range(26):
        x, y, r = rnd.randint(620, 980), rnd.randint(260, 720), rnd.randint(6, 16)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 230, 120))
    return img


def write_icons(dest: Path):
    img = icon()
    manifest = json.loads((dest / "Contents.json").read_text())
    for entry in manifest["images"]:
        size = round(float(entry["size"].split("x")[0]) * float(entry["scale"].rstrip("x")))
        img.resize((size, size), Image.Resampling.LANCZOS).save(dest / entry["filename"])
    img.save(dest / "icon-1024.png")


RATE = 22050


def save(path: Path, samples):
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, s)) * 30000)) for s in samples))


def sounds(dest: Path):
    rnd = random.Random(7)
    n = int(RATE * 0.045)  # Klack: kurzer, harter Holz-Klick
    save(dest / "click.wav", [(rnd.uniform(-1, 1) * 0.5 + math.sin(i / RATE * 2 * math.pi * 1900) * 0.6) * math.exp(-i / (RATE * 0.006)) for i in range(n)])
    n = int(RATE * 0.7)  # Bumm
    lp, out = 0.0, []
    for i in range(n):
        lp += (rnd.uniform(-1, 1) - lp) * 0.08
        out.append((lp * 3 + math.sin(i / RATE * 2 * math.pi * (70 - 40 * i / n)) * 0.8) * math.exp(-i / (RATE * 0.18)))
    save(dest / "boom.wav", out)
    n = int(RATE * 0.12)  # Pop beim Treffer
    ph, out = 0.0, []
    for i in range(n):
        ph += 2 * math.pi * (500 + 900 * i / n) / RATE
        out.append(math.sin(ph) * 0.7 * math.exp(-i / (RATE * 0.04)))
    save(dest / "pop.wav", out)
    n = int(RATE * 0.9)  # Raketen-Zischen
    lp, out = 0.0, []
    for i in range(n):
        lp += (rnd.uniform(-1, 1) - lp) * 0.35
        env = min(1, i / (RATE * 0.05)) * math.exp(-i / (RATE * 0.5))
        out.append(lp * 1.4 * env)
    save(dest / "whoosh.wav", out)
    out = []  # Sieg-Fanfare
    for k, f in enumerate([523, 659, 784, 1047]):
        m = int(RATE * (0.11 if k < 3 else 0.4))
        out += [math.sin(2 * math.pi * f * i / RATE) * 0.5 * math.exp(-i / (RATE * (0.08 if k < 3 else 0.25))) for i in range(m)]
    save(dest / "win.wav", out)
    n = int(RATE * 0.05)  # Setzen
    save(dest / "place.wav", [math.sin(2 * math.pi * 880 * i / RATE) * 0.35 * math.exp(-i / (RATE * 0.012)) for i in range(n)])


if __name__ == "__main__":
    base = Path(sys.argv[1])
    write_icons(base / "Assets.xcassets" / "AppIcon.appiconset")
    sounds(base / "Sounds")
