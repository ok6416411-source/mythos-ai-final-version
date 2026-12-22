"""App-Icon und Farben für Zapper (Steuerkreuz mit leuchtender OK-Taste)."""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

S = 1024
ACCENT = (255, 106, 61)


def icon():
    big = S * 2
    img = Image.new("RGB", (big, big))
    d = ImageDraw.Draw(img)
    for y in range(big):
        t = y / big
        d.line((0, y, big, y), fill=tuple(int(a + (b - a) * t) for a, b in zip((44, 47, 57), (15, 16, 20))))
    c = big / 2
    shadow = Image.new("L", (big, big), 0)
    ImageDraw.Draw(shadow).ellipse((c - 700, c - 650, c + 700, c + 750), fill=150)
    img.paste((0, 0, 0), mask=shadow.filter(ImageFilter.GaussianBlur(60)))
    d = ImageDraw.Draw(img)
    d.ellipse((c - 700, c - 700, c + 700, c + 700), fill=(246, 246, 248))
    glow = Image.new("L", (big, big), 0)
    ImageDraw.Draw(glow).ellipse((c - 300, c - 300, c + 300, c + 300), fill=120)
    img.paste(ACCENT, mask=glow.filter(ImageFilter.GaussianBlur(50)))
    d = ImageDraw.Draw(img)
    d.ellipse((c - 265, c - 265, c + 265, c + 265), fill=ACCENT)
    # Vier Pfeile
    for dx, dy in ((0, -1), (1, 0), (0, 1), (-1, 0)):
        cx, cy, a = c + dx * 480, c + dy * 480, 72
        tip = (cx + dx * a * 0.6, cy + dy * a * 0.6)
        left = (cx - dx * a * 0.4 - dy * a, cy - dy * a * 0.4 + dx * a)
        right = (cx - dx * a * 0.4 + dy * a, cy - dy * a * 0.4 - dx * a)
        d.line((left, tip, right), fill=(40, 42, 50), width=52, joint="curve")
        for p in (left, tip, right):
            d.ellipse((p[0] - 26, p[1] - 26, p[0] + 26, p[1] + 26), fill=(40, 42, 50))
    return img.resize((S, S), Image.Resampling.LANCZOS)


def color(rgb, dark=None):
    def entry(value, look=None):
        out = {"color": {"color-space": "srgb", "components": {k: f"{v / 255:.3f}" for k, v in zip(("red", "green", "blue"), value)} | {"alpha": "1.000"}}, "idiom": "universal"}
        if look:
            out["appearances"] = [{"appearance": "luminosity", "value": look}]
        return out
    return {"colors": [entry(rgb)] + ([entry(dark, "dark")] if dark else []), "info": {"author": "xcode", "version": 1}}


root = Path(sys.argv[1]) / "Assets.xcassets"
for name in ("AppIcon.appiconset", "AccentColor.colorset", "LaunchBackground.colorset"):
    (root / name).mkdir(parents=True, exist_ok=True)
info = {"author": "xcode", "version": 1}
(root / "Contents.json").write_text(json.dumps({"info": info}, indent=2))
icon().save(root / "AppIcon.appiconset" / "icon-1024.png")
(root / "AppIcon.appiconset" / "Contents.json").write_text(json.dumps({"images": [{"filename": "icon-1024.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"}], "info": info}, indent=2))
(root / "AccentColor.colorset" / "Contents.json").write_text(json.dumps(color((226, 78, 33), ACCENT), indent=2))
(root / "LaunchBackground.colorset" / "Contents.json").write_text(json.dumps(color((236, 236, 239), (15, 16, 19)), indent=2))
