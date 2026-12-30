// Tests that a tree that passed is not run again (scripts/select-passed.mjs, select.mjs's --passed; tasks/test-runs.md; #457):
// a push that merges a pull request's head, in a scratch repository, and the one question asked of the host, here a local
// server standing in for it: which check's run counts, which of two runs decides (#733), and what the run takes where the
// host cannot be asked. Split from the selection's test (select-test.mjs; #943). Run by the core's tests workflow
// (.github/workflows/tests.yml).
//
//   node tests/select-passed-test.mjs
import { execFileSync, spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHARACTERS } from "../scripts/hurry.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { mended } from "../scripts/mend.mjs";
import { passedWhole } from "../scripts/select-passed.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500).replace(/\n/g, "\n     ")}`}`); } };
const script = fileURLToPath(new URL("../scripts/select.mjs", import.meta.url));

// ---- a scratch repository: a project of one source file and its test, and a base the pull requests branch from ----
const dir = scratchDir("select-passed-test-");
const git = (...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
put("src/tool.js", "export const tool = 2;\n"); put("test/run.test.js", "import '../src/tool.js';\n");
put("checks/shape.json", JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src", "test"], tests: ["test/"] }));
put("README.md", "# Project\n");
git("init", "-q", "-b", "main");
git("add", "-A"); git("commit", "-q", "-m", "base");
const envFile = path.join(dir, "env");
let r;

// ---- a tree that passed is not run again (#457): a push that merges a pull request's head ----
// (a branch off main that changes a file no reader reads, so its run selected the whole suite, merged with a merge
// commit; `merged` makes it, `moved` moves main first, so the head is not up to date)
const merged = ({ moved = false, file = "README.md", text = null } = {}) => {
  git("checkout", "-q", "-b", `pr${++n}`, "main");
  put(file, text ?? `# changed ${n}\n`); git("add", "-A"); git("commit", "-q", "-m", `change ${n}`);
  git("checkout", "-q", "main");
  if (moved) { put(`docs/other${n}.md`, "moved\n"); git("add", "-A"); git("commit", "-q", "-m", `main moved ${n}`); }
  git("merge", "-q", "--no-ff", "-m", `merge ${n}`, `pr${n}`);
  return git("rev-parse", "HEAD^2").trim();
};
let n = 0;
const passedHere = async (asked, selects = () => ({ all: true })) => { const was = process.cwd(); process.chdir(dir); try { return await passedWhole({ check: "tests", selects, asked }); } finally { process.chdir(was); } };
const yes = async () => true;
let head = merged();
let p = await passedHere(async (sha, check) => sha === head && check === "tests");
ok(p.none === true && p.why.includes(head.slice(0, 12)), "a merge whose tree is its head's, whose change selects the whole suite and whose check passed on that head selects nothing", JSON.stringify(p));
p = await passedHere(async () => "a run of it did not pass");
ok(p.all === true && /did not pass on the merged head .*a run of it did not pass/.test(p.why), "a check that did not pass on the head runs the whole suite, saying why", p.why);
p = await passedHere(yes, () => ({ all: false, tests: ["test/run.test.js"] }));
ok(p.all === true && /selected 1 tests, not the whole suite/.test(p.why), "a pull request whose run selected some tests only runs the whole suite here", p.why);
merged({ moved: true });
p = await passedHere(yes);
ok(p.all === true && /held another tree: it was not up to date/.test(p.why), "a head that was not up to date with main runs the whole suite", p.why);
put("CHANGES.md", "a commit straight on main\n"); git("add", "-A"); git("commit", "-q", "-m", "no merge");
p = await passedHere(yes);
ok(p.all === true && /merges no two commits/.test(p.why), "a commit that merges nothing, as a squash or a rebase makes, runs the whole suite", p.why);

// The last Rust path is visible only in the diff. Replaying that diff must keep the uncertainty (#3392).
for (const [file, large] of [["src/lib.rs"], ["test/api.rs"], ["Cargo.toml"], ["Cargo.lock"], ["src/lib.rs", true]]) {
  put(file, "");
  if (large) {
    put("src/large.js", " ".repeat(CHARACTERS + 1));
    git("add", "src/large.js");
  }
  git("add", file); git("commit", "-qm", "one Rust path");
  fs.unlinkSync(path.join(dir, file));
  merged();
  const summary = path.join(dir, "summary");
  for (const push of [false, true]) {
    const env = { ...process.env, SELECT_BASE: push ? "" : "HEAD^1", GH_TOKEN: "", GITHUB_EVENT_NAME: "push", GITHUB_ENV: envFile, GITHUB_STEP_SUMMARY: summary };
    const out = execFileSync(process.execPath, [script, "--env", "RUN", "--first", "off", ...push ? ["--passed", "tests"] : []], { cwd: dir, env, encoding: "utf8" });
    ok(fs.readFileSync(envFile, "utf8") === "RUN=all\n" && fs.readFileSync(summary, "utf8") === out &&
      (!large || /large\.js.*leaves as it was.*past the .*selection reads/u.test(out)) &&
      /whole suite.*Rust test reach is unknown.*cannot verify execution/u.test(out) && !/\d+ tests/u.test(out),
      `removing ${file}${large ? " over the size limit" : ""} gives no test count on ${push ? "replay" : "selection"}`, out);
    fs.unlinkSync(envFile); fs.unlinkSync(summary);
  }
  if (large) fs.unlinkSync(path.join(dir, "src/large.js"));
}

// (from the command line: the host asked with the token, a test server standing in for it)
head = merged();
const asks = [];
const server = http.createServer((req, res) => {
  asks.push({ url: req.url, auth: req.headers.authorization });
  const ok2 = req.url.startsWith(`/repos/moss/bark/commits/${head}/check-runs?check_name=tests&`);
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ check_runs: ok2 ? [...before, { id: 9, name: "tests", status: "completed", conclusion: state, app: { slug: app }, started_at: "2026-11-19T10:00:00Z" }] : [] }));
});
// (`before`: an older run of the check on the same head, as the former draft gate left one, #733)
let state = "success", app = "github-actions", before = [];
await new Promise(done => server.listen(0, "127.0.0.1", done));
const host = { GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, GITHUB_REPOSITORY: "moss/bark", GH_TOKEN: "pretend" };
const runLive = (args, env, preload = []) => new Promise(done => {
  const c = spawn(process.execPath, [...preload, script, ...args], { cwd: dir, env: { ...process.env, GITHUB_EVENT_NAME: "push", SELECT_BASE: "", GITHUB_ENV: "", GITHUB_STEP_SUMMARY: "", ...env } });
  let out = ""; c.stdout.on("data", d => { out += d; }); c.stderr.on("data", d => { out += d; }); c.on("close", status => done({ status, out }));
});
fs.writeFileSync(envFile, "");
r = await runLive(["--env", "RUN", "--passed", "tests"], { ...host, GITHUB_ENV: envFile });
ok(r.status === 0 && /The selection: none of \d+ tests: the merged head/.test(r.out) && fs.readFileSync(envFile, "utf8") === "RUN=none\n" && asks.at(-1)?.auth === "Bearer pretend",
  "on a push, given --passed, it asks the host with the token, and where the check passed on the merged head it writes \"none\" for the steps after it, never an empty list a runner would read as every test", `${r.out}\n${fs.readFileSync(envFile, "utf8")}`);
