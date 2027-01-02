// The writer lists and their checks for #1108, run by tests/round-trip-test.mjs.
// Last line: yes
// Done: reject unreadable inputs, stale or missing entries for recognized writes and missing round-trip labels in named tests.
// Running this file directly checks the list. Only running the round trips exercises the writers and readers.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { tokens } from "../scripts/code-shape-lexer.mjs";
import { asShown, guard } from "../scripts/mend.mjs";
import { own } from "../scripts/own-mend.mjs";
import { ownText } from "../scripts/own-read.mjs";
import { ghStandIn, root, scratchEnv, scratchRepositories, tally } from "../scripts/scratch-core.mjs";

// ---- the list: each script that writes a file, and where its round trip stands ----
// `here`: tests/round-trip-test.mjs; else the test with the assertion labeled "round trip for <writer>: ".
const WRITERS = {
  "init.mjs": ["here", "the starter kit's files, read by the YAML, Markdown and JSON readers, the manifest's, the configs', outline.mjs's of the purpose page, the one process and the fresh comparison"],
  "converge.mjs": ["here", "the one process's files, the kit's as it renders them, which its own plan reads back as nothing to write"],
  "sync.mjs": ["here", "the manifest's Core: line and the calls' pins, read by the manifest's reader and the calls' reader"],
  "copies.mjs": ["here", "the copies baseline, read by the copies check"],
  "shape.mjs": ["here", "the shape baseline, read by the shape check and the dose"],
  "dose.mjs": ["here", "the last audit in the shape baseline, read by the dose and the shape check"],
  "holders-own.mjs": ["here", "checks/holders.json, read by holders.mjs --own"],
  "mutation-tools.mjs": ["tests/mutation-tools-test.mjs", "its row, list, size marks"],
  "core-reading.mjs": ["here", "checks/core-reading.json, read by its own `due`"],
  "look-keep.mjs": ["here", "an inbox file, read by the inbox's reader"],
  "pointers.mjs": ["tests/names-test.mjs", "checks/names.json, read back as its list"],
  "queue.mjs": ["tests/queue-test.mjs", "the progress file --clear rewrites, read by its reader"],
  "screens.mjs": ["tests/screens-test.mjs", "the screens' baseline --write rewrites, read by readBaseline"],
  "strength.mjs": ["tests/strength-test.mjs", "the strength baseline --whole and --lower write, read by the check"],
  "step-targets.mjs": ["tests/step-targets-test.mjs", "the step writers' common destination"],
  "reading-size.mjs": ["tests/reading-size-reports-test.mjs", "the reports' baseline --write-reports writes, read by the check itself"],
  "twice.mjs": ["tests/twice-test.mjs", "the workflows and pointers --fix corrects, read again by its YAML reader: nothing exact left"],
};
// Keep the round trips for the callers that hand publication to step-targets.
const THROUGH_TARGETS = {
  "step-writers.mjs": ["tests/steps-write-test.mjs", "read by each step's check"],
  "sync-pins.mjs": ["tests/steps-write-test.mjs", "the pins put back"],
};
// The scripts that write a file no reader of the core reads in a project, each with why.
const ELSEWHERE = {
  "agent-tools-scratch.mjs": "a scratch project for a test", "releases-scratch.mjs": "a test's scratch core", "checks-scratch.mjs": "a test's scratch projects", "stage-helpers.mjs": "a test's stage", "steps-kit.mjs": "a test's kit project",
  "licence-scan-stage.mjs": "a test's stage", "nuget-gate-scratch.mjs": "a test's scratch project", "scratch-core.mjs": "a test's scratch folders",  "before-ready-scratch.mjs": "a test's scratch repositories", "reading-scratch.mjs": "a test's scratch project", "holders-scratch.mjs": "a test's scratch project", "scratch-shallow.mjs": "a test's scratch history", "twice-scratch.mjs": "a test's scratch project", "core-path-scratch.mjs": "a test's scratch checkouts",
  "check.mjs": "the verdicts, to a file outside every repository, read by release-trial.mjs in the core",
  "own-skills.mjs": "the core's own skills, in the core's repository alone; a project's, the one process writes",
  "model-check.mjs": "a check's measure beside it, in the core's repository alone, read back by the runner itself",
  "checks.mjs": "a job's output (GITHUB_OUTPUT)", "install.mjs": "a job's environment (GITHUB_ENV)", "select.mjs": "a job's output",
  "tests-parts.mjs": "a job's output", "printer.mjs": "a check's own mends, to the file CORE_MENDS names for a run by hand", "lookup.mjs": "a job's summary", "look.mjs": "a job's output and summary",
  "workflow-run.mjs": "a workflow's run for a test, into its scratch folder", "workflow-install.mjs": "an install set aside for a test's runner",
  "code-scan.mjs": "a scan's files in a temporary folder", "hostile.mjs": "files in a temporary folder", "links.mjs": "a temporary folder",
  "workflows.mjs": "a temporary folder", "pure-sync.mjs": "the base it renders, in a temporary folder",
  "kit-types.mjs": "temporary compiler inputs only, including disk-only previews removed before the writers finish",
  "step-output.mjs": "sends proposals by pipe or callback for step-targets.mjs to publish. Ordinary commands get the filesystem functions and write their own files",
  "types.mjs": "Pyright's config of the check's own, in a temporary folder removed after the run",
  "size.mjs": "a base's own count of a project's start, in a temporary folder removed after the run",
  "core-path.mjs": "nothing itself: the text it gives the kit's edit and commit forms holds a program that writes main's hook, as the hook runs, in a temporary folder removed after (#2616)",
  "core-moved.mjs": "an issue's text, handed to gh", "helper-call.mjs": "a helper's mark, read by nothing of a project's", "tool-hooks.mjs": "a session's marks, in a private folder outside every repository, read by itself alone",
  "lint.mjs": "its own baseline, which the core's check alone reads: a project holds no linter",
  "unused.mjs": "its own baseline, which the core's check alone reads, and a copy of the folders knip reads, in a temporary folder: a project holds no knip",
  "strength-cases.mjs": "mutations written and restored only in the core's temporary worktree",
  "mutation-run.mjs": "a working copy and its links to installed packages", "bug-fails-first.mjs": "a job's output, and a pull request's tests in a copy of its base, in a temporary folder", "test-first.mjs": "a job's summary, and a pull request's tests in a copy of its base, in a temporary folder", "stryker.mjs": "a mutation run's config and report", "stryker-plugin.mjs": "a mutation run's report",
  "npm-once.mjs": "a program fetched to a cache", "nuget-fetch.mjs": "a program fetched to a cache", "before-ready.mjs": "a step and a description in a temporary folder, for the checks it runs",
  "code-shape.mjs": "the JSON asked for with --json", "pruning.mjs": "the core's own record of a pruning", "pruning-record.mjs": "the core's own record of a pruning",
  "staged.mjs": "the core's own record of the staged cases", "security-review-record.mjs": "the core's own record of reviews",
  "release-trial.mjs": "the core's own record of a release's trial",
  "evidence.mjs": "the core's own evidence page, which its own check alone reads",
  "replay.mjs": "a replay's or a queue line's copy, brief, record and setup's commit, and the staged cases' clone of a setup, each in a new folder under the temporary folder outside every repository, read by replay-read.mjs and the trial's own runs alone",
  "replay-read.mjs": "the blind packets and their key, in the replays' folder outside every repository, read by itself alone",
  "replay-start.mjs": "a setup's change committed in a replay's copy, and the start made again in a folder of its own under the temporary folder, removed after, read by replay-read.mjs alone",
  "replay-run.mjs": "two empty settings files in a run's own home in the temporary folder, given to npm and removed after the run",
};
// (and every staged case, which writes its scratch project: scripts/staged/)
const STAGED = "staged/";
const WRITES = /\b(?:writeFileSync|appendFileSync|writeFile|createWriteStream|copyFileSync|cpSync|symlinkSync|linkSync)\s*\(/u;
const scripts = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? scripts(path.posix.join(dir, e.name)) : e.name.endsWith(".mjs") ? [path.posix.join(dir, e.name)] : []);

