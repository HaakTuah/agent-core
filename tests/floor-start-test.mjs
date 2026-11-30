// Tests that every line of the floor's start file has been measured (core-changes/rules.md, "The floor's start file
// keeps what any task can break and no check catches then"; #692, point 6): each block of floor/security.md, keyed as
// scripts/applies.mjs keys it, has a row in a dated record of the measure, reports/<date>-the-floor-s-start-file-measured.md,
// the records' rows taken together, so a line added or changed fails here until a new record measures it. Run by the
// core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/floor-start-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blocks } from "../scripts/applies.mjs";
import { markdownReader } from "../scripts/markdown.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FLOOR = "floor/security.md", RECORD = /^\d{4}-\d{2}-\d{2}-the-floor-s-start-file-measured\.md$/u;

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
const keys = blocks(fs.readFileSync(path.join(root, FLOOR), "utf8"), md).map(b => b.key);
const dir = path.join(root, "reports"), names = fs.readdirSync(dir).filter(f => RECORD.test(f));
const missing = unmeasured(keys, names.map(f => fs.readFileSync(path.join(dir, f), "utf8")));
ok(keys.length > 0 && names.length > 0 && missing.length === 0, missing.length === 0 && names.length > 0
  ? `every block of ${FLOOR} has a row in a record of the measure`
  : `${missing.length} of the ${keys.length} blocks of ${FLOOR} have no row in a record of the measure: ${missing.join(", ")}. ` +
    `Mend: put each to the test of "The floor's start file keeps what any task can break and no check catches then" ` +
    `(core-changes/rules.md) and add reports/<today>-the-floor-s-start-file-measured.md with a row for each, its key first, ` +
    `as the newest record's rows are (\`node scripts/applies.mjs --blocks ${FLOOR}\` gives the keys)`);

console.log(`${count - failed} of ${count} passed`);
process.exit(failed ? 1 : 0);