app = "another-app"; fs.writeFileSync(envFile, "");
r = await runLive(["--env", "RUN", "--passed", "tests"], { ...host, GITHUB_ENV: envFile });
ok(r.status === 0 && fs.readFileSync(envFile, "utf8") === "RUN=all\n" && /no run of it by GitHub Actions/.test(r.out), "a check of that name another app posted, passed or not, says nothing of the suite: the whole suite runs", r.out);
app = "github-actions"; state = "failure"; fs.writeFileSync(envFile, "");
r = await runLive(["--env", "RUN", "--passed", "tests"], { ...host, GITHUB_ENV: envFile });
ok(r.status === 0 && fs.readFileSync(envFile, "utf8") === "RUN=all\n" && /did not pass on the merged head/.test(r.out), "where the check failed there, the whole suite runs", r.out);
state = "success"; before = [{ id: 3, name: "tests", status: "completed", conclusion: "failure", app: { slug: "github-actions" }, started_at: "2026-11-19T09:00:00Z" }]; fs.writeFileSync(envFile, "");
r = await runLive(["--env", "RUN", "--passed", "tests"], { ...host, GITHUB_ENV: envFile });
ok(r.status === 0 && fs.readFileSync(envFile, "utf8") === "RUN=none\n", "a draft's failed gate before the run that passed on the same head is read as the older: its newest run decides (#733)", r.out);
state = "failure"; before = [{ id: 3, name: "tests", status: "completed", conclusion: "success", app: { slug: "github-actions" }, started_at: "2026-11-19T09:00:00Z" }]; fs.writeFileSync(envFile, "");
r = await runLive(["--env", "RUN", "--passed", "tests"], { ...host, GITHUB_ENV: envFile });
ok(r.status === 0 && fs.readFileSync(envFile, "utf8") === "RUN=all\n" && /its newest run did not pass/.test(r.out), "and a pass before a newer run that failed is no pass: the whole suite runs", r.out);
before = []; state = "success";
fs.writeFileSync(envFile, "");
r = await runLive(["--env", "RUN", "--passed", "tests"], { ...host, GH_TOKEN: "", GITHUB_ENV: envFile });
ok(r.status === 0 && fs.readFileSync(envFile, "utf8") === "RUN=all\n" && /no repository or token/.test(r.out), "with no token, the host is not asked and the whole suite runs", r.out);