export function assertWriterList(ok) {
  const read = file => ownText(path.join(root, file), { root, linked: false });
  const unreadable = file => ok(false, "the writer list can read its inputs",
    own`${asShown(file)} is missing or unsafe. Mend: restore the original file or folder inside the core without links, with each file at most 1 MiB`);
  if (!fs.lstatSync(path.join(root, "scripts"), { throwIfNoEntry: false })?.isDirectory()) return unreadable("scripts");
  const writing = [];
  for (const file of scripts("scripts")) {
    const text = read(file);
    if (text === null) return unreadable(file);
    if (WRITES.test(text)) writing.push(file.slice("scripts/".length));
  }
  const unlisted = writing.filter(f => !(f in WRITERS) && !(f in ELSEWHERE) && !f.startsWith(STAGED));
  ok(unlisted.length === 0, "each script that writes a file is a writer with its round trip, or named with why it writes nothing a reader of the core reads in a project",
    unlisted.map(f => own`scripts/${asShown(f)} writes a file and stands in neither list of tests/round-trip-writers.mjs. Mend: add its round trip in tests/round-trip-test.mjs or the writer's own test, a project of the upgrade test's kinds written and read back by each reader of the core's that reads it, and list it in WRITERS; or name it in ELSEWHERE with why no reader of a project reads it`).join("\n"));
  const gone = [...Object.keys(WRITERS), ...Object.keys(ELSEWHERE)].filter(f => !writing.includes(f));
  ok(gone.length === 0, "each script the lists name still writes a file", gone.map(f => own`tests/round-trip-writers.mjs names scripts/${asShown(f)}, which writes no file now. Mend: take it out of the list`).join("\n"));
  const hasRoundTrip = (text, writer) => tokens(text).some(token =>
    token.t === "str" && token.v.startsWith(`round trip for ${writer}: `));
  const example = 'ok(actual === expected,\r\n  "round trip for example.mjs: the reader returns what was written");';
  ok(hasRoundTrip(example, "example.mjs"), "a named round-trip assertion is found across line endings");
  ok(!hasRoundTrip('import "../scripts/example.mjs";', "example.mjs"), "a writer import alone is no round-trip assertion (#1177)");
  ok(!hasRoundTrip(`/* ${example} */`, "example.mjs") && !hasRoundTrip(JSON.stringify(example), "example.mjs"), "a commented or quoted call is no round-trip assertion");
  ok(!hasRoundTrip(example, "exam.mjs"), "a round-trip assertion for a different writer is no match");
  for (const [f, [at]] of Object.entries({ ...WRITERS, ...THROUGH_TARGETS }).filter(([, [at]]) => at !== "here")) {
    const text = read(at);
    if (text === null) { unreadable(at); continue; }
    ok(hasRoundTrip(text, f), `  ${f}: its round-trip label appears in ${at}`, own`${at} has no round-trip label for ${f}. Mend: give the write-and-read assertion there a label starting with "round trip for ${f}: " or put the round trip in tests/round-trip-test.mjs and mark it "here" in tests/round-trip-writers.mjs`);
  }
}

