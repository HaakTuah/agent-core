// #3049: short human diagnostics show whole escapes while lookups and description entries keep raw names.
import fs from "node:fs";
import path from "node:path";
import { mended } from "../scripts/mend.mjs";
import { calledByPaths, library, lineMend } from "../scripts/reading.mjs";
import { read, workflowsIn } from "../scripts/runners.mjs";
import { loadedBy, root, scratchRepositories, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { fresh, run } = scratchRepositories("short-diagnostics-");
const dir = fresh("core");
const at = f => path.join(dir, f);
for (const folder of ["scripts", "floor", "roles", "tasks", "flows"]) fs.mkdirSync(at(folder));
for (const f of loadedBy("reading.mjs")) fs.copyFileSync(path.join(root, "scripts", f), at(`scripts/${f}`));
fs.writeFileSync(at("floor/security.md"), "# Floor\n");

const repeat = n => "x".repeat(n);
const failedWorkflows = new Map([
  [`${repeat(50)}\u200d.yml`, `${repeat(50)}\\u200d.yml`],
  [`${repeat(53)}\u200d.yml`, `${repeat(53)}\\u200d…`],
  [`${repeat(54)}\u200f.yml`, `${repeat(54)}…`],
  [`${repeat(55)}\u200d.yml`, `${repeat(55)}…`],
  [`${repeat(55)}\u200f.yml`, `${repeat(55)}…`],
  [`${repeat(57)}.yml`, `${repeat(57)}.y…`],
  [`${repeat(58)}𐐀.yml`, `${repeat(58)}…`],
]);
for (const file of failedWorkflows.keys()) fs.mkdirSync(at(`flows/${file}`));
const flows = read({ dir: at("flows"), repo: "o/r", gh: () => '{"private":false}' });
const label = "workflows not read: ";
const printed = flows.said.find(line => line.startsWith(label))?.slice(label.length).split(", ") ?? [];
ok(JSON.stringify(printed.sort()) === JSON.stringify([...failedWorkflows.values()].sort()),
  "unread workflow names at the limit stay whole and longer names end with an ellipsis after complete characters and escapes", printed);
const unread = workflowsIn(at("flows")).unread;
ok(unread.length === failedWorkflows.size && unread.every(file => failedWorkflows.has(file)),
  "the unread list itself retains each original workflow name");

fs.writeFileSync(at("roles/builder.md"), "# Builder\n\nRead at the start by the role `builder`.\n");
fs.writeFileSync(at("roles/test\u202d.md"), "# Test\n");
const unknown = run(dir, "scripts/reading.mjs", "unknown");
ok(unknown.status === 1 && unknown.out.includes("give one of builder, test\\u202d") && !unknown.out.includes("\u202d") && mended(unknown.out),
  "an unknown role suggests both the plain role and a visible spelling of the role with a directional mark", unknown.out);
ok(run(dir, "scripts/reading.mjs", "test\u202d").status === 0 && run(dir, "scripts/reading.mjs", "test\\u202d").status === 1,
  "a role lookup still uses the original role name");

const plain = "tasks/plain.md", raw = "tasks/with\u200d.md", displayed = "tasks/with\\u200d.md";
for (const file of [plain, raw]) fs.writeFileSync(at(file), "# Rule\n\nRead for the path `src/`.\n");
const called = calledByPaths(library(dir, ""), ["src/app.js"]);
const body = file => `Read for it: \`${plain}\`, \`${file}\``;
const missing = lineMend(`Read for it: \`${plain}\``, called, "node scripts/reading.mjs --line --path src/app.js");
ok(missing?.includes(`does not list \`${displayed}\` (the path src/app.js)`) && !missing.includes(raw) && mended(`FAIL ${missing}`),
  "the missing description entry shows the joiner and tells the reader how to find the original path", missing);
const machine = run(dir, "scripts/reading.mjs", "--line", "--path", "src/app.js");
ok(machine.status === 0 && machine.out.trim() === body(raw) && lineMend(machine.out, called, "cmd") === null && lineMend(body(displayed), called, "cmd") !== null,
  "the generated description line and its check use the original module path", machine.out);
done("short diagnostics");
