"""Assemble the same iOS sources used by /handyappadmin, without website dependencies."""
import argparse
import json
import re
import shutil
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent


def assemble(destination: Path, site: str):
    parsed = urlparse(site)
    if parsed.scheme != "https" or not parsed.hostname or parsed.query or parsed.fragment:
        raise ValueError("MYTHOS_SITE_URL must be a plain HTTPS website URL")
    version_match = re.search(r'HANDY_VERSION = "([\d.]+)"', (ROOT / "src/lib/mythosCli.ts").read_text())
    if not version_match:
        raise ValueError("HANDY_VERSION is missing")
    source = ROOT / "src/lib/mythos-handy"
    destination.mkdir(parents=True, exist_ok=True)
    shutil.copytree(source, destination, dirs_exist_ok=True)
    for relative in ["project.yml", "Sources/App.swift"]:
        path = destination / relative
        path.write_text(path.read_text().replace("__SITE__", site.rstrip("/")).replace("__APP_VERSION__", version_match[1]))
    icons = destination / "Resources/Assets.xcassets/AppIcon.appiconset"
    manifest = json.loads((icons / "Contents.json").read_text())
    with Image.open(ROOT / "public/icon.png") as original:
        # Apple app icons must be opaque. The logo's own corner supplies its background.
        rgb = original.convert("RGB")
        background = Image.new("RGB", original.size, rgb.getpixel((0, 0)))
        if "A" in original.getbands():
            background.paste(rgb, mask=original.getchannel("A"))
        else:
            background.paste(rgb)
        for icon in manifest["images"]:
            size = round(float(icon["size"].split("x")[0]) * float(icon["scale"].rstrip("x")))
            background.resize((size, size), Image.Resampling.LANCZOS).save(icons / icon["filename"])
    return version_match[1]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("destination", type=Path)
    parser.add_argument("--site", default="https://mythos-ai-final-versionolololo.lovable.app")
    args = parser.parse_args()
    print(f"Mythos AI iOS {assemble(args.destination, args.site)} prepared")