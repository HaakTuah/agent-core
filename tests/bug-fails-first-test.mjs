// Tests of the check that a bug's test fails on its base (scripts/bug-fails-first.mjs; tasks/bugs.md, "A bug is made
// to happen before it is mended"; #1807): which issues it reads as bugs, how it reads what runs a test file, its verdict,
// and runs of its --run step on a merge commit in a scratch repository: a test that fails on the base passes it, the
// first such deciding, one that passes there fails it with its mend, and a file node does not run by itself, a link in
// the pull request, a project whose tests another runner runs or one whose manifest says they run on another system
// alone (#2265, point 5) asks nothing; the copy's links taken away though it was
// never finished; and its --bugs step through a stand-in gh, writing the bugs to its output, and with them a feature's
// issue whose "Done when" names a test written first as its proof (tasks/done-when.md; #1109), and a bug left unasked
// where the change is of test files alone, with at most the baseline entries their `not run:` lines need (#2403), and its
// description holds the line "No test:" (#2205). The runs together leave time for setup (#2221).
// Node's own modules, the YAML package and git.
//
//   node tests/bug-fails-first-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { mended } from "../scripts/mend.mjs";
import { MOST } from "../scripts/pr-bugs.mjs";
import { bugsOf, copyAt, readsNone, runnable, skipsAlone, testFirst, verdict } from "../scripts/bug-fails-first.mjs";
import { NOT_RUN } from "../scripts/not-run.mjs";
import { entryOf } from "../scripts/done-when.mjs";
import { takeAway } from "../scripts/mutation-run.mjs";
import { scratchDir, projectOf } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

// ---- the issues it reads as bugs ----
const items = { "#1": { labels: ["bug"] }, "#2": { labels: ["enhancement"] }, "#3": { limited: true }, "#4": null };
const read = item => (item in items ? items[item] : { labels: [] });
ok(bugsOf({ body: "Fixes #1, closes #2", read }).bugs.join() === "#1", "of the issues a description closes, those labelled bug are read as bugs, and the rest are not");
ok(bugsOf({ body: "Fixes #4", read }).bugs.length === 0 && bugsOf({ body: "Fixes #4", read }).notes.length === 1, "an issue that cannot be read asks nothing and is named");
const limited = bugsOf({ body: "Fixes #3", read });
ok(limited.mends.length === 1 && mended(`FAIL ${limited.mends[0]}`, { from: projectOf() }), "an issue the rate limit refused fails, saying its mend", limited.mends[0]);
const many = bugsOf({ body: Array.from({ length: MOST + 1 }, (_, i) => `Fixes #${i + 10}`).join("\n"), read });
ok(many.mends.length === 1 && many.bugs.length === 0, "a description that closes more issues than are read fails, so a bug placed past them is not passed unasked");
ok(bugsOf({ body: "Mentions #1, and `node evil.mjs` in a fence", read }).bugs.length === 0, "an issue only named, not closed, is no bug's; nothing else of the description is read");

// ---- a feature's "Done when" whose proof is a test written first (#1109) ----
const entry = proof => `**Done when**\n- When a sum is asked, it adds every number. Proof: ${proof}\n- If the list is empty, then it gives 0. Proof: a check.\n- Out of scope: products.\n`;
ok(testFirst(entryOf(entry("a test written first and seen to fail."))) && !testFirst(entryOf(entry("the owner tries this."))) && !testFirst(null), "an entry names a test written first where a line's proof is a test, and none where no line's is");
const features = { "#5": { labels: ["feature"], body: entry("a test written first and seen to fail.") }, "#6": { labels: ["feature"], body: entry("a picture.") }, "#8": { labels: ["feature"], body: "No entry here." }, "#9": { labels: ["enhancement"], body: entry("a test written first and seen to fail.") } };
const readF = item => features[item] ?? null;
ok(bugsOf({ body: "Closes #5, closes #6", read: readF }).features.join() === "#5", "a feature's issue whose \"Done when\" names a test written first is asked one that fails on the base, and one whose proof is another is not");
ok(bugsOf({ body: `Closes #8\n\n${entry("a test written first and seen to fail.")}`, read: readF }).features.join() === "#8" && bugsOf({ body: "Closes #8", read: readF }).features.length === 0, "where the issue has no entry in the form, the description's is read");
ok(bugsOf({ body: "Closes #9", read: readF }).features.length === 0, "an issue that is no feature's is not read for its entry");
ok(bugsOf({ body: "Closes #5, fixes #1", read: item => readF(item) ?? read(item), asks: { bugs: true, features: false } }).features.length === 0 && bugsOf({ body: "Closes #5, fixes #1", read: item => readF(item) ?? read(item), asks: { bugs: false, features: true } }).bugs.length === 0, "a project that leaves out done-when.md is asked no feature's test, and one that leaves out bugs.md no bug's");

