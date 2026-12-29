// Skill-Auswahl von Mythos Code im Test: skills.js ist ein eingefügtes Stück ohne Export.
import { readFileSync } from "node:fs";
import { skillsJson } from "../../supabase/functions/_shared/skills";

export const matchSkills = (text: string): string[] =>
  new Function("text", "all", `${readFileSync("src/lib/mythos-code-shared/skills.js", "utf8")}; return matchSkills(all, text, 3).map((s) => s.id);`)(text, JSON.parse(skillsJson()));