// An incomplete read on replay is not evidence that the pull request selected the whole suite.
fs.unlinkSync(envFile);
const cs = "src/Rules.cs", workflow = ".github/workflows/core.yml";
const pin = ref => `uses: ${CORE}/.github/workflows/core.yml@${ref}\n`;
put(workflow, pin("first"));
put("src/App.csproj", "<Project />\n");
put(cs, "namespace App; ref class Rules { }\n"); // the grammar cannot read this declaration
git("add", "-A"); git("commit", "-q", "-m", "base for replay");
const replay = async (file, text, prepare = () => {}) => {
  head = merged({ file, text });
  prepare();
  const calls = asks.length;
  const result = await runLive(["--env", "RUN", "--passed", "tests"], { ...host, GITHUB_ENV: envFile });
  const run = fs.readFileSync(envFile, "utf8");
  fs.unlinkSync(envFile);
  return { ...result, run, calls: asks.length - calls };
};
r = await replay(cs, "namespace App; class Rules { }\n");
ok(r.status === 0 && r.run === "RUN=all\n" && !r.calls && /declared at the base cannot be read/.test(r.out),
  "an unread C# declaration at the base runs all tests without asking the host", r.out);
r = await replay(cs, "namespace App; class Other { }\n");
ok(r.status === 0 && r.run === "RUN=none\n" && r.calls === 1,
  "a confirmed loss of a C# declaration still permits a successful whole run to stand", r.out);
r = await replay("src/tool.js", "export const tool = 3;\n", () => {
  git("update-index", "--skip-worktree", "src/tool.js");
  fs.unlinkSync(path.join(dir, "src/tool.js"));
});
ok(r.status === 0 && r.run === "RUN=all\n" && !r.calls, "a changed source missing only from the checkout cannot prove a whole run", r.out);
git("update-index", "--no-skip-worktree", "src/tool.js");
git("checkout", "--", "src/tool.js");
let blob;
r = await replay(workflow, pin("second"), () => {
  const id = git("rev-parse", `HEAD^1:${workflow}`).trim();
  blob = path.join(dir, ".git/objects", id.slice(0, 2), id.slice(2));
  fs.renameSync(blob, blob + ".held");
});
fs.renameSync(blob + ".held", blob);
ok(r.status === 0 && r.run === "RUN=all\n" && !r.calls, "an unread base workflow may have changed pins only", r.out);