// ---- what runs a test file ----
const files = ["test/a.test.mjs", "test/b.test.js", "test/c_test.py", "test/d.test.ts"];
ok(runnable(files, null).run.join() === "test/a.test.mjs,test/b.test.js" && runnable(files, null).left.length === 2, "with no package.json, the files node runs by themselves are run, and the rest named");
ok(runnable(files, JSON.stringify({ scripts: { test: "node --test" } })).run.length === 2, "a test script of node's own runs them as node does");
const vitest = runnable(files, JSON.stringify({ scripts: { test: "vitest run" } }));
ok(vitest.run.length === 0 && vitest.left.length === 4 && /vitest/u.test(vitest.why), "a test script of another runner runs none here, and says which runner it read", vitest.why);
ok(runnable(files, "{ not json").run.length === 2, "a package.json that cannot be read names no runner");
ok(readsNone(null, ["test/a_test.py", "test/b.test.ts"]) && readsNone(null, []) && !readsNone(null, files) && /vitest/u.test(readsNone(JSON.stringify({ scripts: { test: "vitest run" } }), files)),
  "it reads nothing where no test file is one node runs by itself (Python, .ts, none), or another runner runs them, and something where one is");

// ---- the verdict ----
const one = verdict([{ file: "t.mjs", result: "passed" }, { file: "u.mjs", result: "failed" }], { base: "0123456789abcdef", bugs: "#7" });
ok(one.line && !one.mend && one.line.includes("#7") && one.line.includes("0123456789ab"), "one test that fails on the base passes", one.line);
const none = verdict([{ file: "t.mjs", result: "passed" }, { file: "u.mjs", result: "timeout" }], { base: "0123456789abcdef" });
ok(!none.line && mended(`FAIL ${none.mend}`, { from: projectOf() }) && /No test|closes nothing/u.test(none.mend), "none failing, a stop at the limit counted as none, fails, saying its mend", none.mend);

// ---- the baseline beside a bug's tests: only the entries their own `not run:` lines need (#2403) ----
const skipOf = file => `${NOT_RUN} ${file} -> ${NOT_RUN}`;
{
  const was = JSON.stringify({ reads: ["skips"], listed: {} }), T = ["t/a.test.mjs"];
  const now = (listed, grown) => JSON.stringify({ reads: ["skips"], listed, ...(grown ? { grown } : {}) });
  ok(skipsAlone(was, now({ [skipOf(T[0])]: true }, { [skipOf(T[0])]: "why" }), T), "an entry and its reason for a changed test's `not run:` line are the baseline's change alone");
  ok(!skipsAlone(was, now({ [skipOf(T[0])]: { lines: 1 } }), T) && !skipsAlone(was, now({ [skipOf(T[0])]: true }, { [skipOf(T[0])]: 1 }), T), "an added entry of another value under \"listed\" or \"grown\" is not");
  ok(!skipsAlone(was, now({ [skipOf("t/a.test.mjs.x")]: true }), T) && !skipsAlone(was, now({ [skipOf("t/a")]: true }), T), "an entry for a file whose name only begins or is begun by the test's is not");
  ok(!skipsAlone(was, now({ [`${NOT_RUN} ${T[0]} -> b.test.mjs -> ${NOT_RUN}`]: true }), T) && !skipsAlone(was, now({ [NOT_RUN + " " + T[0]]: true }), T), "an entry the shape check files under another name (one holding \" -> \"), or with no \" -> \", is not");
  ok(!skipsAlone(was, `{"__proto__": true, ${now({ [skipOf(T[0])]: true }).slice(1)}`, T) && !skipsAlone(was, `{"reads": ["skips"], "listed": {"__proto__": true}}`, T) && !skipsAlone(was, was, T) && !skipsAlone(was, "[]", T) && !skipsAlone(was, "null", T), "a key named __proto__, nothing added, or a baseline that is no object is not");
}

