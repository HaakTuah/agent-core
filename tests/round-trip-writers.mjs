// The writer lists and their checks for #1108, run by tests/round-trip-test.mjs.
// Last line: yes
// Done: reject unreadable inputs, stale or missing entries for recognized writes and missing round-trip labels in named tests.
// Running this file directly checks the list. Only running the round trips exercises the writers and readers.
import fs from "node:fs";
import path from "node:path";
import { tokens } from "../scripts/code-shape-lexer.mjs";
import { asShown, guard } from "../scripts/mend.mjs";
import { own } from "../scripts/own-mend.mjs";
import { ownText } from "../scripts/own-read.mjs";
import { root, tally } from "../scripts/scratch-core.mjs";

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

if (guard(import.meta.url)) {
  const { ok, done } = tally();
  // Before ready each FAIL must carry its own remedy on that line, without truncating the list.
  assertWriterList((passed, what, detail) => ok(passed, passed ? what : detail || own`${what}. Mend: repair the round-trip assertion reader`));
  done("the list of the core's writers");
}