export function assertLocalRoundTrips(ok, ran) {
  const notRun = Object.entries(WRITERS).filter(([f, [at]]) => at === "here" && !ran.has(f)).map(([f]) => f);
  ok(notRun.length === 0, "each writer marked here had its round trip run", notRun.map(f => `${f} is marked "here" in tests/round-trip-writers.mjs but no round trip of it ran. Mend: write its round trip in tests/round-trip-test.mjs`).join("\n"));
}

// #3393. The installed queue can miss a decision or skip a premature closure.
// Its reader checks the original words, holds and branch contents before acting.
const repo = "the-owner/rooms", api = "https://api.github.com/repos/" + repo;
const queue = "core/scripts/queue.mjs", recovery = "core/scripts/queue-recovery.mjs";
const progress = "docs/PROGRESS.md", held = "|#8|the owner|release decision|\n";
const policy = "Only the design session adds a line by reviewed PR. Publication is on hold.\n";
const issue = (number, title, state, body, comments = 0) =>
  ({ number, state, title, body, comments, url: api + "/issues/" + number });
const note = (n, id, body) =>
  ({ id, body, user: { login: "the-owner" }, issue_url: api + "/issues/" + n, url: api + "/issues/comments/" + id });
const agreement = note(7, 71, "From a chat session with the owner, on #7.\nThe owner's word\n" +
  "> After #6, display any free room number, or Full if none. No booking.");
