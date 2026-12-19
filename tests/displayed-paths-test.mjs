// #1414: reading and report commands write out controls and directional marks without changing the names they read.
import fs from "node:fs";
import path from "node:path";
import { report } from "../scripts/busy-records.mjs";
import { mended } from "../scripts/mend.mjs";
import { candidates, tree } from "../scripts/read-total.mjs";
import { shown } from "../scripts/reading.mjs";
import { read, workflowsIn } from "../scripts/runners.mjs";
import { loadedBy, root, scratchRepositories, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { fresh, git, run } = scratchRepositories("displayed-paths-");
const dir = fresh("core");
const at = f => path.join(dir, f);
for (const folder of ["scripts", "floor", "roles", "tasks", "flows"]) fs.mkdirSync(at(folder));
for (const f of loadedBy("read-total.mjs")) fs.copyFileSync(path.join(root, "scripts", f), at(`scripts/${f}`));
fs.writeFileSync(at("floor/security.md"), "# Floor\n");
fs.writeFileSync(at("roles/builder.md"), "# B\n\nRead at the start by the role `builder`.\n\n**Reads at its start:** `tasks/start.md`.\n");
fs.writeFileSync(at("tasks/start.md"), "# Start\n\nRead at the start of every task.\n");
const old = "tasks/old\u200e.md";
fs.writeFileSync(at(old), "# Old\n\nRead by a builder who moves this module to a different folder for the kind `old`.\n");
git(dir, "add", "-A");
git(dir, "commit", "-qm", "base");
fs.renameSync(at(old), at("tasks/moved.md"));

const marks = "\u061c\u200b\u200c\u200d\u200e\u200f\u202a\u202e\u2060\u2066\u2069\ufeff";
const escapes = "\\u061c\\u200b\\u200c\\u200d\\u200e\\u200f\\u202a\\u202e\\u2060\\u2066\\u2069\\ufeff";
const file = `tasks/café${marks}.md`, printed = `tasks/café${escapes}.md`;
const plain = "tasks/café.md";
const moduleText = "# Two\n\nRead for the kinds `one` and `two`, the path `src/`.\n";
for (const name of [file, plain]) fs.writeFileSync(at(name), moduleText);
fs.writeFileSync(at("roles/bad\u200f.md"), "# Bad\n");
fs.writeFileSync(at("tasks/bad\u200c.md"), "# Bad\n");
const checked = run(dir, "scripts/reading.mjs", "--check");
ok(checked.status === 1 && checked.out.includes("roles/bad\\u200f.md") && !checked.out.includes("\u200f") && mended(checked.out),
  "a malformed role is named with its right-to-left mark visible and keeps its mend");
ok(checked.out.includes("tasks/bad\\u200c.md does not say when"), "a malformed module shows its invisible joiner");
const kinds = run(dir, "scripts/reading.mjs", "--kinds");
ok(kinds.status === 0 && kinds.out.includes(printed) && !kinds.out.includes(file), "the list by kind uses the same spelling");
const list = run(dir, "scripts/read-total.mjs", "--candidates");
ok(list.status === 0 && list.out.includes(printed) && list.out.includes(plain) && !list.out.includes(file),
  "candidate names show every mark as a four-digit escape and ordinary accented names unchanged");
ok(candidates(tree(null, dir)).some(([name]) => name === file), "the candidate still has its actual name");
const total = run(dir, "scripts/read-total.mjs");
ok(total.status === 0 && total.out.includes("the role bad\\u200f, at its start"), "the default total uses the same visible spelling");
const compare = run(dir, "scripts/read-total.mjs", "--compare", "HEAD");
ok(compare.status === 1 && compare.out.includes("tasks/old\\u200e.md") && mended(compare.out),
  "the comparison still finds the renamed module, names its mark and says how to mend it", compare.out);
const plan = run(dir, "scripts/reading.mjs", "builder", "--path", "src/a\u200b.js");
ok(plan.status === 0 && plan.out.includes(printed) && plan.out.includes("src/a\\u200b.js"), "the reading and the changed path that calls it both show the marks");
const line = run(dir, "scripts/reading.mjs", "--line", "--path", "src/a.js");
ok(line.status === 0 && line.out.includes(file), "the machine-readable description line preserves actual paths");

const quoted = 'a"\\b\n\u0080\u2028\u202e\u200f';
ok(shown(quoted) === '"a\\"\\\\b\\n\\u0080\\u2028\\u202e\\u200f"' && JSON.parse(shown(quoted)) === quoted,
  "a quoted path still round-trips through JSON with both direction controls and marks written out");
ok(report([{ file: "a\n\u200d\u202eb.md", pulls: [1, 2] }], 2, 7)[1] === "  a?\\u200d\\u202eb.md  (#1, #2)",
  "the busy file report keeps its one-line substitution and shows marks");
const workflow = "ci\u061c\ufeff.yml";
fs.mkdirSync(at(`flows/${workflow}`));
const flows = read({ dir: at("flows"), repo: "o/r", gh: () => '{"private":false}' });
ok(workflowsIn(at("flows")).unread.includes(workflow) && flows.said.some(s => s.includes("ci\\u061c\\ufeff.yml")),
  "the runner report shows marks in an unread workflow without changing its name");
done("displayed paths");
