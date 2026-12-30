"""Assemble the native iOS app sources (also used by /handyappadmin) with public backend settings."""
import argparse
import json
import os
import re
import shutil
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent


def read_env(path: Path) -> dict:
    """Public build values from the tracked .env (VITE_* keys only)."""
    values = {}
    if path.exists():
        for line in path.read_text().splitlines():
            match = re.match(r'\s*(VITE_[A-Z_]+)\s*=\s*"?([^"\n]*)"?\s*$', line)
            if match:
                values[match[1]] = match[2]
    return values


def connector_catalog() -> list:
    """Connector-Verzeichnis der Website (src/lib/connectorCatalog.ts) als Liste für die App."""
    text = (ROOT / "src/lib/connectorCatalog.ts").read_text()
    body = text[text.index("CONNECTOR_CATALOG: CatalogEntry[] = ["):]
    body = body[: body.index("\n];")]
    entries = []
    for block in re.findall(r"\{\s*id:[\s\S]*?\}", body):
        entry = {}
        for key, value in re.findall(r'(\w+):\s*("(?:[^"\\]|\\.)*"|true|false)', block):
            entry[key] = json.loads(value)
        if entry.get("id") and entry.get("url") and entry.get("mode") != "local":  # lokale Programme gibt es nur am PC
            entries.append(entry)
    if len(entries) < 20:
        raise ValueError(f"Connector catalog looks broken ({len(entries)} entries)")
    return entries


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
    env = read_env(ROOT / ".env")
    # backend.json (own Supabase project) wins over .env, exactly like vite.config.ts and build-desktop.mjs.
    backend = json.loads((ROOT / "backend.json").read_text()) if (ROOT / "backend.json").exists() else {}
    if not (backend.get("url") and backend.get("anonKey")):
        backend = {}
    values = {
        "__SITE__": site.rstrip("/"),
        "__APP_VERSION__": version_match[1],
        "__SUPABASE_URL__": os.environ.get("MYTHOS_SUPABASE_URL") or backend.get("url") or env.get("VITE_SUPABASE_URL", ""),
        "__SUPABASE_KEY__": os.environ.get("MYTHOS_SUPABASE_KEY") or backend.get("anonKey") or env.get("VITE_SUPABASE_PUBLISHABLE_KEY", ""),
    }
    if not values["__SUPABASE_URL__"].startswith("https://") or not values["__SUPABASE_KEY__"]:
        raise ValueError("Supabase URL and publishable key are missing (.env or MYTHOS_SUPABASE_URL/KEY)")
    # The native app talks to the backend directly; every Swift file may use the placeholders.
    for path in [destination / "project.yml", *sorted(destination.glob("Sources/*.swift")), *sorted(destination.glob("Shared/*.swift")), *sorted(destination.glob("Widget/*.swift"))]:
        text = path.read_text()
        for key, value in values.items():
            text = text.replace(key, value)
        path.write_text(text)
    # Intelligente Oberfläche: dieselbe smartui.js wie Website und Mythos Code, als Resource in der App.
    # agentkit.js (Bilder, Ziel-Modus, Skills, Connector-Befehle) hängt mit in derselben Datei.
    shared = ROOT / "src/lib/mythos-code-shared"
    (destination / "Resources/smartui.js").write_text((shared / "smartui.js").read_text() + "\n" + "\n".join((shared / n).read_text() for n in ("agentkit.js", "werkmuster.js", "werkgross.js", "werkbank.js")))
    (destination / "Shared/widgetkit.js").write_text((shared / "widgetkit.js").read_text())  # eigene Widget-Programme, App und Widget
    (destination / "Resources/gamekit.js").write_text((shared / "gamekit.js").read_text())  # Spiele-Engine
    for name in ("musikkit.js", "musikui.js", "filmkit.js", "sitekit.js"):  # Musik (Engine und Player), Filme, Websites
        (destination / "Resources" / name).write_text((shared / name).read_text())
    # Connector-Verzeichnis wie auf der Website.
    for clip in sorted((ROOT / "public/stimme/v1").glob("*.mp3")):  # fertige kurze Sätze für den Sprachmodus
        shutil.copy(clip, destination / "Resources" / clip.name)
    (destination / "Resources/connectors.json").write_text(json.dumps(connector_catalog(), ensure_ascii=False))
    with Image.open(ROOT / "public/icon-512.png") as logo:
        logo.convert("RGBA").save(destination / "Resources/Assets.xcassets/Logo.imageset/logo.png")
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
    parser.add_argument("--site", default="https://ai.mythoscraft.net")
    args = parser.parse_args()
    print(f"Mythos AI iOS {assemble(args.destination, args.site)} prepared")