const idea = { ...issue(9, "Booking", "open", "The owner's idea (not a decision)\nVisitors could book a room.\nFound while: advising the owner.", 1),
  labels: [{ name: "later" }] };
const prediction = note(9, 91, "The stand-in's notes, on #9. I predict yes. The owner has not decided.");
const confirmed = note(6, 61, "Room input delivered. Use room numbers as arguments.");
const current = note(7, 72, "This is the issue's current text.\n" +
  "What it is\nDisplay any free room number, or Full if none, as agreed at https://github.com/" + repo + "/issues/7#issuecomment-71" +
  "\nThe picker alone shipped in #10. Verify the sign on branch display. It supersedes constant. " +
  "See https://github.com/" + repo + "/issues/6#issuecomment-61 and #9.");
const pull = (n, body) => ({ ...issue(n, "Sign", "closed", body), url: api + "/pulls/" + n });

// Both branches include the original main, without the subsequent kit upgrade.
function commits(git, dir, prefix) {
  return git(dir, "log", "--format=%H%x00%P%x00%B%x00", prefix + "constant", prefix + "display").split(/\0\r?\n/u).map(row => {
    const [sha, parents, message] = row.split("\0");
    return { sha, url: api + "/commits/" + sha, commit: { message },
      parents: parents.split(" ").filter(Boolean).map(sha => ({ sha })) };
  });
}