// ---- the run on a merge commit, in a scratch repository ----
const script = fileURLToPath(new URL("../scripts/bug-fails-first.mjs", import.meta.url));
const tmp = scratchDir("bug-fails-first-test-");
const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" };
const git = (...a) => execFileSync("git", a, { cwd: tmp, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.writeFileSync(path.join(tmp, f), t); };
const runIt = (extra = {}, args = []) => { const r = spawnSync(process.execPath, [...args, script, "--run"], { cwd: tmp, env: { ...env, ...extra }, encoding: "utf8" }); return { status: r.status, out: `${r.stdout}${r.stderr}` }; };
// (a pull request's branch merged into the base, as GitHub checks one out: HEAD^1 the base, HEAD^2 its head)
const merged = (branch, change) => {
  git("checkout", "-q", "main"); git("checkout", "-q", "-b", branch); change(); git("add", "-A"); git("commit", "-q", "-m", branch);
  git("checkout", "-q", "main"); git("checkout", "-q", "--detach"); git("merge", "-q", "--no-ff", "-m", `merge ${branch}`, branch);
};
const test = body => `import { sum } from "../src/sum.mjs";\nif (${body}) process.exit(1);\n`;
git("init", "-q", "-b", "main");
put("core-manifest.md", "# Core manifest\n\n| *shape check* | `checks/shape.json` |\n");
put("checks/shape.json", JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src/"], tests: ["test/"] }));
put("src/sum.mjs", "export const sum = xs => xs.slice(1).reduce((a, b) => a + b, 0);\n"); // (the bug: the first is dropped)
put("test/old.test.mjs", test("sum([]) !== 0"));
git("add", "-A"); git("commit", "-q", "-m", "base");

merged("fails-first", () => { put("src/sum.mjs", "export const sum = xs => xs.reduce((a, b) => a + b, 0);\n"); put("test/sum.test.mjs", test("sum([1, 2]) !== 3")); });
let r = runIt({ BUGS: "#7" });
ok(r.status === 0 && /test\/sum\.test\.mjs on the base: failed/u.test(r.out) && /test\/sum\.test\.mjs, a test file it adds or changes, fails on its base/u.test(r.out) && r.out.includes("#7"), "a test that fails on the base passes the check, naming the bug", r.out);
ok(git("worktree", "list", "--porcelain").split("\n").filter(l => l.startsWith("worktree ")).length === 1, "its working copy of the base is taken away");

merged("passes-first", () => { put("src/sum.mjs", "export const sum = xs => xs.reduce((a, b) => a + b, 0);\n"); put("test/old.test.mjs", test("sum([]) !== 0 || sum([5]) === 6")); });
r = runIt();
ok(r.status === 1 && /test\/old\.test\.mjs on the base: passed/u.test(r.out) && mended(r.out, { from: projectOf() }), "a changed test that passes on the base fails the check, saying its mend", r.out);

// #2221: hand the check a clock that expires each test immediately unless its turn is given a duration.
// The actual child decides the result of a run that fits. Only the check loads the clock.
merged("six-slow", () => {
  for (let i = 1; i <= 6; i++) put(`test/slow${i}.mjs`, test(i === 5 ? "sum([1]) !== 1" : "false"));
  put("clock.mjs", `
    let now = 0;
    Date.now = () => now;
    const times = JSON.parse(process.env.TIMES);
    globalThis.setTimeout = (expire, limit) => {
      console.log("allow", limit);
      const took = times.shift() ?? limit;
      now += Math.min(took, limit);
      if (took >= limit) queueMicrotask(expire);
    };
  `);
});
const slow = (...times) => runIt({ TIMES: JSON.stringify(times) }, ["--import", "./clock.mjs"]);
const allowed = out => [...out.matchAll(/^allow (\d+)$/gmu)].map(m => Number(m[1]) / 1000).join();
r = slow();
const cap = parseYaml(fs.readFileSync(new URL("../.github/workflows/own-description.yml", import.meta.url), "utf8")).jobs.bugs["timeout-minutes"];
const total = allowed(r.out).split(",").reduce((sum, seconds) => sum + Number(seconds), 0);
ok(total > 0 && total <= (cap - 10) * 60, "the runs leave ten minutes of the bugs job for setup and cleanup", total);
ok(r.status === 1 && allowed(r.out) === "300,300,300,300" && [5, 6].every(i => r.out.includes(`not run on the base: test/slow${i}.mjs`))
  && /FAIL .*incomplete.*Mend: .*budget/u.test(r.out) && mended(r.out, { from: projectOf() }),
  "six timeouts would take the whole job: four use the budget, both remaining files are named and proof fails with its mend", r.out);
r = slow(299000);
ok(r.status === 1 && allowed(r.out) === "300,300,300,300,1" && /slow5.mjs on the base: stopped at its limit of 1 s/u.test(r.out)
  && r.out.includes("not run on the base: test/slow6.mjs"), "a pass spends time too, the last run gets just the second left and its timeout proves nothing", r.out);
r = slow(299000, null, null, null, 999);
ok(r.status === 0 && allowed(r.out) === "300,300,300,300,1" && /slow5.mjs, .*fails on its base/u.test(r.out) && !r.out.includes("slow6"),
  "a failure just inside the budget decides despite the earlier timeouts", r.out);

merged("two-fail-first", () => { put("src/sum.mjs", "export const sum = xs => xs.reduce((a, b) => a + b, 0);\n"); put("test/t1.test.mjs", test("sum([1]) !== 1")); put("test/t2.test.mjs", test("sum([2]) !== 2")); });
r = runIt();
ok(r.status === 0 && (r.out.match(/ on the base: /gu) ?? []).length === 1, "the first test file that fails on the base decides, and the rest are not run", r.out);

if (process.platform !== "win32") {
  merged("a-linked-test", () => { put("src/sum.mjs", "export const sum = xs => xs.reduce((a, b) => a + b, 0);\n"); fs.symlinkSync("old.test.mjs", path.join(tmp, "test", "l.test.mjs")); });
  r = runIt();
  ok(r.status === 0 && /not run here: test\/l\.test\.mjs, which is a link in the pull request/u.test(r.out) && !/l\.test\.mjs on the base/u.test(r.out), "a test file that is a link in the pull request is named and not run", r.out);
}

merged("python", () => { put("test/sum_test.py", "assert True\n"); });
r = runIt();
ok(r.status === 0 && /not run here: test\/sum_test\.py/u.test(r.out) && /no test file is run on its base/u.test(r.out), "a test file node does not run by itself is named, and with none left nothing is asked", r.out);

merged("no-test", () => { put("src/sum.mjs", "export const sum = xs => xs.reduce((a, b) => a + b, 0);\n"); });
r = runIt();
ok(r.status === 0 && /adds or changes no test file/u.test(r.out), "a change with no test runs nothing, the line \"No test:\" asked by the description check", r.out);

// (where the base's manifest names in its row *test system* another system than this one, none is run and where the
// tests run is said; where it names this one, they run as before: #2265, point 5)
const here = { win32: "windows", darwin: "macos", linux: "linux" }[process.platform], other = here === "windows" ? "linux" : "windows";
const manifestWith = system => { git("checkout", "-q", "main"); put("core-manifest.md", `# Core manifest\n\n| *shape check* | \`checks/shape.json\` |\n${system ? `| *test system* | \`${system}\` |\n` : ""}`); git("add", "-A"); git("commit", "-q", "-m", `tests on ${system}`); };
for (const system of [other, here].filter(Boolean)) {
  manifestWith(system);
  merged(`on-${system}`, () => { put("src/sum.mjs", "export const sum = xs => xs.reduce((a, b) => a + b, 0);\n"); put("test/s.test.mjs", test("sum([1, 2]) !== 3")); });
  r = runIt();
  if (system === other) ok(r.status === 0 && /no test file is run on its base here: the project's tests run on (Windows|Linux) alone .*the run its builder records on the pull request/u.test(r.out) && !/ on the base: /u.test(r.out), "where the base's manifest says the tests run on another system alone, none is run, it says where they run, and it passes", r.out);
  else ok(r.status === 0 && /test\/s\.test\.mjs on the base: failed/u.test(r.out), "where it names the system this runs on, the tests run as before", r.out);
}
manifestWith(null);

// (a workspace's own package, linked from node_modules as npm links one: the test imports the base's, never HEAD's)
git("checkout", "-q", "main"); put(".gitignore", "node_modules\n"); put("package.json", JSON.stringify({ scripts: { test: "node --test" } }));
put("packages/lib/package.json", JSON.stringify({ name: "lib", type: "module", main: "index.mjs" })); put("packages/lib/index.mjs", "export const v = 1;\n");
git("add", "-A"); git("commit", "-q", "-m", "a workspace package");
fs.mkdirSync(path.join(tmp, "node_modules"), { recursive: true }); fs.symlinkSync(path.join("..", "packages", "lib"), path.join(tmp, "node_modules", "lib"), "junction");
merged("workspace", () => { put("packages/lib/index.mjs", "export const v = 2;\n"); put("test/w.test.mjs", "import { v } from \"lib\";\nif (v !== 2) process.exit(1);\n"); });
r = runIt();
ok(r.status === 0 && /test\/w\.test\.mjs on the base: failed/u.test(r.out) && fs.lstatSync(path.join(tmp, "node_modules", "lib")).isSymbolicLink(), "a test that imports a workspace's own package runs the base's copy of it, and the project's link is left as it was", r.out);
fs.rmSync(path.join(tmp, "node_modules"), { recursive: true, force: true });

git("checkout", "-q", "main"); put("package.json", JSON.stringify({ scripts: { test: "vitest run" } })); git("add", "-A"); git("commit", "-q", "-m", "vitest");
merged("vitest", () => { put("test/v.test.mjs", test("true")); });
r = runIt();
ok(r.status === 0 && /run by `vitest`/u.test(r.out) && !/on the base: /u.test(r.out), "where the base's package.json runs its tests with another runner, none is run, and the runner read is said", r.out);

// (a link at a folder of tests, made where the system lets a test make one without a right of its own)
if (process.platform !== "win32") {
  git("checkout", "-q", "main"); git("checkout", "-q", "-b", "linked");
  fs.symlinkSync(path.join(tmp, "outside"), path.join(tmp, "test2"));
  fs.rmSync(path.join(tmp, "package.json")); // (node runs the tests again)
  put("checks/shape.json", JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src/"], tests: ["test/", "test2/"] }));
  git("add", "-A"); git("commit", "-q", "-m", "a link at a tests folder"); git("checkout", "-q", "-B", "main");
  merged("through-link", () => { fs.unlinkSync(path.join(tmp, "test2")); put("test2/x.test.mjs", test("true")); });
  r = runIt();
  ok(!fs.existsSync(path.join(tmp, "outside")) && /not run here: test2\/x\.test\.mjs, which could not be written/u.test(r.out), "a test file whose way in the base's copy passes a link is not written through it, and is named", r.out);
}

ok(spawnSync(process.execPath, [script, "--nothing"], { cwd: tmp, env, encoding: "utf8" }).status === 2, "an argument it does not take is refused");
ok(spawnSync(process.execPath, [script, "--bugs", "--output", "--run"], { cwd: tmp, env, encoding: "utf8" }).status === 2, "an output file named as an option is refused");

// ---- the copy taken away: a link made before a throw is unlinked first, and what it leads to is left ----
{
  const scratch = path.join(tmp, "taken"), outside = path.join(tmp, "kept");
  fs.mkdirSync(path.join(scratch, "base"), { recursive: true }); fs.mkdirSync(outside, { recursive: true }); fs.writeFileSync(path.join(outside, "f"), "x");
  const copies = [];
  copyAt(tmp, "HEAD", [], scratch, [], copies);
  const link = path.join(scratch, "base", "node_modules");
  fs.symlinkSync(outside, link, "junction");
  takeAway(copies, scratch, [link], tmp); // the base reads the root from the fourth argument
  ok(!fs.existsSync(scratch) && fs.existsSync(path.join(outside, "f")), "the links a copy made are taken away before it, though the copy was never finished, and what they lead to is left");
}

// ---- --bugs: which issues the description closes are bugs, read through a stand-in gh, written to its output ----
{
  const bin = path.join(tmp, "bin"), output = path.join(tmp, "output");
  fs.mkdirSync(bin, { recursive: true });
  // (the stand-in answers an issue's route with its labels, #7 a bug, and a notes route with none)
  // (and #9 a feature whose "Done when" names a test written first)
  fs.writeFileSync(path.join(bin, "gh"), `#!${process.execPath}\nconst route = process.argv[3] ?? "";\nif (route.includes("/comments")) console.log("[]");\nelse console.log(JSON.stringify({ number: Number(route.split("/").at(-1)), state: "open", body: route.endsWith("/9") ? ${JSON.stringify(entry("a test written first and seen to fail."))} : "", user: { login: "o" }, labels: route.endsWith("/7") ? [{ name: "bug" }] : route.endsWith("/9") ? [{ name: "feature" }] : [] }));\n`, { mode: 0o755 });
  const bugsRun = (body, extra = {}) => { fs.rmSync(output, { force: true }); const s = spawnSync(process.execPath, [script, "--bugs", "--output", output], { cwd: tmp, env: { ...env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, PR_BODY: body, GITHUB_REPOSITORY: "o/r", ...extra }, encoding: "utf8" }); return { status: s.status, out: `${s.stdout}${s.stderr}`, written: fs.existsSync(output) ? fs.readFileSync(output, "utf8") : null }; };
  if (process.platform !== "win32") {
    const bug = bugsRun("Fixes #7, closes #8");
    ok(bug.status === 0 && bug.written === "bugs=#7\n", "the issues it closes labelled bug are written to the step's output, the others left out", JSON.stringify(bug));
    const none = bugsRun("Closes #8");
    ok(none.status === 0 && none.written === "bugs=\n", "one that closes no bug writes an empty line, so the tests are not run", JSON.stringify(none));
    const feature = bugsRun("Fixes #7, closes #9");
    ok(feature.status === 0 && feature.written === "bugs=#7 #9\n" && /#9, a feature whose "Done when" names a test written first/u.test(feature.out), "a feature's issue whose \"Done when\" names a test written first is written beside the bugs, so the tests are run on the base", JSON.stringify(feature));
    // (#2205: a bug in the tests themselves. Test files alone, with the line "No test:", leave the bug unasked, a
    // feature asked still; without the line, or with code or a doc beside the tests, the bug is asked as before)
    const run = "No test: the test was run 200 times on its base and failed 3 of them, at random.";
    fs.appendFileSync(path.join(tmp, ".git", "info", "exclude"), "\n/bin/\n/output\n"); // (the stand-in and the output, left out of each change)
    git("checkout", "-q", "main"); git("add", "-A"); git("commit", "-q", "--allow-empty", "-m", "what the cases before left"); // (so each change below holds its own files alone)
    merged("tests-alone", () => { put("test/old.test.mjs", test("sum([]) !== 0 && sum([]) !== -0")); put("test/more.test.mjs", test("false")); });
    const alone = bugsRun(`Fixes #7, closes #9\n\n${run}`);
    ok(alone.status === 0 && alone.written === "bugs=#9\n" && /#7, labelled `bug`, and changes nothing but its test files \(2\)/u.test(alone.out) && alone.out.includes("No test:"), "a change of test files alone whose description holds the line \"No test:\" leaves the bug unasked, saying why, and asks the feature still", JSON.stringify(alone));
    const unsaid = bugsRun("Fixes #7");
    ok(unsaid.status === 0 && unsaid.written === "bugs=#7\n" && !/changes nothing but/u.test(unsaid.out), "test files alone with no line \"No test:\" ask the bug as before", JSON.stringify(unsaid));
    const empty = bugsRun("Fixes #7\n\nNo test:");
    ok(empty.written === "bugs=#7\n", "a line \"No test:\" with nothing after it asks the bug as before", JSON.stringify(empty));
    merged("tests-and-code", () => { put("test/old.test.mjs", test("sum([]) !== 0 && sum([]) !== -0")); put("src/sum.mjs", "export const sum = xs => xs.reduce((a, b) => a + b, 0);\n"); });
    const code = bugsRun(`Fixes #7\n\n${run}`);
    ok(code.written === "bugs=#7\n" && !/changes nothing but/u.test(code.out), "tests changed beside code, with the line \"No test:\", still ask the bug", JSON.stringify(code));
    merged("tests-and-a-doc", () => { put("test/old.test.mjs", test("sum([]) !== 0 && sum([]) !== -0")); put("README.md", "# Sum\n"); });
    const doc = bugsRun(`Fixes #7\n\n${run}`);
    ok(doc.written === "bugs=#7\n" && !/changes nothing but/u.test(doc.out), "tests changed beside a file that is no test, with the line \"No test:\", still ask the bug", JSON.stringify(doc));
    // (#2403: beside the tests, the shape check's baseline may add only the entries a changed test's `not run:` line
    // needs; an entry of another kind or another file, one changed or taken out, or code beside it, asks the bug)
    const BASELINE = "checks/shape-baseline.json", SKIP = skipOf("test/old.test.mjs");
    const baseline = { reads: ["skips"], grown: { [SKIP]: "old" }, listed: { [SKIP]: true, "function: src/sum.mjs#sum": { lines: 1 } } };
    const withEntries = (grown, listed, from = baseline) => JSON.stringify({ ...from, grown: { ...from.grown, ...grown }, listed: { ...from.listed, ...listed } }, null, 2);
    git("checkout", "-q", "main"); put(BASELINE, `${JSON.stringify(baseline, null, 2)}\n`); git("add", "-A"); git("commit", "-q", "-m", "a baseline");
    const NEW = skipOf("test/more.test.mjs"), more = () => put("test/more.test.mjs", test("false"));
    const asked = (branch, change, what) => { merged(branch, change); const got = bugsRun(`Fixes #7\n\n${run}`); ok(got.written === "bugs=#7\n" && !/changes nothing but/u.test(got.out), what, JSON.stringify(got)); };
    merged("tests-and-their-skip", () => { more(); put(BASELINE, withEntries({ [NEW]: "Windows holds no such name." }, { [NEW]: true })); });
    const skip = bugsRun(`Fixes #7\n\n${run}`);
    ok(skip.written === "bugs=\n" && /changes nothing but its test files \(1\)/u.test(skip.out), "tests beside the baseline entries their own `not run:` line needs, with the line \"No test:\", leave the bug unasked", JSON.stringify(skip));
    asked("tests-and-another-entry", () => { more(); put(BASELINE, withEntries({}, { [NEW]: true, "function: src/sum.mjs#other": { lines: 9 } })); }, "a baseline entry of another kind beside them still asks the bug");
    asked("tests-and-an-unchanged-file's-skip", () => { more(); put(BASELINE, withEntries({}, { [skipOf("test/third.test.mjs")]: true })); }, "a `not run:` entry naming a test file the change leaves as it was still asks the bug");
    asked("tests-and-an-entry-changed", () => { more(); put(BASELINE, withEntries({ [NEW]: "a reason" }, { [NEW]: true, "function: src/sum.mjs#sum": { lines: 40 } })); }, "an entry the baseline held, changed beside the test's own, still asks the bug");
    asked("tests-and-an-entry-gone", () => { more(); const { [SKIP]: _gone, ...kept } = baseline.listed; put(BASELINE, withEntries({}, { [NEW]: true }, { ...baseline, listed: kept })); }, "an entry the baseline held, taken out beside the test's own, still asks the bug");
    asked("tests-and-a-reads-change", () => { more(); put(BASELINE, withEntries({}, { [NEW]: true }, { ...baseline, reads: [] })); }, "a baseline whose readers changed beside the test's own entry still asks the bug");
    asked("tests-skip-and-code", () => { more(); put(BASELINE, withEntries({}, { [NEW]: true })); put("src/sum.mjs", "export const sum = () => 0;\n"); }, "tests, their `not run:` entry and code still ask the bug");
    asked("tests-and-a-bad-baseline", () => { more(); put(BASELINE, "{ not json"); }, "a baseline that is no JSON beside the tests still asks the bug");
  }
  const noRepo = bugsRun("Fixes #7", { GITHUB_REPOSITORY: "../x" });
  ok(noRepo.status === 0 && noRepo.written === "bugs=\n" && /names no repository/u.test(noRepo.out), "a GITHUB_REPOSITORY that names no repository reads no issue and asks nothing", JSON.stringify(noRepo));
  // (a project's: the core's copy under core/, its manifest naming the modules it takes)
  git("checkout", "-q", "main"); put("core/roles/builder.md", "# The builder\n"); put("core/floor/security.md", "# The floor\n");
  put("core-manifest.md", "# Core manifest\n\n| *shape check* | `checks/shape.json` |\n\nModules: `tasks/tests.md`\nNot taken: `tasks/bugs.md` (no bugs here)\n");
  git("add", "-A"); git("commit", "-q", "-m", "bugs.md left out"); merged("left-out", () => put("notes.txt", "x\n"));
  const left = bugsRun("Fixes #7");
  ok(left.written === "bugs=\n" && /leaves bugs\.md out/u.test(left.out), "where the base's manifest leaves bugs.md out, nothing is asked", JSON.stringify(left));
}

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);
