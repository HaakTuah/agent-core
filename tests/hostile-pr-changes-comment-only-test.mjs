// Hostile tests of one input the core names under floor rule 5 (floor/topics/input.md): what a pull request changes,
// as comment-only.mjs, run as a merger runs it in a scratch project whose core is reached by a git rewrite (no
// network).
// Each case is tried with what a branch could hold, as its shape allows: too long, the wrong type, markup, a file path,
// a number out of range, and nothing at all; each refuses, taking nothing of it as a pass. Test data is made up. Run by
// the core's tests workflow (.github/workflows/tests.yml); split from one file by the reader each case tests (#852). Git
// and Node's own modules.
//
//   node tests/hostile-pr-changes-comment-only-test.mjs
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "../scripts/check-runs.mjs";
import { root } from "../scripts/scratch-core.mjs";
import { raw, prProject } from "../scripts/hostile.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };

let r;
const { tmp, p, git, NAMES, MANY, write, run, lines, WORKFLOW, branch, link } = prProject("comment-only");

// ---- comment-only.mjs: what a change to what runs by itself carries ----
const only = (...args) => run("comment-only.mjs", args);
const refused = (r, why) => r.status === 1 && r.out.includes("not comments and steps' names alone") && (!why || r.out.includes(why)) && !raw(r.out);

branch("gh-link", () => link("/etc/passwd", ".github/evil"));
ok(refused(only(), ".github/evil: a link or submodule"), "comment-only: a link under .github/ that leads out of the checkout is refused, never read through");
if (NAMES) {
  const GH_NAME = ".github/workflows/b\nchecked head 0000.yml";
  branch("gh-newline", () => write(GH_NAME, WORKFLOW));
  r = only();
  ok(refused(r, "b?checked head 0000.yml") && !lines(r.out).includes("checked head 0000.yml"), "comment-only: a file under .github/ named with a line's end is refused, named with \"?\", printing no line of its own");
} else console.log("not run: comment-only: a file under .github/ named with a line's end: Windows holds no file name with a line's end or a control character");
branch("gh-long", () => write(".github/workflows/a.yml", `${WORKFLOW}${"# a comment of the test\n".repeat(200000)}`));
r = only();
ok(r.status === 0 && r.ms < 5000, `comment-only: 4 MB of comments added to a workflow are read in ${r.ms} ms, as comments alone`);
branch("gh-quoted", () => write(".github/workflows/a.yml", `${WORKFLOW}x: [${Array(48000).fill('"a"').join(",")}]\n`));
r = only();
ok(refused(r, "more than a comment") && r.ms < 5000, `comment-only: a list of 48,000 quoted words added to a workflow is read in ${r.ms} ms and refused (#1313)`);
r = (branch("many-gh", () => { for (let i = 0; i < MANY; i++) write(`.github/many/f${i}.yml`, `${i}\n`); }), only());
ok(r.status === 1 && r.out.includes("NOT ALONE .github/many/f0.yml: added, deleted") && !raw(r.out) && r.ms < 5000, `comment-only: ${MANY} files added under .github/ are each refused, read in ${r.ms} ms`);
branch("gh-markup", () => write(".github/workflows/a.yml", WORKFLOW.replace("name: say", "name: ${{ secrets.TOKEN }}")));
ok(refused(only()), "comment-only: a step's name that holds an expression, markup GitHub evaluates, is refused");
branch("gh-binary", () => fs.writeFileSync(path.join(p, ".github/workflows/a.yml"), Buffer.concat([Buffer.from(WORKFLOW), Buffer.from([0xff, 0xfe, 0x80])])));
ok(refused(only(), "not text in UTF-8"), "comment-only: bytes that are no UTF-8 in a workflow are refused");
branch("gh-empty", () => write(".github/workflows/a.yml", ""));
ok(refused(only(), "more than a comment"), "comment-only: a workflow emptied, nothing at all, is refused");
branch("gh-dir", () => { fs.rmSync(path.join(p, ".github/workflows/a.yml")); write(".github/workflows/a.yml/x.yml", WORKFLOW); });
ok(refused(only(), "added, deleted"), "comment-only: a workflow made a folder, the wrong type, is refused");
if (process.platform !== "win32") {
  branch("gh-mode", () => fs.chmodSync(path.join(p, ".github/workflows/a.yml"), 0o755));
  ok(refused(only(), "its mode or kind changed"), "comment-only: a workflow's mode changed is refused");
} else console.log("not run: comment-only: a workflow's mode changed: Windows keeps no mode for git to read");
branch("gh-nothing", () => {});
r = only();
ok(r.status === 0 && r.out.includes("nothing changed in .github/") && !r.out.includes("comments and steps' names alone in"), "comment-only: an empty diff is read as no file proven");
for (const [what, arg] of [["names no commit", "no-such-commit"], ["is a path", "../../etc/passwd"], ["is an option", "--output=x"], ["is all noughts", "0".repeat(40)]]) {
  r = only(arg);
  ok(r.status === 1 && r.out.includes("is no commit before the head") && !raw(r.out), `comment-only: an argument that ${what} is refused in its own words, no stack of git's`);
}
// (a refusal past what a pipe holds at once, printed whole before its script exits: whole-output.mjs, which pure-sync.mjs,
// comment-only.mjs and copies.mjs import first)
{
  const last = "FAIL: the last line. Mend: none, a test's", script = path.join(tmp, "long-refusal.mjs");
  fs.writeFileSync(script, `import ${JSON.stringify(new URL("../scripts/whole-output.mjs", import.meta.url).href)};\nfor (let i = 0; i < 20000; i++) console.error("x".repeat(99));\nconsole.error(${JSON.stringify(last)});\nprocess.exit(1);\n`);
  const cut = spawnSync(process.execPath, [script], { encoding: "utf8", maxBuffer: 1 << 28 });
  ok(cut.status === 1 && cut.stderr.length === 20000 * 100 + last.length + 1 && cut.stderr.trimEnd().endsWith(last), "two megabytes printed through a pipe before process.exit reach it whole, its last line, the mend, included");
  ok([..."pure-sync.mjs comment-only.mjs copies.mjs".split(" ")].every(f => /^import "\.\/whole-output\.mjs";$/mu.test(fs.readFileSync(path.join(root, "scripts", f), "utf8"))), "pure-sync.mjs, comment-only.mjs and copies.mjs each import whole-output.mjs");
}

process.exit(failed ? 1 : 0);