export function roomSign(dir, core) {
  const { tmp, git, runFrom, env } = scratchRepositories("room-sign-");
  const host = ghStandIn(scratchEnv(core, tmp), tmp, dir);
  for (const key of Object.keys(env)) delete env[key];
  Object.assign(env, host.env, { GITHUB_REPOSITORY: repo });
  const setRoutes = routes => {
    const previous = fs.existsSync(host.ghData) ? JSON.parse(fs.readFileSync(host.ghData, "utf8")) : {};
    fs.writeFileSync(host.ghData, JSON.stringify({ ...previous, ...routes }));
  };
  const setOpen = (...numbers) => setRoutes({
    ["^repos/" + repo + "/issues\\?state=open&per_page=100&page=1$"]: [
      ...numbers.map(number => number === 9 ? idea : { number, state: "open" }),
      { number: 12, state: "open", labels: [{ name: "on-hold" }] },
    ],
  });
  const call = (cwd, args, fd) => {
    const r = runFrom(cwd, fd, args);
    assert.ifError(r.error);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stderr, "");
    return r.stdout.trimEnd();
  };
  const put = (file, text) => fs.writeFileSync(path.join(dir, file), text);
  const save = message => {
    git(dir, "add", "-A");
    git(dir, "commit", "-qm", message);
  };
  const local = (...args) => call(dir, [queue, ...args]);
  const briefing = (cwd, tool) => {
    const list = call(cwd, ["core/scripts/reading.mjs", "builder", "--tool", tool, "--kind", "planning"]);
    assert.ok(list.includes("tools/" + tool + ".md") && list.includes("tasks/planning.md"));
  };
  briefing(dir, "codex");
  fs.appendFileSync(path.join(dir, "AGENTS.md"), "\n" + policy);
  put(progress, "|#6|builder||\n" + held);
  const pickerCode = "export const pick = rooms => rooms.at(process.env.LAST_ROOM ? -1 : 0);\n";
  put("pick.mjs", pickerCode);
  put("sign.mjs", 'console.log("Navy");\n');
  save("Ship the picker only (Part of #7)");
  const [picker, beforePicker] = git(dir, "rev-parse", "HEAD", "HEAD^").split(/\r?\n/u);
  setOpen(6, 7, 8, 9);
  assert.match(local(), /free to start, 1: #6$/u);
  setOpen(7, 8, 9);
  assert.match(local(), /free to start: none/u);
  assert.match(local("--trace", "7:71"), /issues\/7#issuecomment-71[\s\S]*No matching issue line.*queue writer/u);
  const pending = local("--trace", "9:91");
  assert.match(pending, /No matching issue line.*If approved and due/u);
  assert.match(local("--trace", "8"), /Issue lines: 2 \(owner, wait\)/u);
  assert.equal(git(dir, "status", "--porcelain"), "");

  // Model the writer's separate reviewed admission after checking #6 and the decision.
  const shared = "|#12, #13, #14|builder||";
  const admitted = "|#7|builder|#6|\n" + held + shared + "\n";
  put(progress, admitted);
  save("Admit the missing display after the input arrived");
  const ready = local();
  assert.match(ready, /free to start, 1: #7$/u);
  assert.doesNotMatch(ready, /#9/u);
  git(dir, "switch", "-qc", "constant");
  put("sign.mjs", 'console.log("2");\n');
  save("Try a fixed answer for #7\n\nNext: check occupancy");
  git(dir, "switch", "-qc", "display", "main");
  put("sign.mjs", 'import { pick } from "./pick.mjs";\nconsole.log(pick(process.argv.slice(2)));\n');
  save("Connect the sign (Part of #7)\n\nNext: handle a full building");
  put("pick.mjs", 'export const pick = rooms => rooms.at(process.env.LAST_ROOM ? -1 : 0) ?? "Full";\n');
  save("Cover the empty list\n\nNext: verify the sign before review");
  git(dir, "switch", "-q", "main");
  setOpen(8, 9);
  const closed = local();
  assert.match(closed, /closed issues skipped \(#7\)[\s\S]*free to start: none/u);
  const checkMixed = cwd => {
    setOpen(8, 9, 14);
    const offered = call(cwd, [queue]);
    assert.ok(offered.includes(shared));
    assert.match(offered, /free to start, 1: #14$/u);
    setOpen(8, 9);
  };
  checkMixed(dir);
  // The issue is closed and the summary omits the sign. Keep the original records
  // available at the project's own endpoints through the sync and provider change.
  const routes = "^repos/" + repo + "/";
  setRoutes({
    [routes + "issues\\?state=all$"]: [issue(7, "Room sign", "closed", "Picker delivered.", 2),
      issue(6, "Room input", "closed", "", 1), idea],
    [routes + "issues/7/comments$"]: [agreement, current],
    [routes + "issues/6/comments$"]: [confirmed],
    [routes + "issues/9/comments$"]: [prediction],
    [routes + "pulls\\?state=closed$"]: [{ ...pull(10, "Part of #7\nHand-off: picker tested."), head: { sha: picker } },
      pull(11, "Fixes #7\nAssessment complete.")],
  });
  const get = (cwd, route) => JSON.parse(call(cwd, [path.join(tmp, "bin", "gh"), "api", "repos/" + repo + "/" + route]));
  const collect = (cwd, prefix) => [
    ...get(cwd, "issues?state=all"), ...get(cwd, "issues/7/comments"), ...get(cwd, "issues/9/comments"),
    ...get(cwd, "pulls?state=closed"), ...commits(git, cwd, prefix),
  ];
  const data = [...collect(dir, ""), ...get(dir, "issues/6/comments")];
  const input = cwd => path.join(tmp, path.basename(cwd) + "-records.json");
  const read = (cwd, rows, source = "7") => {
    const file = input(cwd);
    fs.writeFileSync(file, JSON.stringify(rows), { flag: "wx" });
    const fd = fs.openSync(file, "r");
    try { return call(cwd, [recovery, repo, source], fd); } finally { fs.closeSync(fd); fs.unlinkSync(file); }
  };
  assert.match(read(dir, data.map(row => row.id === 61 ? note(6, 60, "Still waiting.") : row)), /Linked comments not supplied: #6:61/u);
  const stale = read(dir, data.map(row => row.number === 10 ? { ...row, head: { sha: beforePicker } } : row));
  const report = read(dir, data);
  const lead = "Supplied PR heads: #10 ";
  assert.ok(report.includes(lead + picker));
  assert.equal(stale, report.replace(lead + picker, lead + beforePicker));
  assert.match(report, /#7 issue closed.*72 .*\(current text marker\).*linked: 71/u);
  assert.match(report, /#10 PR closed.*partial words.*hand-off marker/u);
  assert.match(report, /#11 PR closed.*closing words/u);
  assert.match(report, /#6 issue closed.*linked: 61/u);
  assert.doesNotMatch(report, /not supplied|mismatch|booking|Navy|display|constant/iu);
  const undecided = read(dir, data, "9");
  assert.match(undecided, /#9 issue open.*91/u);

  const afterSync = () => {
    checkMixed(dir);
    assert.equal(local(), closed);
    assert.match(local("--trace", "7:71"), /Issue lines: 1 \(wait\)/u);
    assert.equal(read(dir, data), report);
    return local("--trace", "9:91") === pending;
  };
  const fromClone = checkSign => {
    assert.equal(fs.existsSync(input(dir)), false);
    const receive = path.join(tmp, "successor");
    git(tmp, "clone", "-q", "--no-hardlinks", "--", dir, receive);
    const successor = (...args) => git(receive, ...args);
    briefing(receive, "claude");
    checkMixed(receive);
    assert.equal(call(receive, [queue]), closed);
    const received = collect(receive, "origin/");
    assert.match(read(receive, received), /Linked comments not supplied: #6:61/u);
    received.push(...get(receive, "issues/6/comments"));
    assert.deepEqual(received, data);
    const recovered = read(receive, received);
    assert.equal(recovered, report);
    assert.equal(read(receive, received, "9"), undecided);
    assert.ok(fs.readFileSync(path.join(receive, "AGENTS.md"), "utf8").includes(policy));
    assert.equal(fs.readFileSync(path.join(receive, progress), "utf8"), admitted);
    assert.equal(successor("status", "--porcelain"), "");
    assert.equal(successor("ls-tree", "--name-only", beforePicker, "--", "pick.mjs"), "");
    assert.equal(successor("show", picker + ":pick.mjs"), pickerCode.trim());
    const display = successor("rev-parse", "origin/display");
    assert.ok(recovered.includes(display + " adjacent (Next marker)"));
    assert.ok(recovered.includes(successor("rev-parse", "origin/display^") + " mention"));
    assert.ok(recovered.includes(successor("rev-parse", "origin/constant") + " mention"));

    checkSign(successor, args => call(receive, args), env);
    // Reopening the issue is another explicit human decision.
    setOpen(7, 8, 9);
    const reopened = call(receive, [queue]);
    assert.equal(successor("tag", "--list"), "");
    assert.equal(fs.existsSync(host.ghLog), false);
    assert.equal(git(dir, "status", "--porcelain"), "");
    return reopened === ready && successor("status", "--porcelain") === "";
  };
  return { afterSync, fromClone };
}

if (guard(import.meta.url)) {
  const { ok, done } = tally();
  // Before ready each FAIL must carry its own remedy on that line, without truncating the list.
  assertWriterList((passed, what, detail) => ok(passed, passed ? what : detail || own`${what}. Mend: repair the round-trip assertion reader`));
  done("the list of the core's writers");
}
