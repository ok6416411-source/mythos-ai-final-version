import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";

describe("eigener Server", () => {
  it("lässt keine Server-Funktion offen, die KI-Guthaben kostet", () => {
    const dir = "supabase/functions/", open: string[] = [];
    for (const n of readdirSync(dir)) {
      if (!existsSync(`${dir}${n}/index.ts`)) continue;
      const s = readFileSync(`${dir}${n}/index.ts`, "utf8");
      // agent-runner arbeitet nur fällige Aufgaben aus der Datenbank ab, guest-chat hat ein eigenes Tageslimit.
      if (["agent-runner", "guest-chat"].includes(n)) continue;
      if (/aiFetch|aiChat|generateImage/.test(s) && !/onlyUsers\(|dailyLimit\(|userOf\(|onlyAdminOrSecret\(|getUser\(|getClaims\(|key_hash|mc_api_keys|api_keys/.test(s)) open.push(n);
    }
    expect(open).toEqual([]);
  });
  it("enthält alle Tabellen, die Lovable nur in drizzle angelegt hatte", () => {
    const sql = readdirSync("supabase/migrations").map((f) => readFileSync("supabase/migrations/" + f, "utf8")).join("\n");
    for (const t of ["ad_campaigns", "mythos_tasks", "mythos_token_usage", "mythos_admit_task", "mythos_token_summary", "active_ads"]) expect(sql).toContain("public." + t);
  });
});
