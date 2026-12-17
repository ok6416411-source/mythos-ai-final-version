#!/usr/bin/env python3
"""Erzeugt die Coach-Stimme für Forge vorab mit Fish Audio (MP3-Schnipsel, landen in der App).

Aufruf:  FISH_API_KEY=... python3 scripts/forge-voice.py [Zielordner]
Bereits vorhandene Dateien werden übersprungen – neue Übungen oder Sprüche kosten nur die neuen Schnipsel.
Die Schlüssel (Dateinamen) müssen zu Sources/Voice.swift und Sources/Player.swift passen.
"""
import json, os, re, sys, time, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "apps", "forge-ios")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(APP, "Resources", "Voice")
KEY = os.environ.get("FISH_API_KEY", "")
VOICE = os.environ.get("FISH_VOICE", "88b18e0d81474a0ca08e2ea6f9df5ff4")  # Mia – hell, lebendig
MODEL = os.environ.get("FISH_MODEL", "s3-pro-free")

def speakable(name: str) -> str:
    t = name.replace(" (", ", ").replace("(", ", ").replace(")", "").replace(" s ", " Sekunden ").replace("Wdh.", "Wiederholungen")
    return t.replace("–", ",").strip()

def lines() -> dict:
    out = {}
    nums = {0: "null", 1: "eins"}
    for n in range(0, 121):
        out[f"n{n}"] = nums.get(n, str(n))
    out.update({
        "minuten": "Minuten", "wdh": "Wiederholungen.", "sek": "Sekunden.", "je_seite": "je Seite.",
        "pause": "Pause.", "next": "Als Nächstes:", "test": "Prüfung!", "ziel": "Ziel:", "gib_alles": "Gib alles!",
        "los": "Los!", "bestanden": "Bestanden! Stark!", "knapp": "Knapp! Nächste Woche packst du das.",
        "noch_eine": "Ziel geschafft! Schaffst du noch eine?", "levelup": "Neue Stufe freigeschaltet! Du wirst richtig stark.",
        "plan_neu": "Plan angepasst! Jetzt geht's richtig los.",
    })
    catalog = open(os.path.join(APP, "Sources", "Catalog.swift"), encoding="utf-8").read()
    for ident, name in re.findall(r'Exercise\("([a-z0-9_]+)", "([^"]+)"', catalog):
        out[f"ex_{ident}"] = speakable(name) + "."
    voice = open(os.path.join(APP, "Sources", "Voice.swift"), encoding="utf-8").read()
    for pool, body in re.findall(r"static let (work|rest|start|last|half|done|record) = \[(.*?)\]", voice, re.S):
        for i, text in enumerate(re.findall(r'"([^"]+)"', body), 1):
            out[f"{pool}_{i}"] = text
    return out

def fish(text: str) -> bytes:
    body = json.dumps({
        "text": text, "reference_id": VOICE, "format": "mp3", "mp3_bitrate": 128, "latency": "normal",
        "language": "de", "normalize": True, "prosody": {"speed": 1.05, "volume": 0, "normalize_loudness": True},
    }).encode()
    req = urllib.request.Request("https://api.fish.audio/v1/tts", data=body, method="POST",
                                 headers={"Authorization": f"Bearer {KEY}", "Content-Type": "application/json", "model": MODEL})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503) and attempt < 3:
                time.sleep(2 * (attempt + 1)); continue
            raise SystemExit(f"Fish Audio HTTP {e.code}: {e.read()[:200]!r}")
    raise SystemExit("Fish Audio: keine Antwort")

def main():
    if not KEY:
        raise SystemExit("FISH_API_KEY fehlt")
    os.makedirs(OUT, exist_ok=True)
    todo = {k: v for k, v in lines().items() if not os.path.exists(os.path.join(OUT, f"fv_{k}.mp3"))}
    print(f"{len(todo)} neue Schnipsel")
    for i, (k, text) in enumerate(todo.items(), 1):
        data = fish(text)
        with open(os.path.join(OUT, f"fv_{k}.mp3"), "wb") as f:
            f.write(data)
        print(f"[{i}/{len(todo)}] {k}: {text}")

if __name__ == "__main__":
    main()
