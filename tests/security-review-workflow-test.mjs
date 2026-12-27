// The security-review workflow's own shell (.github/workflows/security-review.yml), run as GitHub runs it
// (workflow-run.mjs) for each kind of input it branches on (#625; the kinds E1, E10, E12, E13, W12, P5, P7, P11, R7 and
// PL3 of the pass recorded in reports/2026-11-18-the-security-review-status-read-whole.md): held(), which sets BOUND;
// the sync-shape filter and the merge filter, which decide whether a proof runs; the loop that reads commenters' rights;
// a default branch whose core lacks one of the check's scripts; the inputs root, advisory and reviewers; and each
// pull_request action the callers list. GitHub's API is a stand-in `gh` whose answers each case sets, and which logs
// each route read and each status posted, so that what the shell asked and what it posted are read, never what it says
// of itself. The scripts the shell runs are the core's own, as they stand. Git, jq, bash, timeout and Node's own modules.
//
//   node tests/security-review-workflow-test.mjs
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CORE } from "../scripts/core-address.mjs";
import { checkoutStandIn, removeScratch, root, scratchDir, scratchEnv, tally } from "../scripts/scratch-core.mjs";
import { DONE, LAST, openingOf } from "../scripts/last-line.mjs";
import { mended } from "../scripts/mend.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { runWorkflow } from "../scripts/workflow-run.mjs";

const self = fileURLToPath(import.meta.url);
const WORKFLOW = fs.readFileSync(path.join(root, ".github/workflows/security-review.yml"), "utf8");
const slash = (p) => p.replace(/\\/g, "/");
const sha = (c) => c.repeat(40);
const BASE = sha("0"), SEEN = sha("1"), HEAD = sha("2"), MAIN = sha("3"), OWN = sha("4");
const FIRST = sha("5"), MERGE = sha("6"), BEFORE = sha("7");
const OPENED = "2026-11-15T09:00:00Z", CAME = "2026-11-16T00:00:00Z";

