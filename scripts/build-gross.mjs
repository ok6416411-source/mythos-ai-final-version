// Baut src/lib/mythos-code-shared/werkgross.js aus den lesbaren Quellen in mythos-code-shared/gross. Nach jeder Änderung dort ausführen.
import { readFileSync, writeFileSync } from "node:fs";
export function build() {
  const D = "src/lib/mythos-code-shared/gross/", api = JSON.parse(readFileSync(D + "api.json", "utf8")), out = {};
  for (const n in api) out[n] = { ...api[n], text: readFileSync(D + n + ".js", "utf8") };
  return "/* Erzeugt von scripts/build-gross.mjs aus mythos-code-shared/gross. Nicht von Hand ändern. */\n(function (W) {\n  const Q = " + JSON.stringify(out) + ";\n  if (W.MythosMuster) W.MythosMuster.GESTALT = " + JSON.stringify(readFileSync(D + "gestalt.css", "utf8")) + ";\n  const M = W.MythosMuster && W.MythosMuster.M; if (M) for (const n in Q) M[n] = Object.assign({}, Q[n], { when: new RegExp(Q[n].when, \"i\") });\n})(typeof globalThis !== \"undefined\" ? globalThis : this);\n";
}
if (process.argv[1]?.endsWith("build-gross.mjs")) writeFileSync("src/lib/mythos-code-shared/werkgross.js", build());
