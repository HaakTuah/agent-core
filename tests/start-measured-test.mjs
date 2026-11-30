// Tests that every line of the two files measured line by line for what a session reads at its start has been
// measured: of floor/security.md, by #692's point 6 (core-changes/rules.md, "The floor's start file keeps what any task
// can break and no check catches then"), in reports/<date>-the-floor-s-start-file-measured.md; of
// roles/shared/review-guidelines.md, by #692's point 11 (core-changes/holders.md, "A reviewer reads what no check holds,
// and guards the checks"), in reports/<date>-the-review-guidelines-measured.md. Each block of the file, keyed as
// scripts/applies.mjs keys it, has a row in a dated record of its measure, the records' rows taken together, so a line
// added or changed fails here until a new record measures it. Run by the core's tests workflow
// (.github/workflows/tests.yml).
//
//   node tests/start-measured-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blocks } from "../scripts/applies.mjs";
import { markdownReader } from "../scripts/markdown.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Each measured file: its records' names, and the rule a line added or changed is put to.
const MEASURED = [
  { file: "floor/security.md", record: "the-floor-s-start-file-measured",
    rule: `"The floor's start file keeps what any task can break and no check catches then" (core-changes/rules.md)` },
  { file: "roles/shared/review-guidelines.md", record: "the-review-guidelines-measured",
    rule: `"A reviewer reads what no check holds, and guards the checks" (core-changes/holders.md)` },
];

// The keys a record measures: the first cell of each row of a table, a key in backticks.
const measured = text => new Set([...text.matchAll(/^\| `([0-9a-f]{10}(?:-\d+)?)` \|/gmu)].map(m => m[1]));
// The keys of the file no record measures.
const unmeasured = (keys, records) => { const seen = new Set(records.flatMap(r => [...measured(r)])); return keys.filter(k => !seen.has(k)); };

// ---- the reading of a record ----
ok(JSON.stringify(unmeasured(["aaaaaaaaaa", "bbbbbbbbbb", "cccccccccc-2"], ["| `aaaaaaaaaa` | 3 | x |\n", "text `bbbbbbbbbb` in a line\n| `cccccccccc-2` | 1 |\n"])) === '["bbbbbbbbbb"]',
  "a key counts as measured only as the first cell of a table's row, in any record, a numbered key too");
ok(unmeasured(["aaaaaaaaaa"], []).length === 1, "with no record, every key is unmeasured");

// ---- the core's own ----
const md = await markdownReader();
const dir = path.join(root, "reports"), reports = fs.readdirSync(dir);
for (const { file, record, rule } of MEASURED) {
  const keys = blocks(fs.readFileSync(path.join(root, file), "utf8"), md).map(b => b.key);
  const names = reports.filter(f => new RegExp(`^\\d{4}-\\d{2}-\\d{2}-${record}\\.md$`, "u").test(f));
  const missing = unmeasured(keys, names.map(f => fs.readFileSync(path.join(dir, f), "utf8")));
  ok(keys.length > 0 && names.length > 0 && missing.length === 0, missing.length === 0 && names.length > 0
    ? `every block of ${file} has a row in a record of the measure`
    : `${missing.length} of the ${keys.length} blocks of ${file} have no row in a record of the measure: ${missing.join(", ")}. ` +
      `Mend: put each to the test of ${rule} and add reports/<today>-${record}.md with a row for each, its key first, ` +
      `as the newest record's rows are (\`node scripts/applies.mjs --blocks ${file}\` gives the keys)`);
}

console.log(`${count - failed} of ${count} passed`);
process.exit(failed ? 1 : 0);