// ---- the default branch: the core's scripts at its root (root ".") and under core/ (the default root), in one repository ----
function fixture(tmp, env) {
  const repo = path.join(tmp, "repo");
  for (const at of [".", "core"]) {
    fs.cpSync(path.join(root, "scripts"), path.join(repo, at, "scripts"), { recursive: true });
    fs.copyFileSync(path.join(root, ".node-version"), path.join(repo, at, ".node-version"));
  }
  const git = (...args) => execFileSync("git", args, { cwd: repo, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  // Most cases exercise the prior paired policy, including its historical cutoff.
  fs.mkdirSync(path.join(repo, ".github"));
  fs.writeFileSync(path.join(repo, ".github/review-policy.json"), '{"mode":"paired"}');
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-q", "-m", "the default branch");
  // (GitHub's stand-in: a GET answered from the case's data, a route's pattern to its answer, {$fail} an error of the
  // host's and {$slow} an answer that comes after that many seconds; none found, gh's own 404; each GET and each post
  // logged as a line of JSON; --jq read only as ".key", the one form the shell uses)
  const bin = path.join(tmp, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "gh"), `#!/usr/bin/env node
const fs = require("fs");
const a = process.argv.slice(2), data = JSON.parse(fs.readFileSync(process.env.GH_DATA, "utf8"));
const log = (entry) => fs.appendFileSync(process.env.GH_LOG, JSON.stringify(entry) + "\\n");
const route = a.find((x, i) => i > 0 && !x.startsWith("-") && !["-X", "--input", "--jq"].includes(a[i - 1]));
if (a.includes("-X")) { log({ post: route, body: JSON.parse(fs.readFileSync(0, "utf8")) }); process.exit(0); }
log({ get: route });
const found = Object.entries(data).find(([pattern]) => new RegExp(pattern).test(route));
if (!found) { console.error("gh: Not Found (HTTP 404)"); process.exit(1); }
const v = found[1];
if (typeof v?.$raw === "string") { fs.writeFileSync(1, v.$raw); if (!v.$fail) process.exit(0); }
if (v && v.$fail) { console.error("gh: " + v.$fail); process.exit(1); }
if (v && v.$slow) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, v.$slow * 1000);
if (a.includes("--jq")) { const f = a[a.indexOf("--jq") + 1]; if (!/^\\.\\w+$/.test(f)) process.exit(3); console.log(String(v?.[f.slice(1)] ?? "")); process.exit(0); }
console.log(JSON.stringify(a.includes("--slurp") ? [v] : v));
`, { mode: 0o755 });
  // (the runner's jq ends a line with LF, a Windows jq with CRLF, which `for login in $(jq -r ...)` keeps in each login:
  // there the same jq runs with --binary)
  if (execFileSync("jq", ["-rn", '"a"'], { env, encoding: "utf8" }).includes("\r")) {
    const real = execFileSync(process.platform === "win32" ? "where" : "which", ["jq"], { env, encoding: "utf8" }).split(/\r?\n/)[0];
    fs.writeFileSync(path.join(bin, "jq"), `#!/bin/sh\nexec "${slash(real)}" --binary "$@"\n`, { mode: 0o755 });
  }
  return { repo, bin, blob: (p) => git("rev-parse", `HEAD:${p}`) };
}

// ---- one run of the workflow ----
// `files` and `commits` are the pull request's, as GitHub lists them; `comments` follow Codex's summary of `reviewed`;
// `data` adds routes; `inputs` the call's; `missing` the scripts the default branch's core lacks, `broken` those that
// fail as they run; `action` the event's;
// `copyAt` the folder the default branch's manifest names for the copy of the core (a manifest is written, #918);
// `head` the pull request's head, `stand` scripts of the default branch's core replaced, a path to its text.
function runCase(fx, env, tmp, { workflow = WORKFLOW, files = [{ filename: "notes.txt" }], cut = 0, commits = [{ sha: SEEN, parents: [{ sha: BASE }] }, { sha: HEAD, parents: [{ sha: SEEN }] }],
  reviewed = SEEN, comments = [], data = {}, inputs = { advisory: false, root: "." }, missing = [], broken = [], action = "synchronize", base = {}, copyAt = null, head = HEAD, stand = {}, run = null, draft = false, opened = OPENED } = {}) {
  const dir = fs.mkdtempSync(path.join(tmp, "case-"));
  const ghData = path.join(dir, "data.json"), ghLog = path.join(dir, "log");
  const repoOf = { full_name: "someone/project", id: 44, default_branch: "main" };
  const pull = { number: 7, state: "open", draft, created_at: opened, changed_files: files.length + cut, commits: commits.length,
    head: { sha: head, ref: "change", repo: repoOf }, base: { sha: BASE, ref: "main", repo: { ...repoOf, owner: { login: "someone" } } }, user: { login: "someone", type: "User" } };
  const state = { code_review: { commit_sha: reviewed, status: "completed" }, security_review: { commit_sha: reviewed, has_any_findings: false, has_unresolved_findings: false, status: "completed" } };
  const summary = { user: { login: "chatgpt-codex-connector[bot]", type: "Bot" }, author_association: "NONE", created_at: "2026-11-15T10:00:00Z", updated_at: "2026-11-15T10:00:00Z",
    body: `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify(state)} -->\n<details>the table</details>` };
  fs.writeFileSync(ghData, JSON.stringify({ "pulls/7$": pull, "issues/7/comments": [summary, ...comments], "pulls/7/comments": [], "pulls/7/commits": commits, "pulls/7/files": files, "issues/7/events": [], ...data }));
  fs.writeFileSync(ghLog, "");
  // (a copy, its history with it, where a script is taken out of the working tree; otherwise the one repository, which
  // the shell writes nothing into, and to which a case adds at most a ref its fetch needs)
  const copies = [];
  const workspace = () => {
    if (!missing.length && !broken.length && !Object.keys(stand).length && copyAt === null) return fx.repo;
    const ws = fs.mkdtempSync(path.join(tmp, "ws-"));
    copies.push(ws);
    fs.cpSync(fx.repo, ws, { recursive: true });
    for (const p of missing) fs.rmSync(path.join(ws, p));
    for (const p of broken) fs.writeFileSync(path.join(ws, p), "process.exit(1);\n");
    for (const [p, text] of Object.entries(stand)) fs.writeFileSync(path.join(ws, p), text);
    if (copyAt !== null) {
      // (the manifest tracked, and the core's own scripts/core-path.mjs not, as in a project's checkout: the scripts at
      // the root stay on disk for the workflow to run, but git tracks them as a project would not, so the core's own
      // repository is told apart from a project's by what git tracks, core-path.mjs)
      fs.writeFileSync(path.join(ws, "core-manifest.md"), `# Core manifest\n\nCore: ${CORE} at ${"a".repeat(40)}, copied whole under ${copyAt} (never edited here).\n`);
      // (and, as a project's SECURITY.md does, the line that names its rule files, without which the code-review wait holds)
      fs.appendFileSync(path.join(ws, "SECURITY.md"), "\n**the rule files:** `docs/rules.md`;\n");
      execFileSync("git", ["add", "core-manifest.md", "SECURITY.md"], { cwd: ws, stdio: "ignore" });
      execFileSync("git", ["rm", "-q", "--cached", "scripts/core-path.mjs"], { cwd: ws, stdio: "ignore" });
    }
    return ws;
  };
  let nodeFile, checkoutRef;
  // (`run`: the run a pull request's push started, of which the event is workflow_run, as the core's own caller is
  // started: #1858, point 2; the pull request then read from the host alone)
  const github = { event_name: run ? "workflow_run" : "pull_request", repository: "someone/project", actor: "someone", server_url: "https://github.com", run_id: "1", token: "not-a-token",
    event: run ? { action: "completed", workflow_run: { event: "pull_request", head_sha: head, head_repository: repoOf, pull_requests: [{ number: 7, base: { ref: "main" } }], actor: { login: "someone" }, ...run }, repository: { default_branch: "main", private: false } }
      : { action, pull_request: pull, repository: { default_branch: "main", private: false } } };
  try {
    const [job] = runWorkflow(workflow, { github, inputs, temp: dir, workspace,
      base: { ...env, PATH: `${fx.bin}${path.delimiter}${env.PATH}`, GH_DATA: ghData, GH_LOG: ghLog, ...base },
      uses: {
        "actions/checkout": (w, ws) => {
          checkoutRef = w.ref;
          checkoutStandIn(env, tmp)(w, ws);
        },
        "actions/setup-node": (w, ws) => {
          nodeFile = w["node-version-file"];
          fs.readFileSync(path.join(ws, nodeFile), "utf8"); // setup fails before the shell if the pin is missing
        },
      } });
    const log = fs.readFileSync(ghLog, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const posted = (context) => log.find((e) => e.post && e.body.context === context)?.body;
    return { ran: job.ran, passed: job.passed, out: job.steps.map((s) => s.out).join(""), gets: log.filter((e) => e.get).map((e) => e.get),
      security: posted("security-review"), code: posted("code-review"), posts: log.filter((e) => e.post).length, nodeFile, checkoutRef, proof: job.declared?.head };
  } finally {
    if (process.env.RUNNER_ENVIRONMENT !== "github-hosted") copies.forEach(removeScratch);
  }
}

const tmp = scratchDir("security-review-workflow-test-");
// (the project's address rewritten to the scratch repository, so the proofs' fetch never leaves this machine)
const env0 = scratchEnv(tmp, tmp);
const n = Number(env0.GIT_CONFIG_COUNT);
const env = { ...env0, GIT_CONFIG_COUNT: String(n + 1), [`GIT_CONFIG_KEY_${n}`]: `url.${slash(path.join(tmp, "repo"))}.insteadOf`, [`GIT_CONFIG_VALUE_${n}`]: "https://github.com/someone/project.git" };
const member = (login, body, association = "MEMBER") => ({ user: { login, type: "User" }, author_association: association, created_at: "2026-11-15T11:00:00Z", updated_at: "2026-11-15T11:00:00Z", body });
const right = (login, permission, role_name = permission) => ({ [`collaborators/${login}/permission$`]: { permission, role_name, user: { login, type: "User" } } });

// ---- the rights' time spent: run beside the rest, since it waits out the loop's 30 seconds on the clock it guards ----
if (process.argv[2] === "--spent") {
  const fx = { repo: process.argv[3], bin: process.argv[4] };
  const slow = ["m1", "m2", "m3", "m4", "m5"];
  const r = runCase(fx, env, process.argv[5], { comments: slow.map((l) => member(l, `Security review: ${HEAD}\nNo blocking finding.\nNo other finding.`)),
    data: Object.fromEntries(slow.map((l) => [`collaborators/${l}/permission$`, { $slow: 15 }])) });
  console.log(JSON.stringify({ ...r, out: r.out.slice(-4000) }));
  process.exit(0);
}

const { ok, done } = tally();
for (const tool of ["jq", "timeout"]) {
  try { execFileSync(tool, ["--version"], { stdio: "ignore" }); } catch { console.log(`not run: ${tool} is not on the PATH, which the workflow's shell needs, as GitHub's runners have it`); process.exit(0); }
}
const fx = fixture(tmp, env);
const spentDir = fs.mkdtempSync(path.join(tmp, "spent-"));
const child = spawn(process.execPath, [self, "--spent", fx.repo, fx.bin, spentDir], { env: process.env, stdio: ["ignore", "pipe", "pipe"] });
let spentOut = "";
child.stdout.on("data", (b) => { spentOut += b; });
child.stderr.on("data", (b) => { spentOut += b; });
const spentExit = new Promise((resolve) => child.on("close", resolve));
const run = (opts) => runCase(fx, env, tmp, opts);
const show = (r) => `${r.out}\n${JSON.stringify({ security: r.security, code: r.code, gets: r.gets })}`;
const since = (script, at = ".") => `path=${encodeURIComponent(slash(path.join(at, "scripts", script)).replace(/^\.\//u, ""))}`;

// ---- held(), which sets BOUND (P11) ----
// a later commit with no review: held, it waits; not held, it asks when the script came, and, opened before that, is told
// (a text matched as itself in the stand-in's patterns)
const literal = (text) => text.replace(/[\\^$.*+?()[\]{}|/]/gu, "\\$&");
const came = (script) => ({ [`commits\\?${literal(since(script))}`]: [{ sha: FIRST }], [`commits/${FIRST}/pulls`]: [{ merged_at: CAME, base: { ref: "main" }, merge_commit_sha: MERGE }],
  [`commits/${MERGE}$`]: { sha: MERGE, parents: [{ sha: BEFORE }, { sha: FIRST }] } });
const history = { ...came("security-review.mjs"), ...came("code-review-wait.mjs") };
const theirs = (answer, script = "security-review.mjs") => ({ [`contents/${literal(`scripts/${script}`)}\\?ref=${HEAD}`]: answer });
const told = (r) => r.passed && r.security?.state === "success" && r.security.description.includes("before this check came") && r.gets.some((g) => g.includes(since("security-review.mjs")));
const held = (r) => r.passed && r.security?.state === "pending" && !r.security.description.includes("before this check came") && !r.gets.some((g) => g.includes(since("security-review.mjs")));
const other = run({ data: { ...history, ...theirs({ sha: sha("9") }) } });
ok(told(other), "held(): a head whose copy of the script is other than the default branch's is not held, and, opened before the script came, is told", show(other));
const absent = run({ data: history });
ok(told(absent), "  nor one whose head holds no copy (the host's 404)", show(absent));
const equal = run({ data: { ...history, ...theirs({ sha: fx.blob("scripts/security-review.mjs") }) } });
ok(held(equal) && equal.gets.some((g) => g.startsWith(`repos/someone/project/contents/scripts/security-review.mjs?ref=${HEAD}`)), "  one whose head's copy is the default branch's is held, read from the host", show(equal));
const unreadable = run({ data: { ...history, ...theirs({ $fail: "HTTP 502: Bad Gateway" }) } });
ok(held(unreadable), "  so is one whose copy the host gives an error for other than 404", show(unreadable));
const changed = run({ files: [{ filename: "notes.txt" }, { filename: "scripts/security-review.mjs" }], data: history });
const renamed = run({ files: [{ filename: "notes.txt" }, { filename: "scripts/review.mjs", previous_filename: "scripts/security-review.mjs" }], data: history });
const cut = run({ cut: 1, data: history });
ok([changed, renamed, cut].every((r) => held(r) && !r.gets.some((g) => g.includes("contents/scripts/security-review.mjs"))),
  "  and one that changes the script, renames it away, or whose list of files is cut short, without reading the head's copy", [changed, renamed, cut].map(show).join("\n"));

// ---- the copy of the core where the default branch's manifest names it (#918): a change in it asks no second review ----
const insideCopy = { filename: "vendor/core/.github/workflows/ci.yml", status: "modified", patch: "@@ -1 +1 @@\n-      - run: a\n+      - run: b" };
const atVendor = run({ files: [insideCopy], copyAt: "vendor/core/", reviewed: HEAD }), atOther = run({ files: [insideCopy], copyAt: "elsewhere/core/", reviewed: HEAD }), unmanifested = run({ files: [insideCopy], reviewed: HEAD });
ok(atVendor.passed && atVendor.security?.state === "success" && !/floor rule 3/u.test(atVendor.security.description) && [atOther, unmanifested].every((r) => r.passed && /floor rule 3/u.test(r.security?.description ?? "")),
  "a change inside the copy at the path the manifest on the default branch names asks no second review; at another path, or with no manifest, it is the project's own file", [atVendor, atOther, unmanifested].map(show).join("\n"));

// ---- the sync-shape filter (P5) ----
const manifest = (p) => ({ filename: "core-manifest.md", patch: p ? `@@ -3 +3 @@\n-Core: ${CORE} at ${sha("a")}, copied whole under ${p} by a sync\n+Core: ${CORE} at ${sha("b")}, copied whole under ${p} by a sync` : "" });
const shaped = (r) => r.passed && /pure sync/u.test(r.out);
const atCore = run({ files: [manifest(), { filename: "core/scripts/x.mjs" }, { filename: ".github/workflows/core.yml" }] });
const atPath = run({ files: [manifest("vendor/core/"), { filename: "vendor/core/scripts/x.mjs" }] });
ok(shaped(atCore) && shaped(atPath), "the sync-shape filter: the manifest with a copy at core/, or at the path its patch names, and workflows, takes the proof", show(atCore) + show(atPath));
const outside = run({ files: [manifest(), { filename: "core/scripts/x.mjs" }, { filename: "README.md" }] });
const unnamed = run({ files: [manifest(), { filename: "vendor/core/scripts/x.mjs" }] });
const noManifest = run({ files: [{ filename: "core/scripts/x.mjs" }] });
ok([outside, unnamed, noManifest].every((r) => r.passed && !/pure sync/u.test(r.out) && r.security),
  "  a file outside both, a copy at a path the manifest does not name, or no manifest, does not", [outside, unnamed, noManifest].map(show).join("\n"));

// ---- the revert-shape filter (#309): one commit whose one parent is the base takes the proof; any other does not ----
const reverting = (r) => r.passed && /pure revert/u.test(r.out);
const oneOnBase = run({ commits: [{ sha: HEAD, parents: [{ sha: BASE }] }] });
const onOther = run({ commits: [{ sha: HEAD, parents: [{ sha: SEEN }] }] });
const twoOnBase = run();
const mergeOne = run({ commits: [{ sha: HEAD, parents: [{ sha: BASE }, { sha: SEEN }] }] });
ok(reverting(oneOnBase) && [onOther, twoOnBase, mergeOne].every((r) => r.passed && !/pure revert/u.test(r.out) && r.security),
  "the revert-shape filter: one commit on the base takes the proof; one on another commit, two, or a merge does not", [oneOnBase, onOther, twoOnBase, mergeOne].map(show).join("\n"));
ok(oneOnBase.security?.state !== "success" || !/pure revert/u.test(oneOnBase.security.description), "  and a head the proof does not prove (no such commit to fetch) is no pure revert", show(oneOnBase));

// ---- a proved revert's pass stands only where the default branch has not moved since its proof (#309): its re-read ----
// (a head the clone can fetch, its ref the one thing added to the shared repository; the proof's verdict given by a
// stand-in that keeps the real script's exports, the real script beside it in the case's own workspace; and a `git`
// ahead of the real one that answers ls-remote of `refs/heads/main` alone, with the newest commit the case sets, so a
// wrong ref reads nothing and drops the pass where the branch has not moved)
const realGit = execFileSync(process.platform === "win32" ? "where" : "which", ["git"], { env, encoding: "utf8" }).split(/\r?\n/)[0];
const fxGit = (...args) => execFileSync("git", args, { cwd: fx.repo, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const proved = fxGit("rev-parse", "HEAD"), reverter = fxGit("commit-tree", "HEAD^{tree}", "-p", proved, "-m", "a revert");
fxGit("update-ref", "refs/heads/a-revert", reverter);
// An unconfigured project with the core under core/. Only the installed checkout can
// supply the base, even though the pull API reports BASE and the PR changes policy.
const combined = { ...member("someone", [
  `Code review: ${reverter}`, `Base: ${proved}`, "Reader: fresh", "Writers: builder", "Effects: none",
  "Reason: No change to who can act.", "Checks: Compared `.github/review-policy.json` with defaults.",
  "Stance: regular.", "No findings.",
].join("\n"), "OWNER"), id: 222 };
const installed = (extra = {}) => run({ head: reverter, commits: [{ sha: reverter, parents: [{ sha: proved }] }],
  files: [{ filename: ".github/review-policy.json" }], inputs: { advisory: false, root: "core" },
  data: { "issues/7/comments": [combined] }, ...extra });
const direct = installed({ missing: [".github/review-policy.json"] });
const paired = installed();
const skipped = "uses no power classification";
ok(direct.out.includes(skipped) && !paired.out.includes(skipped) && !direct.out.includes("Files that run with power"),
  "only an exact combined reading without separate work skips power classification", show(direct) + show(paired));
ok(direct.passed && [direct.security, direct.code].every(s => s?.state === "success" && s.description.includes("combined"))
  && paired.passed && paired.security?.state === "pending", "the installed project policy selects combined by default and keeps a chosen pair", show(direct) + show(paired));

// #2043. The project takes the restored score rule later than the core does.
// The same older PR can hold posts on both sides of that sync.
{
  const before = "2026-12-20T19:00:00Z", sync = "2026-12-22T00:00:00Z";
  const post = (date, extra) => ({ ...combined, created_at: date, updated_at: date, ...extra });
  const prior = post(before), current = post(sync);
  const duty = post(before, { id: 221, body: `Security review: ${reverter}\nNo findings.` });
  const scored = post(sync, { body: combined.body + "\nScore: 8 of 10." });
  const atParent = (file) => `contents/${file}\\?ref=${BEFORE}`;
  const priorManifest = root => ({ content: Buffer.from(`Core: ${CORE} at ${OWN}, copied whole under ${root}/`).toString("base64") });
  const reader = atParent("core/scripts/review-marks.mjs"), manifest = atParent("core-manifest.md");
  const logAt = sha => `commits\\?${literal(since("review-score.mjs", "core"))}&sha=${sha}&`;
  const history = { [logAt(proved)]: [{ sha: FIRST }], [logAt(BEFORE)]: [],
    [manifest]: priorManifest("core"), [reader]: { sha: "90fe167c9e2dd55f59fa0621639476f255fcd446" }, // release 10
    [`commits/${FIRST}/pulls`]: [{ merged_at: sync, base: { ref: "main" }, merge_commit_sha: MERGE }],
    [`commits/${MERGE}$`]: { parents: [{ sha: BEFORE }] } };
  const check = (comments, routes = history, paired = false, stand = {}) => installed({
    opened: "2026-12-18T00:00:00Z", copyAt: "core/", missing: paired ? [] : [".github/review-policy.json"],
    data: { "issues/7/comments": comments, ...routes }, stand,
  });
  const both = (r, state) => r.passed && r.posts === 2 && [r.security, r.code].every(s => s?.state === state);
  const old = check([prior]), mixed = check([duty, scored]), now = check([current]), clean = check([scored]);
  const lookups = r => r.gets.filter(g => g.includes(since("review-score.mjs", "core"))).length;
  ok(both(old, "success") && both(mixed, "success") && lookups(old) === 2 && old.gets.length === clean.gets.length + 6,
    "a project keeps an eligible pre-sync post, including a separate duty beside a new primary", show(old) + show(mixed));
  ok(both(now, "pending") && now.code.description.includes("Score:") && both(clean, "success") && !lookups(clean),
    "new posts need a score from adoption on and scored reviews need no history lookup", show(now) + show(clean));
  const pair = [prior, { ...prior, id: 223 }, duty, { ...duty, id: 224 }];
  const release9 = { ...history, [reader]: { sha: "8bef573790be6b008faab380c773236665641c4e" } };
  const previous = check(pair, release9, true), newer = check([...pair, { ...current, id: 225 }], history, true);
  ok(both(previous, "success") && both(newer, "pending"),
    "paired reviews also follow posting time, including the code result folded into security", show(previous) + show(newer));
  // #3185. Force a write beyond the pipe buffer after the real reader's match.
  // A match also cannot stand in for a successful exit.
  const script = "core/scripts/review-every.mjs", source = fs.readFileSync(path.join(fx.repo, script), "utf8");
  const afterMatch = tail => check(pair, history, true, {
    [script]: source + `\nif (process.argv[2] === "--score-manifest") ${tail}\n`,
  });
  const flushed = afterMatch('process.stdout.write("\\n".repeat(256 * 1024));');
  const failed = afterMatch("process.exitCode = 1;");
  const conflicting = afterMatch('console.log("different");');
  ok(both(flushed, "success"), "the manifest proof drains the printer after a match", show(flushed));
  ok([failed, conflicting].every(r => both(r, "pending") && r.gets.some(g => g.includes("core-manifest.md?ref="))
    && !r.gets.some(g => g.includes("review-marks.mjs"))),
    "a failed or conflicting manifest answer proves nothing even with a matching line", show(failed) + show(conflicting));
  const challenge = check([{ ...prior, body: prior.body.replace("regular", "adversarial") }]);
  const later = check([prior], { ...history, [logAt(BEFORE)]: [{ sha: OWN }] });
  ok(both(challenge, "pending") && both(check([prior], {}), "pending") && both(later, "pending"),
    "a nonroutine review, missing adoption proof or a later update gains no score exception", show(challenge) + show(later));
  const release8 = { ...history, [reader]: { sha: "8371b28703c1a90e622dc5eaf406c36d393280af" } };
  const separate = [duty, { ...duty, id: 224 }, scored, { ...scored, id: 225 }];
  const skipped = check([duty, scored], release8), skippedPair = check(separate, release8, true);
  ok(both(skipped, "pending") && both(skippedPair, "pending") && both(check(separate, release9, true), "success"),
    "skipping the trial preserves a separate security score duty beside fresh scored code in either mode", show(skipped) + show(skippedPair));
  const moved = check([duty, scored], { ...history, [manifest]: priorManifest("vendor/core") });
  const fresh = check([post("2026-12-19T18:00:00Z")], { ...history, [manifest]: { $fail: "HTTP 404" } });
  ok(both(moved, "pending") && both(fresh, "pending"),
    "neither a moved copy nor a first install starts a trial, even for a post before the core cutoff", show(moved) + show(fresh));
}
const shims = path.join(tmp, "shims");
fs.mkdirSync(shims);
fs.writeFileSync(path.join(shims, "git"), `#!/bin/sh\nls=; for a in "$@"; do [ "$a" = ls-remote ] && ls=1; last=$a; done\nif [ -n "$ls" ]; then [ "$last" = refs/heads/main ] && printf '%s\\trefs/heads/main\\n' "$LS_REMOTE"; exit 0; fi\nexec "${slash(realGit)}" "$@"\n`, { mode: 0o755 });
const realRevert = fs.readFileSync(path.join(fx.repo, "scripts/pure-revert.mjs"), "utf8");
const provedRevert = (main) => run({ head: reverter, commits: [{ sha: reverter, parents: [{ sha: BASE }] }], data: { "issues/7/comments": [] },
  stand: { "scripts/pure-revert-real.mjs": realRevert, "scripts/pure-revert.mjs": `export * from "./pure-revert-real.mjs";\nimport { started } from "./started.mjs";\nif (started(import.meta.url)) console.log("reverted=${proved}");\n` },
  base: { PATH: `${shims}${path.delimiter}${fx.bin}${path.delimiter}${env.PATH}`, LS_REMOTE: main } });
const unmoved = provedRevert(proved), moved = provedRevert(MAIN);
ok(unmoved.passed && /A pure revert of/u.test(unmoved.out) && unmoved.security?.state === "success" && unmoved.security.description.startsWith(`a pure revert of the newest merge, ${proved.slice(0, 7)}`),
  "a proved revert passes where the default branch still stands on the merge it undoes", show(unmoved));
ok(moved.passed && /The default branch moved since the proof/u.test(moved.out) && unmoved.code?.state === "success" && /pure revert/u.test(unmoved.code.description)
  && moved.security && moved.code && ![moved.security, moved.code].some((s) => /pure revert/u.test(s.description)),
  "  and not where the default branch moved since the proof: it gets its review as any pull request", show(moved));

// ---- at a push to main, a pure revert's pass is set back to waiting (#309): that alone, not where it advises ----
const openPull = { draft: false, head: { sha: HEAD } }, draftPull = { draft: true, head: { sha: OWN } };
const pushed = (statuses, inputs = { advisory: false, root: "." }, hidden = false, pages = [[openPull, draftPull]]) => {
  const dir = fs.mkdtempSync(path.join(tmp, "push-")), ghData = path.join(dir, "data.json"), ghLog = path.join(dir, "log");
  const pulls = Object.fromEntries(pages.map((page, i) => [`pulls\\?state=open&per_page=100&page=${i + 1}$`, page]));
  const byHead = Object.fromEntries([HEAD, OWN, SEEN].map(head => [`commits/${head}/statuses`, statuses]));
  fs.writeFileSync(ghData, JSON.stringify({ ...pulls, ...byHead }));
  fs.writeFileSync(ghLog, "");
  const github = { event_name: "push", ref: "refs/heads/main", repository: "someone/project", actor: "someone", server_url: "https://github.com", run_id: "1", token: "not-a-token",
    event: { repository: { default_branch: "main", private: hidden } } };
  const jobs = runWorkflow(WORKFLOW, { github, inputs, temp: dir, workspace: () => fx.repo,
    base: { ...env, PATH: `${fx.bin}${path.delimiter}${env.PATH}`, GH_DATA: ghData, GH_LOG: ghLog },
    uses: { "actions/checkout": checkoutStandIn(env, tmp), "actions/setup-node": () => {} } });
  const log = fs.readFileSync(ghLog, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const stale = jobs.find(j => j.job === "stale-reverts");
  return { jobs, log, stale, out: stale.steps.map(s => s.out).join(""), posts: log.filter((e) => e.post) };
};
const passedRevert = [{ context: "security-review", state: "success", description: "a pure revert of the newest merge, abcdef1, as pure-revert.mjs proves: no review needed" }];
const setBack = pushed(passedRevert), notRevert = pushed([{ context: "security-review", state: "success", description: "the review ran" }]), revertAdvised = pushed(passedRevert, { advisory: true, root: "." }), privateSetBack = pushed(passedRevert, undefined, true);
ok(setBack.posts.length === 1 && setBack.posts[0].post.includes(`statuses/${HEAD}`) && setBack.posts[0].body.state === "pending" && notRevert.posts.length === 0 && revertAdvised.posts.length === 0
  && privateSetBack.posts.length === 1
  && !setBack.jobs.find((j) => j.id === "report")?.ran, "a push to main sets back an open pull request's pass as a pure revert, not a draft's, nor any other pass, nor where the status advises; in a private repository with no input private too",
  JSON.stringify([setBack, notRevert, revertAdvised, privateSetBack].map((r) => r.posts)));

// #3180: a failed page leaves even earlier heads unchecked. Only a separate run can recover.
const listed = (...pages) => pushed(passedRevert, undefined, false, pages);
const full = [openPull, ...Array(99).fill(draftPull)], outage = { $fail: "Service Unavailable (HTTP 503) hidden-detail" };
for (const [name, pages] of [
  ["first page unavailable", [outage]], ["later page unavailable", [full, outage]],
  ["failed request with a valid empty list", [{ ...outage, $raw: "[]" }]],
  ["empty response", [{ $raw: "" }]], ["broken JSON", [{ $raw: "[hidden-detail" }]], ["wrong type", [{}]],
  ["oversized page", [[...full, draftPull]]], ["invalid draft", [[{ ...openPull, draft: "false" }]]],
  ["invalid head", [[openPull, { ...openPull, head: { sha: HEAD + "\n<hidden-detail>/.." } }]]],
  ["two responses", [{ $raw: "[] []" }]],
]) {
  const { stale, log, out } = listed(...pages);
  ok(stale.ran && !stale.passed && log.length === pages.length && log.every((e, i) => e.get?.endsWith(`/pulls?state=open&per_page=100&page=${i + 1}`))
    && mended(out) && out.includes(`open pull requests (page ${pages.length})`) && /pure revert.*unchecked.*Mend:.*After GitHub.*rerun.*once.*fails again.*file a bug/u.test(out)
    && !out.includes("hidden-detail"), `${name} fails with one recovery step and no status reads or writes`, out);
}
const empty = listed([]), recovered = listed(full, []);
ok(empty.stale.ran && empty.stale.passed && empty.log.length === 1 && !empty.out.includes("Mend:"), "a valid empty list needs no status action");
ok(recovered.stale.passed && recovered.log.length === 4 && recovered.log[1].get?.endsWith("&page=2")
  && recovered.posts[0]?.post.endsWith(`/statuses/${HEAD}`) && recovered.posts[0].body.state === "pending",
  "on recovery the job reads both pages before setting the earlier pure revert back to pending", recovered.out);
const bothPages = listed(full, [{ head: { sha: SEEN } }]);
ok(bothPages.stale.passed && bothPages.posts.length === 2 && [HEAD, SEEN].every(head =>
  bothPages.posts.some(e => e.post.endsWith(`/statuses/${head}`) && e.body.state === "pending")),
  "both pages contribute a pending status, including a head with no draft flag on page two", bothPages.out);

// ---- the merge filter (P7), and a default branch whose core lacks clean-merges.mjs (R7) ----
const fromMain = [{ sha: SEEN, parents: [{ sha: BASE }] }, { sha: HEAD, parents: [{ sha: SEEN }, { sha: MAIN }] }];
const merged = run({ commits: fromMain });
ok(merged.passed && /merges from main could not be proved|Merges from main that are/u.test(merged.out) && merged.security?.state === "pending",
  "the merge filter: a head that merges a commit from beyond the pull request takes the proof", show(merged));
const ownMerge = run({ commits: [{ sha: SEEN, parents: [{ sha: BASE }] }, { sha: OWN, parents: [{ sha: BASE }] }, { sha: HEAD, parents: [{ sha: SEEN }, { sha: OWN }] }] });
ok(ownMerge.passed && !/[Mm]erges from main/u.test(ownMerge.out) && ownMerge.security?.state === "pending", "  one that merges the pull request's own commit does not", show(ownMerge));
// (a head that is the pull request's own commit over an update from main takes the proof, #2420; over a merge of its own commit it does not)
const UNDER = sha("5");
const under = run({ commits: [{ sha: SEEN, parents: [{ sha: BASE }] }, { sha: UNDER, parents: [{ sha: SEEN }, { sha: MAIN }] }, { sha: HEAD, parents: [{ sha: UNDER }] }] });
ok(under.passed && /merges from main could not be proved|Merges from main that are/u.test(under.out) && under.security?.state === "pending",
  "  an own commit over an update from main takes the proof too", show(under));
const underOwn = run({ commits: [{ sha: SEEN, parents: [{ sha: BASE }] }, { sha: OWN, parents: [{ sha: BASE }] }, { sha: UNDER, parents: [{ sha: SEEN }, { sha: OWN }] }, { sha: HEAD, parents: [{ sha: UNDER }] }] });
ok(underOwn.passed && !/[Mm]erges from main/u.test(underOwn.out) && underOwn.security?.state === "pending", "  one over a merge of the pull request's own commit does not", show(underOwn));
const older = run({ commits: fromMain, missing: ["scripts/clean-merges.mjs"] });
ok(older.passed && !/[Mm]erges from main/u.test(older.out) && older.security?.state === "success" && older.code?.state === "success",
  "  nor any, on a default branch whose core has no clean-merges.mjs: its scripts read the merge's parents alone, as before, and post both statuses", show(older));

// ---- the rights loop (W12) ----
const codeBy = (l) => member(l, `Code review: ${HEAD}\nNo blocking finding.\nNo other finding.`);
const many = Array.from({ length: 21 }, (_, i) => codeBy(`m${String(i + 1).padStart(2, "0")}`));
const crowd = run({ comments: [...many, member("someone", `Security review: ${HEAD}`, "OWNER"), member("zz", `Security review: ${HEAD}`)] });
const asked = crowd.gets.filter((g) => g.includes("/collaborators/")).map((g) => g.split("/")[4]);
ok(crowd.passed && asked.join() === ["zz", ...many.slice(0, 19).map((c) => c.user.login)].join(), "the rights loop: of more than twenty commenters it asks twenty, those who posted a security review first, never the owner", show(crowd));
const failing = run({ comments: [member("m1", `Security review: ${HEAD}\nNo blocking finding.\nNo other finding.`), member("m2", `Security review: ${HEAD}\nNo blocking finding.\nNo other finding.`)],
  data: { "collaborators/m1/permission$": { $fail: "HTTP 500: Server Error" }, "collaborators/m2/permission$": [] } });
ok(failing.passed && ["m1", "m2"].every((l) => failing.out.includes(`The host's rights of ${l} could not be read`)) && failing.security?.state === "pending",
  "  an answer that fails, or is no object, counts for no one, and the run says so", show(failing));

// ---- the inputs: root (E12), advisory (E10), reviewers (E13) ----
const atRoot = run({ data: history }), inCore = run({ inputs: { advisory: false }, data: { [`commits\\?path=core`]: [] } });
ok(atRoot.nodeFile === "./.node-version" && atRoot.gets.some((g) => g.includes(`contents/scripts/security-review.mjs?ref=${HEAD}`))
  && inCore.nodeFile === "core/.node-version" && inCore.gets.some((g) => g.includes(`contents/core/scripts/security-review.mjs?ref=${HEAD}`)) && inCore.security?.state === "pending",
  "root: `.` reads the scripts and their paths at the root, the default `core` under core/", show(atRoot) + show(inCore));
const advising = run({ inputs: { root: "." } });
ok(advising.passed && advising.security?.state === "success" && /^Advisory: /u.test(advising.security.description) && advising.code?.state === "success",
  "advisory, left out: the statuses pass, saying what the check would have done", show(advising));
const byReviewer = [member("a-reviewer", `Security review: ${HEAD}\nNo blocking finding.\nNo other finding.`, "COLLABORATOR")];
const unnamedReviewer = run({ comments: byReviewer, data: right("a-reviewer", "read") });
const namedReviewer = run({ comments: byReviewer, data: right("a-reviewer", "read"), inputs: { advisory: false, root: ".", reviewers: "someone-else a-reviewer" } });
ok(unnamedReviewer.security?.state === "pending" && namedReviewer.passed && namedReviewer.security?.state === "success",
  "reviewers: a reader's posted review counts only where the input names the account", show(unnamedReviewer) + show(namedReviewer));

// ---- the kit is in the proposed change alone, never in the trusted checkout (#3313) ----
{
  const repo = fs.mkdtempSync(path.join(tmp, "first-"));
  fs.writeFileSync(path.join(repo, "README.md"), "# Project\n");
  const files = ["core-manifest.md", "core/.node-version", "core/scripts/security-review.mjs"].map(filename => ({ filename }));
  const first = (inputs = {}) => runCase({ ...fx, repo }, env, tmp, { files, inputs });
  const quiet = r => r.ran && r.checkoutRef === "main" && !r.gets.length && !r.posts;
  const advisory = first();
  ok(quiet(advisory) && advisory.passed && !advisory.nodeFile && /no review status/iu.test(advisory.out),
    "on a README-only default branch the kit reports no review status before Node setup", show(advisory));
  const queue = fs.readFileSync(path.join(root, ".github/workflows/queue-only.yml"), "utf8");
  for (const [name, workflow] of [["security-review", WORKFLOW], ["queue-only", queue]]) {
    const header = openingOf(workflow);
    ok(LAST.test(header) && DONE.test(header), `${name} declares the guard's last line and what it must stop`);
  }
  const adoption = (workflow, job) => parseYaml(workflow).jobs[job].steps.find(step => step.id === "adoption");
  const source = adoption(WORKFLOW, "report"), copy = adoption(queue, "prove");
  ok(source?.run && copy?.run === source.run && source.env?.ROOT && copy.env?.ROOT === source.env.ROOT,
    "queue-only uses the exact first-install script and root from security-review.yml");
  const prove = () => runCase({ ...fx, repo }, env, tmp, { workflow: queue, inputs: {} });
  const single = prove();
  ok(quiet(single) && single.passed && !single.nodeFile && !single.proof && /not proved/iu.test(single.out),
    "even on a one-file change, no installed queue check gives no proof", show(single));
  const installed = run({ workflow: queue, inputs: {} });
  ok(installed.passed && installed.nodeFile === "core/.node-version" && installed.gets.some(route => route.endsWith("/pulls/7")),
    "the installed queue check still reads the pull request using its pinned Node", show(installed));
  const required = first({ advisory: false }), wrongRoot = first({ root: "missing" });
  fs.writeFileSync(path.join(repo, "core-manifest.md"), "# Core manifest\n");
  const damaged = [required, wrongRoot, first(), prove(), run({ inputs: {}, missing: ["core/.node-version"] })];
  fs.renameSync(path.join(repo, "core-manifest.md"), path.join(repo, "core"));
  damaged.push(first());
  fs.mkdirSync(path.join(repo, ".github/workflows"), { recursive: true });
  fs.renameSync(path.join(repo, "core"), path.join(repo, ".github/workflows/security-review.yml"));
  damaged.push(first(), prove());
  ok(damaged.every(r => quiet(r) && !r.passed && !r.proof && r.out.includes("Mend: ")),
    "required review or traces of an installation still fail without the trusted pin", damaged.map(show).join("\n"));
}

// ---- a default branch whose core lacks the check's scripts (R7) ----
const none = run({ missing: ["scripts/security-review.mjs"] });
ok(none.ran && none.passed && none.out.includes("does not hold the check's script yet") && none.posts === 0 && none.gets.length === 0, "a default branch with no security-review.mjs: nothing read or posted, and the job passes", show(none));
const noWait = run({ missing: ["scripts/code-review-wait.mjs"] });
ok(noWait.passed && noWait.security && !noWait.code && noWait.posts === 1, "  with no code-review-wait.mjs, the security-review status alone", show(noWait));

// ---- the code-review status's verdict folded into the security-review status (#1339) ----
// (a later commit than Codex's reviews, whose security review is posted for the head, declaring no count, so that it
// checks no fix the code review would stand across, and whose code review is still to be posted)
const securityPosted = member("someone", `Security review: ${HEAD}`, "OWNER");
const unreviewed = run({ comments: [securityPosted] }), posted = run({ comments: [securityPosted, member("someone", `Code review: ${HEAD}\nNo blocking finding.\nNo other finding.`, "OWNER")] });
ok(unreviewed.passed && unreviewed.code?.state === "pending" && unreviewed.security?.state === "pending" && unreviewed.security.description.startsWith("Waiting: code-review waits: no code review.")
  && posted.passed && posted.code?.state === "success" && posted.security?.state === "success",
  "while the code-review status waits for a code review the pull request needs, the security-review status, which a ruleset requires, waits too; once one is posted, both pass", show(unreviewed) + show(posted));
// (#2497: the same two reviews, posted at 11:00, before the pull request was marked ready, stand in for no review of
// Codex's, none of which has run)
const both = [securityPosted, member("someone", `Code review: ${HEAD}\nNo blocking finding.\nNo other finding.`, "OWNER")];
const drafted = run({ comments: both, data: { "issues/7/comments": both, "issues/7/events": [{ event: "ready_for_review", created_at: "2026-11-15T12:00:00Z" }] } });
ok(drafted.passed && drafted.code?.state === "pending" && drafted.security?.state === "pending" && drafted.gets.some((get) => get.includes("issues/7/events")),
  "  posted on the draft, before the ready mark its events give, both wait for Codex's", show(drafted));
const noEvents = run({ comments: both, data: { "issues/7/comments": both, "issues/7/events": undefined } }), codexOwn = run({ reviewed: HEAD, data: { "issues/7/events": undefined } });
ok(noEvents.passed && noEvents.security?.state === "pending" && noEvents.out.includes("The host gave no events") && codexOwn.passed && codexOwn.security?.state === "success",
  "  where the host gives no events, the run warns and no posted review stands in for Codex's, whose own still passes", show(noEvents) + show(codexOwn));
const advisedWait = run({ comments: [securityPosted], inputs: { root: "." } });
ok(advisedWait.passed && advisedWait.security?.state === "success" && advisedWait.security.description.startsWith("Advisory: code-review waits"), "  advisory, it says so and passes", show(advisedWait));
const brokenWait = run({ broken: ["scripts/code-review-wait.mjs"], reviewed: HEAD });
ok(brokenWait.passed && !brokenWait.code && brokenWait.security?.state === "pending" && /code-review not worked out\. Mend: /u.test(brokenWait.security.description) && brokenWait.out.includes("could not be worked out"),
  "  where code-review-wait.mjs fails, the security-review status waits, never a pass, the code-review status is not posted, and the run warns", show(brokenWait));

// ---- each pull_request action the callers list (E1) ----
// (the template's placeholders filled, as the starter kit fills them)
const typesOf = (file) => parseYaml(fs.readFileSync(path.join(root, file), "utf8").replace(/\{\{\w+\}\}/gu, "x")).on.pull_request.types;
const types = typesOf("setup/template/workflows/security-review.yml.tmpl");
ok(types.join() === typesOf(".github/workflows/own-security-review-start.yml").join(), "the project's caller and the core's own start list the same pull_request actions", types.join());
const byAction = types.map((action) => [action, run({ action, reviewed: HEAD })]);
ok(byAction.every(([, r]) => r.ran && r.passed && r.security?.state === "success" && r.code), `each action (${types.join(", ")}) runs the job, which posts both statuses`, byAction.map(([a, r]) => `${a}: ${show(r)}`).join("\n"));
// (on workflow_run of the run a pull request's push started, as the core's own caller runs it: the pull request the run
// names is read from the host and both statuses posted on its head; a fork's run starts nothing, #1858, point 2)
const byRun = run({ reviewed: HEAD, run: {} }), forkRun = run({ reviewed: HEAD, run: { head_repository: { full_name: "outsider/project" } } });
ok(byRun.ran && byRun.passed && byRun.security?.state === "success" && byRun.code && byRun.gets.some((g) => g.startsWith("repos/someone/project/pulls/7")) && !forkRun.ran && forkRun.posts === 0,
  "on workflow_run of a pull request's push it reads the pull request the run names and posts both statuses, and for a fork's run it does not run", show(byRun) + show(forkRun));
// (a draft, which the event does not name, is left once the pull request's answer is read: nothing more read or posted)
const draftRun = run({ reviewed: HEAD, run: {}, draft: true });
ok(draftRun.ran && draftRun.passed && draftRun.posts === 0 && draftRun.gets.length === 1 && draftRun.gets[0].startsWith("repos/someone/project/pulls/7"),
  "on workflow_run of a draft's push it reads the pull request alone and posts nothing", show(draftRun) + draftRun.gets.join("\n"));
// (where the run's head is that of a pull request into another branch too, the first the event lists is read, and only
// where it is into the default branch, as the job's condition and its group read it; else the job does not run, and a
// comment's run writes the status: #1858, point 2)
const intoOther = { number: 8, base: { ref: "other" } }, intoMain = { number: 7, base: { ref: "main" } };
const mainFirst = run({ reviewed: HEAD, run: { pull_requests: [intoMain, intoOther] } });
const otherFirst = run({ reviewed: HEAD, run: { pull_requests: [intoOther, intoMain] } });
const otherRun = run({ reviewed: HEAD, run: { pull_requests: [intoOther] } });
ok(mainFirst.ran && mainFirst.passed && mainFirst.security?.state === "success" && !mainFirst.gets.some((g) => g.includes("/pulls/8") || g.includes("/issues/8"))
  && !otherFirst.ran && otherFirst.posts === 0 && !otherRun.ran && otherRun.posts === 0,
  "on workflow_run it reads the first pull request the run names where it is into the default branch, and where it is not, does not run",
  show(mainFirst) + mainFirst.gets.join("\n") + show(otherFirst) + show(otherRun));

// ---- the rights' time spent (W12), from the run beside ----
const code = await spentExit;
let spent = null;
try { spent = JSON.parse(spentOut.trim().split("\n").at(-1)); } catch { /* (read as a failure below) */ }
const spentAsked = spent?.gets.filter((g) => g.includes("/collaborators/")).length;
ok(code === 0 && spent?.passed && /The time for reading the host's rights is spent: a review of m\d and those after/u.test(spent.out) && spentAsked < 5 && spent.security?.state === "pending",
  "  and where the host's answers are slow, it stops at the loop's 30 seconds, says so, and still posts the status", spentOut.slice(-1600));

done("the security-review workflow's shell");
