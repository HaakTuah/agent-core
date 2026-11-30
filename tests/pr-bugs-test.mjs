// Checks the lines a pull request that closes a bug asks (scripts/pr-bugs.mjs; tasks/bugs.md; #308): asked only where an
// issue it closes is labelled `bug`; run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/pr-bugs-test.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { bugCheck, bugMends, said, MOST } from "../scripts/pr-bugs.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };

const items = { "#1": { labels: ["bug"] }, "#2": { labels: ["enhancement"] }, "#3": { limited: true }, "#4": null };
const read = item => (item in items ? items[item] : { labels: [] });
const whole = ["Fixes #1", "", "Cause: a path read before it was made whole.", "- Siblings: scripts/, two found, #9 filed.", "", "## What let it through", "a.", "b.", "c."].join("\r\n");
const run = (body, tested = ["tests/x-test.mjs"]) => bugMends({ body, read, tested });

ok(run(whole).mends.length === 0, "a bug closed with each line, a test changed and the heading passes, lines that end both ways");
ok(run(whole, []).mends.length === 1 && /No test:/u.test(run(whole, []).mends[0]), "no test changed and no line \"No test:\" fails, the mend naming the line");
ok(run(`${whole}\nNo test: it lives in the host's settings; a run recorded instead.`, []).mends.length === 0, "the line \"No test:\" stands for a test");
ok(run(whole, null).mends.length === 0 && run(whole, null).notes.some(n => /could not be read/u.test(n)), "test files that cannot be read ask no test, and say so");
for (const line of ["Cause:", "Siblings:"]) {
  const without = whole.split("\r\n").filter(l => !l.includes(line)).join("\n");
  ok(run(without).mends.length === 1 && run(without).mends[0].includes(`"${line}"`), `a bug closed with no line "${line}" fails, naming it`);
  ok(run(whole.replace(new RegExp(`${line}[^\\r\\n]*`, "u"), line)).mends.length === 1, `the line "${line}" with no words after it fails`);
}
ok(run(whole.replace("## What let it through", "## What let it in")).mends.length === 1, "a bug closed without the heading \"What let it through\" fails");
ok(run(whole.replace("## What let it through", "### What let it through, in three lines")).mends.length === 0, "the heading at another depth, with words after it, passes");
ok(run(whole.replace("Fixes #1", "Closes #1")).mends.length === 0 && run("Closes #1", []).mends.length === 4, "\"Closes\" closes as \"Fixes\" does: with nothing, every line is asked");
ok(run("Fixes #2").mends.length === 0 && run("Fixes #2").bugs.length === 0, "an issue that is no bug asks nothing");
ok(run("Fixes #4").mends.length === 0 && run("Fixes #4").notes.length === 1, "an issue that cannot be read asks nothing and is named");
ok(run("Fixes #3").mends.length === 1 && /rate limit/u.test(run("Fixes #3").mends[0]) && run("Fixes #3").notes.length === 0, "one the rate limit refused fails, its mend to run the check again: an outsider can spend the limit");
ok(run("Fixes #2, fixes #1").bugs.join() === "#1", "of several, the bug among them is asked");
ok(run("Refs #1").mends.length === 0, "an issue named but not closed asks nothing");
ok(said("Cause:x", "Cause:") && said("  1. Cause: y", "Cause:") && !said("The Cause: y", "Cause:"), "a line opens with its mark, after a list's marker or none");
const many = Array.from({ length: MOST + 1 }, (_, i) => `Fixes #${i + 10}`).concat("Fixes #1").join("\n");
ok(run(many).bugs.length === 0 && run(many).notes.some(n => n.includes(`first ${MOST}`)), `no more than ${MOST} issues are read, and the rest are named as not read`);


// ---- the description check's wiring (bugCheck), in a scratch repository whose last commit is the pull request's ----
const tmp = scratchDir("pr-bugs-test-");
const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" };
const git = (...a) => execFileSync("git", a, { cwd: tmp, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.writeFileSync(path.join(tmp, f), t); };
git("init", "-q", "-b", "main");
put("core-manifest.md", "# Core manifest\n\n| *shape check* | `checks/shape.json` |\n");
put("checks/shape.json", JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src/"], tests: ["test/"] }));
put("test/a.test.mjs", "assert.equal(1, 1);\n"); put("test/b.test.mjs", "assert.equal(2, 2);\n");
git("add", "-A"); git("commit", "-q", "-m", "base");
const takes = { manifest: "Floor: whole. Modules: all.\n" }, leaves = { manifest: "Floor: whole. Modules: `a.md`.\nNot taken: `bugs.md` (no bugs filed here).\n" };
const check = (queue, more = {}) => bugCheck({ asked: true, why: "", queue, at: "core/", body: whole.replace(/\r\n/gu, "\n"), read, dir: tmp, ...more });
ok(check(leaves).line?.includes("leaves bugs.md out") && check(takes, { body: "Fixes #1" }).mends.length === 3, "a project whose manifest leaves bugs.md out is asked none of its lines; one that takes every module is asked each (no test here: the base has no parent to read against)");
ok(check(null).line?.includes("could not be read against its base") && check(takes, { asked: false, why: "opened before" }).line?.endsWith("opened before"), "a base that cannot be read, or a pull request the check is not asked of, is asked nothing and says why");
git("rm", "-q", "test/a.test.mjs"); git("commit", "-q", "-m", "a test deleted");
ok(check(takes).mends.length === 1 && /No test:/u.test(check(takes).mends[0]), "a test the pull request deletes is not its bug's test");
put("test/b.test.mjs", "assert.equal(2, 2);\nassert.equal(3, 3);\n"); git("commit", "-q", "-am", "a test changed");
ok(check(takes).mends.length === 0, "a test it changes, read against its base as the description check reads it, is");
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
