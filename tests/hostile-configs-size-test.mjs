// Hostile tests of size.mjs's capsOf, answered and --raise (SECURITY.md, rule 5; the cases each file tries stand in
// scripts/hostile.mjs, "what the tests of the readers of a project's configs share"). Run by the core's tests workflow
// (.github/workflows/tests.yml). Git and Node's own modules.
//
//   node tests/hostile-configs-size-test.mjs
import { spawnSync } from "../scripts/check-runs.mjs";
import fs from "node:fs";
import path from "node:path";
import { mended } from "../scripts/mend.mjs";
import { answered, capsOf, whoseOf } from "../scripts/size.mjs";
import { BIG, raw, timed } from "../scripts/hostile.mjs";
import { OWNER, root, scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
// (the size check counts an answer from the repository's owner, "someone" here, with no right read)
const owner = whoseOf("someone", []), me = { login: "someone", type: "User" };
const tmp = scratchDir("hostile-configs-size-");
let said, ms;

const caps = line => capsOf(`export const CAPS = {\n${line}\n};\n`);
ok(capsOf("export const CAPS = {\n  builder: 28 * 1024,\n};\n")?.builder === 28 * 1024, "size.mjs: capsOf reads a block written as it is");
for (const n of ["-1", "0", "1e309", "NaN", "9999999", "1.5"]) ok(caps(`  builder: ${n} * 1024,`) === null, `size.mjs: capsOf reads no cap of ${n}, out of range`);
ok([null, 5, {}, [], ""].every(t => capsOf(t) === null), "size.mjs: capsOf reads no cap from what is no text, or from nothing");
ok(caps("  <script>: 1 * 1024,") === null && caps('  "../x": 1 * 1024,') === null, "size.mjs: capsOf reads no cap of a role named with markup or a path");
[said, ms] = timed(() => capsOf(`export const CAPS = {\n${"  builder: 1 * 1024,\n".repeat(BIG)}};\n`));
ok(said === null && ms < 5000, `size.mjs: capsOf reads no cap from ${BIG} lines of one role, in ${ms} ms`);
ok([null, 5, "Leanness check: yes", {}, [null, 5, "x", [{ author_association: "OWNER", body: 5, user: me }], { author_association: "NONE", body: "Leanness check: yes", user: me }]].every(c => !answered(c, owner))
  && answered([{ author_association: "OWNER", body: "Leanness check: yes", user: me }], owner),
  "size.mjs: answered reads no answer from comments of the wrong type, nor one by a writer GitHub does not name");
[said, ms] = timed(() => answered(Array.from({ length: BIG }, () => ({ author_association: "OWNER", body: `<b>${"x".repeat(100)}`, user: me })), owner));
ok(said === false && ms < 5000, `size.mjs: answered reads no answer from ${BIG} comments that open with markup, in ${ms} ms`);
const sizeBase = path.join(tmp, "size-base.mjs"), comments = path.join(tmp, "comments.json");
fs.copyFileSync(path.join(root, "scripts/size.mjs"), sizeBase);
for (const [text, what] of [["", "empty"], ["null", "null"], ["{", "no JSON"]]) {
  fs.writeFileSync(comments, text);
  const q = spawnSync(process.execPath, [path.join(root, "scripts/size.mjs"), "--raise", sizeBase, comments], { cwd: tmp, encoding: "utf8" });
  ok(q.status === 1 && mended(`${q.stdout}${q.stderr}`) && !raw(q.stderr), `size.mjs: --raise refuses with its mend comments that are ${what}`);
}
ok(fs.readdirSync(tmp).filter(n => n !== OWNER).sort().join() === "comments.json,size-base.mjs", "size.mjs: nothing was written outside its scratch folder");
done("size.mjs's hostile configs");