// A limit stops the selection. On a push that says nothing about what the pull request ran.
head = merged({ file: "src/large.js", text: " ".repeat(CHARACTERS + 1) });
const asked = asks.length;
for (const push of [false, true]) {
  fs.writeFileSync(envFile, "");
  r = await runLive(["--env", "RUN", ...push ? ["--passed", "tests"] : ["--first", "off"]],
    { ...host, SELECT_BASE: push ? "" : "HEAD^1", GITHUB_ENV: envFile });
  ok(r.status === 0 && fs.readFileSync(envFile, "utf8") === "RUN=all\n" && /the whole suite, 1 tests: the changed files hold/.test(r.out) && asks.length === asked,
    push ? "an unfinished replay runs the whole suite without asking whether the check passed" : "past the size limit a pull request runs the whole suite and says why", r.out);
}
// A sparse replay can change the copy path even with an explicit config, or choose a different config.
fs.unlinkSync(envFile);
fs.unlinkSync(path.join(dir, "src/large.js"));
// A temporary error on the first lookup must survive a later successful read of the same path.
const failOnce = file => ["--import", "data:text/javascript," + encodeURIComponent(`
  import fs from "node:fs";
  import path from "node:path";
  const file = path.resolve(${JSON.stringify(file)});
  const method = ${JSON.stringify(file === "AGENTS.md" ? "lstatSync" : "openSync")};
  const original = fs[method];
  fs[method] = (name, ...rest) => {
    if (typeof name === "string" && path.resolve(name) === file) {
      fs[method] = original;
      console.error("injected EIO");
      throw Object.assign(new Error("read failed"), { code: "EIO" });
    }
    return original(name, ...rest);
  };
`)];
const selected = async (config, push, preload = [], event = {}) => {
  const calls = asks.length;
  fs.writeFileSync(envFile, "");
  const result = await runLive([...config, "--env", "RUN", ...push ? ["--passed", "tests"] : ["--first", "off"]],
    { ...host, SELECT_BASE: push ? "" : "HEAD^1", GITHUB_ENV: envFile, ...event }, preload);
  const run = fs.readFileSync(envFile, "utf8");
  fs.unlinkSync(envFile);
  return { ...result, run, calls: asks.length - calls };
};
const omit = file => {
  git("update-index", "--skip-worktree", file);
  fs.unlinkSync(path.join(dir, file));
  return () => {
    git("update-index", "--no-skip-worktree", file);
    git("checkout", "--", file);
  };
};
const sparse = async (rules, file, config = []) => {
  git("add", "-A"); git("commit", "-q", "-m", "selection settings");
  head = merged({ file, text: `export const value = ${n};\n` });
  const pr = await selected(config, false), full = await selected(config, true);
  ok(pr.status === 0 && /1 of 2 tests/.test(pr.out) && full.status === 0 && /selected 1 tests/.test(full.out) && !pr.calls && !full.calls,
    `with ${rules} the PR selects one test and a complete push runs both`, pr.out + full.out);
  for (const pushing of [true, false]) {
    const error = await selected(config, pushing, failOnce(rules));
    ok(error.status === 0 && error.run === "RUN=all\n" && !error.calls && /injected EIO/.test(error.out) && error.out.includes(rules),
      `a transient failure reading ${rules} runs all without a lookup on a ${pushing ? "push" : "PR"}`, error.out);
  }
  const restore = omit(rules);
  const missing = await selected(config, true);
  ok(missing.status === 0 && /the whole suite, 2 tests/.test(missing.out) && missing.out.includes(rules) && !missing.calls && missing.run === "RUN=all\n",
    `without tracked ${rules} a replay cannot use an earlier pass`, missing.out);
  restore();
};
const shape = code => JSON.stringify({ baseline: "b.json", code: [code, "test"], tests: ["test/"] });
const row = "| *shape check* | `checks/custom.json` |\n";
put("test/run.test.js", "import '../app/value.mjs'; 'vendor/core/scripts/tool.mjs';\n");
put("test/quiet.test.js", "export {};\n");
put("checks/shape.json", shape("lib"));
put("checks/custom.json", shape("app"));
put("AGENTS.md", row);
await sparse("AGENTS.md", "app/value.mjs");
// A runner that discovers tests on disk can pass with one missing, even given RUN=all.
const incomplete = async file => {
  const restore = omit(file);
  const pr = await selected([], false), push = await selected([], true);
  restore();
  ok(pr.status === 1 && !pr.run && !pr.calls && pr.out.includes(file) && mended(pr.out),
    `a PR missing ${file} fails before it can claim a pass and says the mend`, pr.out);
  ok(push.status === 0 && push.run === "RUN=all\n" && !push.calls && push.out.includes(file),
    `a push missing ${file} requests all tests without asking about a pass`, push.out);
};
await incomplete("test/quiet.test.js");
// The data change needs a whole run. A complete replay would trust a green check on this tree.
const named = ["checks/data.json"];
put(named[0], JSON.stringify({ baseline: "b.json", code: ["app"], tests: ["test/", "checks/*.test.js"] }));
put("checks/data.test.js", "import assert from 'node:assert/strict'; import fs from 'node:fs'; assert.ok(!fs.existsSync('value.txt'));\n");
git("add", "checks"); git("commit", "-q", "-m", "one test beside the config");
head = merged({ file: "value.txt", text: "new\n" });
await incomplete("test/quiet.test.js");
await incomplete("app/value.mjs");
const rerun = { GITHUB_EVENT_NAME: "pull_request", GITHUB_RUN_ATTEMPT: "2", SELECT_BASE: "" };
const refused = res => res.status === 1 && !res.run && !res.calls && mended(res.out);
// Omit just checks/ on the PR, then just test/ on a rerun with no base.
for (const keepConfig of [false, true]) {
  git("sparse-checkout", "set", "--cone", "src", "app", ".github", keepConfig ? "checks" : "test");
  const pr = await selected(named, false, [], keepConfig ? rerun : { GITHUB_EVENT_NAME: "pull_request" });
  const omitted = keepConfig ? "test/quiet.test.js" : "checks/data.test.js";
  ok(!fs.existsSync(path.join(dir, omitted)) && fs.existsSync(path.join(dir, named[0])) === keepConfig &&
    refused(pr), keepConfig ? "a sparse PR rerun fails even without a base" : "a sparse PR fails even without the config that lists its tests", pr.out);
}
git("sparse-checkout", "disable");
r = await selected(named, false, [], rerun);
ok(r.status === 0 && r.run === "RUN=all\n" && !r.calls, "a complete PR rerun still requests all tests", r.out);
r = await selected(named, true, [], rerun);
ok(refused(r) && r.out.includes("--passed"), "a PR rerun cannot use --passed even with no base", r.out);
git("rm", "-q", "test/quiet.test.js");
r = await selected([], false, failOnce("AGENTS.md"));
git("restore", "--source=HEAD", "--staged", "--worktree", "test/quiet.test.js");
ok(refused(r) && r.out.includes("injected EIO") && r.out.includes("test/quiet.test.js"), "an unread setting cannot hide a tracked test missing even from the index", r.out);
r = await selected(named, true);
ok(r.status === 0 && r.run === "RUN=none\n" && r.calls === 1, "a complete push still reuses a passing whole run for the data change", r.out);
// The other direction: with the rules missing only on the PR, the default config would select one
// for this change, and the complete replay would mistake its success for a pass of both.
put("test/run.test.js", "import '../lib/value.mjs'; 'vendor/core/scripts/tool.mjs';\n");
git("add", "-A"); git("commit", "-q", "-m", "a test of lib");
head = merged({ file: "lib/value.mjs", text: "export const value = 1;\n" });
const restore = omit("AGENTS.md");
r = await selected([], false);
restore();
ok(refused(r) && r.out.includes("AGENTS.md"), "a PR missing the tracked settings cannot earn a pass", r.out);
r = await selected([], true);
ok(r.status === 0 && r.run === "RUN=none\n" && r.calls === 1, "the complete push can reuse a successful whole run", r.out);
put("test/run.test.js", "import '../app/value.mjs'; 'vendor/core/scripts/tool.mjs';\n");
put("core-manifest.md", `Core: ${CORE} at ${"a".repeat(40)}, copied whole under vendor/core/ (never edited here).\n`);
await sparse("core-manifest.md", "vendor/core/scripts/tool.mjs", ["checks/shape.json"]);
put("scripts/core-path.mjs", "export {};\n");
put("AGENTS.md", "# Core\n");
put("hidden/AGENTS.md", row);
await sparse("hidden/AGENTS.md", "app/value.mjs");
head = merged({ file: "test/run.sh", text: "exit 0\n" });
await incomplete("test/run.sh");
server.close();

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;
