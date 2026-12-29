#!/usr/bin/env bash
# Baut App und CLI in einen Wegwerf-Ordner und prüft: gültiges JavaScript, keine offenen Platzhalter, Arbeitsweise drin.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
node scripts/build-desktop.mjs "$OUT"
for f in main renderer preload markdown mcp connsync voice smartui steps agentkit gamekit filmkit sitekit musikkit musikui kitnode; do node --check "$OUT/app/$f.js"; done
cp "$OUT/cli/bin/mythos.js" "$OUT/cli.mjs" && node --check "$OUT/cli.mjs"
node scripts/check-names.mjs "$OUT"
for f in mcp connsync agentkit gamekit filmkit sitekit musikkit kitnode; do node --check "$OUT/cli/bin/$f.cjs"; done
if grep -nE '@@[A-Z_]+@@' "$OUT"/app/{main,renderer}.js "$OUT/cli.mjs"; then echo "Offener Platzhalter"; exit 1; fi
grep -q "So gehst du vor" "$OUT/app/main.js" && grep -q "So gehst du vor" "$OUT/cli.mjs"
grep -q "Skill: Computer bedienen" "$OUT/app/main.js" && grep -q "Skill: Computer bedienen" "$OUT/cli.mjs"
echo "Mythos Code und CLI: in Ordnung"
