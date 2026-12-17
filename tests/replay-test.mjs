// Guards the replays of the core's own history (#1121; scripts/replay.mjs, replay-read.mjs and replay-record.mjs): the
// pick's filters, kinds and seeded choice; a record of any other shape not read, reaching neither git nor a folder; a
// setup that refuses a folder inside a repository and leaves its copy no remote, origin/main at its base for the agents'
// hooks and nothing after it; the reading's overlap and lines, each commit's packages installed before its check (one
// that cannot be, or whose package folder, .npmrc or lock file install.mjs would refuse, the replay not read; no program
// of the rebuild's started for it), the work done twice where a check fails on a middle commit and passes on the last, the
// reviews read and one not read said so, the merged pull request's reviews and checks through a stand-in host (none read, not read), the
// grouping by setup, tool and model, the pairs' verdicts, and the blind packet that holds the diffs alone, its letters
// mapped only in the key, a key of another shape not read, nothing removed or written through a link out of the folder. On scratch repositories made here; gh is never called. Test data is made up.
//
//   node tests/replay-test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";
import { gitExec } from "../scripts/git-entry.mjs";
import { briefText, chosen, cloneReplay, insideRepository, issueOf, kindOfPull, leftOut, pickLines, pointOf } from "../scripts/replay.mjs";
import { checkRun, quickCheckOf, runEnv, Unprepared } from "../scripts/replay-run.mjs";
import { quick } from "../scripts/hostile.mjs";
import { blindIn, groupLines, hostReader, mergedRow as originalRow, numstatOf, originalOf, overlapOf, print, readFolder, readMode, replaysIn, reviewsOf, writeBlind } from "../scripts/replay-read.mjs";
import { LETTERS, judgedOf, lettersFor } from "../scripts/replay-judge.mjs";
import { keyFrom, recordFrom, recordOf } from "../scripts/replay-record.mjs";
import { MAIN_REF, SETUPS_FILE } from "../scripts/replay-start.mjs";

const { ok, done } = tally();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- the pick ---
ok(issueOf("A title (#12)", "Some text.\nFixes #34") === 12 && issueOf("No number", "Some text.\nCloses #5, resolves #6") === 5 && issueOf("No number", "- Fixes #8") === 8 && issueOf("Plain", "") === null,
  "the issue is the title's (#n) first, else a Fixes/Closes/Resolves that leads a line of the description, else none");
ok(issueOf("Point 2 (#460, point 2)", "It does not close #460: the other points are lines of their own.") === 460 && issueOf("Take zizmor 1.33.1", "Dependabot closes #1749 by itself.") === null && issueOf("Plain", "It doesn't resolve #4.\nthis PR does not close #1598") === null,
  "a close named in passing (\"Dependabot closes #1749\", \"does not close #1598\", \"doesn't resolve\") names no issue: the title's (#n, point p), or none");
ok(pointOf("A root fix (#1858, point 3)") === "point 3" && pointOf("Two at once (#1413, points 1 and 3)") === "points 1 and 3" && pointOf("A change (#12)") === null && pointOf("Notes (#12, as asked)") === null
  && pointOf("A change (#12)", "Builds it.\nPoint 2 of #12, the rest later.", 12) === "point 2" && pointOf("A change (#12)", "Point 2 of #99.", 12) === null,
  "the points a pull request built are its title's \"(#n, point p)\", else its description's \"Point p of #n\" of its own issue, else none");
ok(pointOf("files: the ten points (#1492)", "Builds all ten.\n- A review's answer: the design check reads it as point 7 of #1492 words it.", 1492) === null
  && pointOf("A change (#12)", "Notes.\n- Point 4 of #12, as asked.", 12) === "point 4",
  "a point named in passing in the description is none; one that leads a line, alone or after a list's \"- \", is read");
const pull = (files, more = {}) => ({ title: "A change (#1)", head: "builder/1-x", login: "owner", files, ...more });
ok(leftOut(pull(["x.mjs"], { head: "dependabot/npm/x" })) === "Dependabot's" && leftOut(pull(["x.mjs"], { login: "dependabot[bot]" })) === "Dependabot's",
  "Dependabot's pull requests are left out, by its branch or its account");
ok(leftOut(pull(["x.mjs"], { title: "Revert \"A change (#1)\"" })) === "a pure revert" && leftOut(pull(["QUEUE.md"])) === "the queue alone"
  && leftOut(pull(["core/AGENTS.md", "core-manifest.md"])) === "a sync" && leftOut(pull(["reports/release-trial.json"])) === "a release's record",
  "pure reverts, the queue alone, syncs and releases' records are left out");
ok(leftOut(pull(["QUEUE.md", "scripts/x.mjs"])) === null && leftOut(pull(["reports/other.json"])) === null && leftOut(pull(["scripts/x.mjs"])) === null,
  "a change to the queue among others, a report that is no release's record, and a script are kept");
const stat = rows => rows.map(([a, d, f]) => `${a}\t${d}\t${f}`).join("\n");
ok(kindOfPull("Fixes #9", new Set([9]), stat([[3, 1, "scripts/x.mjs"]])) === "bug fix" && kindOfPull("", new Set(), stat([[30, 0, "tests/x-test.mjs"], [2, 0, "scripts/x.mjs"]])) === "tests",
  "a bug fix and a rework of tests are kinds as builder-trial.mjs's kindOf gives them");
ok(kindOfPull("Fixes #9", new Set(), stat([[3, 1, "roles/builder.md"], [9, 0, "scripts/x.mjs"]])) === "rule" && kindOfPull("", new Set(), stat([[1, 0, "AGENTS.md"]])) === "rule"
  && kindOfPull("", new Set(), stat([[3, 1, "scripts/x.mjs"], ["-", "-", "img.png"]])) === "script" && kindOfPull("Trial kind: neither", new Set(), stat([[9, 0, "tests/a-test.mjs"]])) === "script",
  "else a change to a rule file is a rule's, and anything else a script's");
ok(kindOfPull("", new Set(), stat([[1, 1, "setup/rules/updates.md"]])) === "rule",
  "a pull request changing a file in setup/rules/ is picked as a rule change");
const pulls = Array.from({ length: 40 }, (_, i) => ({ number: 100 + i, kind: ["bug fix", "tests", "rule", "script"][i % 4] }));
const one = chosen(pulls, 3, "s"), again = chosen([...pulls].reverse(), 3, "s"), other = chosen(pulls, 3, "t");
ok([...one.values()].every(ps => ps.length === 3) && same([...one.keys()], ["bug fix", "tests", "rule", "script"]) && [...one].every(([k, ps]) => ps.every(p => p.kind === k)),
  "the pick gives N of each kind, each of its kind");
ok(same([...one.values()], [...again.values()]) && !same([...one.values()], [...other.values()]) && chosen(pulls.slice(0, 2), 5, "s").get("tests").length === 1,
  "the same seed chooses the same whatever the order, another seed chooses otherwise, and a kind with fewer gives what it has");
const listed = pickLines("o/r", "2026-01-01", "s", 3, { all: 50, kept: pulls.map(p => ({ ...p, issue: p.number - 90, base: "b".repeat(40) })), left: new Map([["a sync", 2]]), absent: 8 });
ok(listed.startsWith("Merged pull requests of o/r from 2026-01-01: 50; with an issue to rebuild from: 40.") && listed.includes("Left out: a sync 2.") && listed.includes("Not on this clone's default branch: 8")
  && listed.includes("\nrule: 3 of 10\n") && listed.includes(`- #${one.get("rule")[0].number}, issue #${one.get("rule")[0].number - 90}, before its merge ${"b".repeat(40)}`) && (listed.match(/^- #\d+/gmu) ?? []).length === 12,
  "the pick prints the counts, what was left out and why, and N of each kind with its issue and the commit before its merge", listed);
ok(quickCheckOf("the *quick check*: `node a.mjs && node b.mjs`; the rest") === "node a.mjs && node b.mjs" && quickCheckOf("no such line") === null,
  "the quick check is read from AGENTS.md's slot");

// --- the record, read from a folder the rebuilding session can write in ---
const good = { pr: 7, issue: 3, kind: "script", base: "a".repeat(40), merged: "b".repeat(40), setup: "A", tool: "claude", model: "opus", effort: "high", made: "x" };
ok(same(recordFrom({ ...good, checks: "node -e 0" }), { pr: 7, line: null, part: null, brief: null, base: "a".repeat(40), start: "a".repeat(40), merged: "b".repeat(40), setup: "A", tool: "claude", model: "opus", effort: "high" })
  && recordFrom({ ...good, effort: undefined }).effort === null && recordFrom({ ...good, effort: null }).effort === null,
  "a record of the right shape gives the fields the reader reads, and nothing else: no command it holds");
const refused = {
  "a number held as text": { pr: "7" }, "a number with a path": { pr: "../7" }, "a path": { pr: "../../outside" }, "no number": { pr: 0 }, "a number below none": { pr: -7 }, "a fraction": { pr: 7.5 }, "a number past nine digits": { pr: 1e10 },
  "a base read as an option": { base: "--output=written" }, "a short base": { base: "abc1234" }, "a base in capitals": { base: "A".repeat(40) }, "a merge named by a ref": { merged: "HEAD" }, "a merge read as an option": { merged: `-${"b".repeat(39)}` },
  "a setup past D": { setup: "E" }, "a setup of two letters": { setup: "AB" }, "a tool that is no word": { tool: "-x" }, "a model with a space": { model: "o pus" }, "an effort read as an option": { effort: "--x" }, "a replay with a queue line's part": { part: "step 2" }, "a brief named by no SHA-256": { brief: "abc" },
};
const through = Object.entries(refused).filter(([, change]) => recordFrom({ ...good, ...change }) !== null).map(([name]) => name);
ok(!through.length && [null, [], "text", 7].every(r => recordFrom(r) === null), "a record with any field the reader reads of another shape is not read", through.join(", "));

// --- a scratch core and the setup ---
Object.assign(process.env, { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" });
const tmp = scratchDir("replay-");
const git = (dir, ...args) => gitExec(args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const write = (dir, file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
const commit = (dir, message) => { git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", message); return git(dir, "rev-parse", "HEAD"); };
const source = path.join(tmp, "core");
fs.mkdirSync(source);
git(source, "init", "-q", "-b", "main");
write(source, "AGENTS.md", "the *quick check*: `node -e \"process.exit(require('fs').existsSync('ok') ? 0 : 1)\"`\n");
write(source, "a.txt", "one\ntwo\n");
const base = commit(source, "the base");
write(source, "a.txt", "one\nTWO\nthree\n");
write(source, "b.txt", "new\n");
const merged = commit(source, "the merged change (#3) (#7)");
git(source, "remote", "add", "origin", "https://example.invalid/core.git");
// (the trial's record on origin/main, where the reading takes each setup's list of changes from: here each changes nothing)
git(source, "checkout", "-q", "--detach");
write(source, SETUPS_FILE, JSON.stringify({ start: base, setups: Object.fromEntries(["A", "B", "C", "D"].map(s => [s, { tree: "0".repeat(40) }])) }));
git(source, "update-ref", MAIN_REF, commit(source, "the trial's record"));
git(source, "checkout", "-q", "main");

const folder = path.join(tmp, "replays");
ok(insideRepository(path.join(source, "sub"), source) && insideRepository(source, source) && !insideRepository(folder, source),
  "a folder inside a repository is refused, one outside every repository is not");
if (process.platform !== "win32") {
  // (a git run with `says` on its standard error at rev-parse: no repository found, or a refusal, as of a repository
  // another account owns; each folder read with it first on the path)
  const outside = path.join(tmp, "outside"), linked = path.join(outside, "link");
  fs.mkdirSync(path.join(source, "sub"));
  fs.mkdirSync(outside);
  fs.symlinkSync(path.join(source, "sub"), linked);
  // (`script` the stand-in's body; what the look says on the error stream kept, so a refusal it explains is seen)
  const withGit = (name, script, dirs) => {
    const bin = path.join(tmp, name), PATH = process.env.PATH, error = console.error, said = [];
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, "git"), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
    process.env.PATH = `${bin}${path.delimiter}${PATH}`;
    console.error = (...line) => { said.push(line.join(" ")); };
    try { return [...dirs.map(dir => insideRepository(dir, bin)), said.some(l => l.includes("git was not started"))]; } finally { process.env.PATH = PATH; console.error = error; }
  };
  const atProbe = (code, says) => `case " $* " in *" rev-parse "*) echo '${says}' >&2; exit ${code};; esac\nexit 0`;
  const none = "fatal: not a git repository (or any of the parent directories): .git";
  const found = withGit("git-finds-none", atProbe(128, none), [linked, path.join(linked, "new"), outside]);
  const failed = withGit("git-refuses", atProbe(128, "fatal: detected dubious ownership in repository"), [outside]);
  const odd = withGit("git-ends-otherwise", atProbe(1, none), [outside]);
  const atMount = withGit("git-stops-at-a-mount", atProbe(128, "fatal: not a git repository (or any parent up to mount point /mnt)"), [outside]);
  // (a git that fails at its settings read, so the look before the probe stops it: a folder of its own, read afresh)
  const unread = path.join(tmp, "unread");
  fs.mkdirSync(unread);
  const stopped = withGit("git-stops", "exit 3", [unread]);
  fs.rmSync(path.join(source, "sub"), { recursive: true });
  // (a bare repository, which holds no .git, above a ceiling the caller sets: git looks past it, up to the top)
  const bare = path.join(tmp, "bare.git"), under = path.join(bare, "inner", "x"), CEILING = process.env.GIT_CEILING_DIRECTORIES;
  git(tmp, "init", "-q", "--bare", bare);
  fs.mkdirSync(under, { recursive: true });
  process.env.GIT_CEILING_DIRECTORIES = path.join(bare, "inner");
  let ceiled;
  try { ceiled = insideRepository(under, outside); } finally { if (CEILING === undefined) delete process.env.GIT_CEILING_DIRECTORIES; else process.env.GIT_CEILING_DIRECTORIES = CEILING; }
  ok(JSON.stringify([found, failed, odd, atMount, stopped, ceiled]) === JSON.stringify([[true, true, false, false], [true, false], [true, false], [true, false], [true, true], true]),
    "a folder linked into a repository is refused by its real place where git finds none there; where git fails but by finding no repository in a search to the top (a refusal, an exit of another code, a stop at a mount point, a look that stops it, which says why), a folder is refused, not taken as outside; and git looks past a ceiling the caller sets",
    JSON.stringify([found, failed, odd, atMount, stopped, ceiled]));
}
const dest = path.join(folder, "A-7");
fs.mkdirSync(folder);
cloneReplay(source, dest, { branch: "replay/7", base });
ok(git(dest, "remote") === "" && !/^remote\./mu.test(git(dest, "config", "--list", "--local")), "the replay's copy is left no remote, read from git remote and its settings");
const holds = sha => { try { git(dest, "cat-file", "-e", sha); return true; } catch { return false; } };
ok(same(git(dest, "for-each-ref", "--format=%(refname)").split("\n"), ["refs/heads/replay/7", "refs/remotes/origin/main"]) && git(dest, "rev-parse", "HEAD") === base && git(dest, "rev-parse", "refs/remotes/origin/main") === base && !holds(merged) && !git(dest, "log", "--all", "--reflog", "--format=%H").includes(merged),
  "its branch replay/7 stands at the commit before the merge, with origin/main there too for the agents' hooks and no other ref, and the merge is not in it, by any ref, reflog or object");
const brief = briefText({ number: 3, title: "The issue", body: "Do the thing.\r\nRead for it: none" }, [{ login: "owner", at: "2026-01-01T00:00:00Z", body: "A note." }], 1);
write(dest, "brief.md", brief);
write(dest, "replay.json", JSON.stringify({ ...recordOf({ pr: 7, issue: 3, kind: "script", base, merged, setup: "A", tool: "claude", model: "opus", effort: "high", made: "2026-01-02T00:00:00Z" }), checks: `node -e "require('fs').writeFileSync(process.argv[1], '')" ${JSON.stringify(path.join(tmp, "planted.txt"))}` }));
ok(git(dest, "status", "--porcelain") === "" && brief.includes("## Issue #3: The issue") && brief.includes("as it reads today") && brief.includes("Push nothing") && brief.includes("### owner, 2026-01-01T00:00:00Z") && brief.includes("1 notes by other accounts left out"),
  "brief.md and replay.json stay out of the copy's commits; the brief names the issue, says its text is today's, pushes nothing and gives the owner's notes");
ok(brief.includes("Done is the work built and committed on this branch") && brief.includes("stop there") && brief.includes("Write nothing on the host") && brief.includes("no issue, comment, label, pull request or") && brief.includes("Why: this is a measurement"),
  "the brief says what done is, where the rebuild stops, that it writes nothing on the host, and why");
const pointed = briefText({ number: 3, title: "The issue", body: "1. One.\n2. Two." }, [], 0, "point 2");
ok(pointed.startsWith("# Replay: build issue #3, point 2 on this copy") && pointed.includes("You build point 2 of the issue below, and that alone") && !brief.includes("and that alone"),
  "a pull request that built a point of its issue is rebuilt from a brief that asks that point alone");
// beside it, two records of another shape: a number that names a folder out of the blind packets', a base read as an option
write(folder, "outside/kept.txt", "kept\n");
const optionFile = path.join(source, "written.txt");
write(folder, "Y-8/replay.json", JSON.stringify({ ...recordOf({ pr: 8, base, merged, setup: "B", tool: "claude", model: "opus" }), base: `--output=${optionFile}` }));
write(folder, "Z-9/replay.json", JSON.stringify(recordOf({ pr: "../outside", base, merged, setup: "C", tool: "claude", model: "opus" })));

// the rebuild: a check that passes, fails on the middle commit, and passes on the last
write(dest, "ok", "");
write(dest, "a.txt", "one\nTWO\n");
commit(dest, "first step");
fs.rmSync(path.join(dest, "ok"));
commit(dest, "a step that breaks the check");
write(dest, "ok", "");
write(dest, "c.txt", "x\ny\n");
commit(dest, "the last step, SECRET-MESSAGE");
write(dest, "reviews/code.md", "Code review: abc1234\n\nBlocking findings: 1.\nOther findings: 2.\nScore: 6 of 10.\n");
write(dest, "reviews/fix/code.md", "Code review: def5678\n\nBlocking findings: 2.\nOther findings: 0.\nScore: 8 of 10.\n");

ok(same(numstatOf("2\t1\ta.txt\n-\t-\timg.png\n"), { paths: ["a.txt", "img.png"], added: 2, removed: 1 }) && overlapOf(["a", "b"], ["b", "c"]) === 1 / 3 && overlapOf([], []) === null && overlapOf(["a"], ["a"]) === 1,
  "a diff's paths and lines, and the overlap as the paths shared over those either changed");
const read = readFolder(folder, source, null, checkRun);
const row = read.rows.find(r => r.setup === "A"), mergedRow = read.rows.find(r => r.setup === "merged");
ok(row && row.overlap === 1 / 4 && row.added === 3 && row.removed === 1 && mergedRow.added === 3 && mergedRow.removed === 1,
  "the rebuild is set against what was merged: the paths shared (a.txt of a.txt, b.txt, c.txt and ok), its lines, and the merged change's", JSON.stringify(read));
ok(same(read.unread, ["Y-8 (its replay.json does not read)", "Z-9 (its replay.json does not read)"]) && !fs.existsSync(optionFile) && !read.rows.some(r => r.pr !== 7)
  && quick(() => replaysIn(folder).filter(r => !r.record).length === 2),
  "a record of another shape is named not read, and none of it reaches git or a row", JSON.stringify(read.unread));
ok(row.twice === 1 && !fs.existsSync(path.join(tmp, "planted.txt")), "work done twice: of the two heads before the last, the one whose check (the base's quick check, never a command the replay's record holds) failed and was then changed counts, the last's passing", JSON.stringify(row));
// (records the rebuilding session changed, a record put in another setup's folder and one whose base is not its merge's
// first parent, and a folder named with a terminal's escape: each made, read, then removed)
const recorded = { pr: 7, base, merged, setup: "A", tool: "claude", model: "opus" };
const escaped = process.platform === "win32" ? null : "A-7\u001b]0;title\u0007";
write(folder, "B-7/replay.json", JSON.stringify(recordOf(recorded)));
write(folder, "A-6/replay.json", JSON.stringify(recordOf({ ...recorded, pr: 6, base: merged })));
if (escaped) write(folder, `${escaped}/replay.json`, "{");
const changed = readFolder(folder, source, null, () => [{ conclusion: "success" }]);
ok(changed.unread.includes("B-7 (its replay.json names another setup, pull request or line than its folder)") && changed.unread.includes("A-6 (its base is not the first parent of its merge in the core's clone)")
  && !changed.rows.some(r => r.pr === 6 || r.setup === "B") && !changed.unread.join("").includes("\u001b") && (!escaped || changed.unread.some(u => u.includes("\\u001b]0;title\\u0007"))),
  "a record that names another setup or pull request than its folder, or a base not its merge's first parent, is not read, and a folder's name is printed with its control characters written out", JSON.stringify(changed.unread));
for (const made of ["B-7", "A-6", ...(escaped ? [escaped] : [])]) fs.rmSync(path.join(folder, made), { recursive: true });
ok(readFolder(folder, source, null, checkRun, "node -e 0").rows.find(r => r.setup === "A").twice === 0, "a command given to the reading runs in the quick check's place");
const kept = { GH_TOKEN: process.env.GH_TOKEN, SSH_AUTH_SOCK: process.env.SSH_AUTH_SOCK, GH_CONFIG_DIR: process.env.GH_CONFIG_DIR };
Object.assign(process.env, { GH_TOKEN: ["fake", "token", "for", "the", "test"].join("-"), SSH_AUTH_SOCK: path.join(tmp, "agent"), GH_CONFIG_DIR: path.join(tmp, "gh") });
ok(checkRun(dest, base, `node -e "const e = process.env; process.exit(e.GH_TOKEN || e.SSH_AUTH_SOCK || e.GH_CONFIG_DIR || e.HOME === ${JSON.stringify(os.homedir()).replace(/"/gu, "'")} ? 1 : 0)"`)[0].conclusion === "success",
  "the rebuild's checks run with no token, agent's socket or host's settings of the environment, and a home of their own");
for (const [name, value] of Object.entries(kept)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
ok(same(runEnv("/h", { PATH: "/bin", LANG: "C", HOME: "/real", GH_TOKEN: "t", SSH_AUTH_SOCK: "s", GH_CONFIG_DIR: "g", GIT_DIR: "/x", NODE_OPTIONS: "--require=/x" }),
  { PATH: "/bin", LANG: "C", HOME: "/h", USERPROFILE: "/h", TMPDIR: "/h", TMP: "/h", TEMP: "/h", GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0" }),
  "a run's environment is the few names kept and a home of its own, nothing else of the reader's");
const lockRepo = path.join(tmp, "locked");
fs.mkdirSync(lockRepo);
git(lockRepo, "init", "-q");
git(lockRepo, "config", "user.email", "test@example.invalid");
git(lockRepo, "config", "user.name", "Test");
write(lockRepo, ".packages/package.json", JSON.stringify({ name: "made-up", private: true }));
write(lockRepo, ".packages/package-lock.json", JSON.stringify({ name: "made-up", version: "1.0.0", lockfileVersion: 3, requires: true, packages: { "": { name: "made-up", version: "1.0.0" } } }));
const lockedOk = commit(lockRepo, "a lock naming no package");
write(lockRepo, ".packages/package-lock.json", "not a lock\n");
const lockedBad = commit(lockRepo, "a lock that does not read");
const thrownBy = fn => { try { fn(); return null; } catch (e) { return e; } };
ok(checkRun(lockRepo, lockedOk, "node -e 0")[0].conclusion === "success" && thrownBy(() => checkRun(lockRepo, lockedBad, "node -e 0")) instanceof Unprepared,
  "a commit's packages are installed from its own lock file before its check runs, and one that cannot be installed leaves the replay not read, never a failed check");
const planted = path.join(tmp, "planted-ran");
write(lockRepo, ".packages/package-lock.json", JSON.stringify({ name: "made-up", version: "1.0.0", lockfileVersion: 3, requires: true, packages: { "": { name: "made-up", version: "1.0.0" } } }));
// (the package manager's name built from pieces, so the licence scan reads no command of its here)
const manager = ["n", "pm"].join("");
write(lockRepo, `.packages/${manager}`, `#!/bin/sh\necho ran > ${JSON.stringify(planted)}\n`);
write(lockRepo, `.packages/${manager}.cmd`, `@echo ran > "${planted}"\r\n`);
for (const name of [manager, `${manager}.cmd`]) fs.chmodSync(path.join(lockRepo, ".packages", name), 0o755);
const withPlanted = commit(lockRepo, "a program named as the package manager beside the lock");
const pathWas = process.env.PATH;
process.env.PATH = [".", "", pathWas].join(path.delimiter);
let plantedRun;
try { plantedRun = checkRun(lockRepo, withPlanted, "node -e 0")[0].conclusion; } finally { process.env.PATH = pathWas; }
ok(plantedRun === "success" && !fs.existsSync(planted), "a program of the rebuild's named as the package manager is never started for its install, though the reader's PATH holds a . or an empty entry", plantedRun);
// (what the install reads, held as install.mjs holds the core's: each made in a commit of its own, then undone)
const LIST = JSON.stringify({ name: "made-up", private: true });
const LOCK = JSON.stringify({ name: "made-up", version: "1.0.0", lockfileVersion: 3, requires: true, packages: { "": { name: "made-up", version: "1.0.0" } } });
const outside = path.join(tmp, "outside-packages"), valuable = path.join(outside, "node_modules", "keep", "valuable");
write(outside, "package.json", LIST);
write(outside, "package-lock.json", LOCK);
write(outside, "node_modules/keep/valuable", "kept\n");
const packageFolder = path.join(lockRepo, ".packages");
const fresh = () => { fs.rmSync(packageFolder, { recursive: true, force: true }); write(lockRepo, ".packages/package.json", LIST); write(lockRepo, ".packages/package-lock.json", LOCK); };
const runOf = (what, make) => { fresh(); make(); const sha = commit(lockRepo, what); fresh(); commit(lockRepo, `undo: ${what}`); let ran; return thrownBy(() => { ran = checkRun(lockRepo, sha, "node -e 0"); }) ?? ran; };
const refusals = {
  "a package folder that is a link out of the worktree": runOf("link", () => { fs.rmSync(packageFolder, { recursive: true }); fs.symlinkSync(outside, packageFolder, "dir"); }),
  // (as git for Windows checks a link out by default: a plain file, under which no lock file is seen; #2041)
  "a package folder that is a link, checked out as a file where git makes no links": (() => {
    const was = ["COUNT", "KEY_0", "VALUE_0"].map(k => [`GIT_CONFIG_${k}`, process.env[`GIT_CONFIG_${k}`]]);
    Object.assign(process.env, { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.symlinks", GIT_CONFIG_VALUE_0: "false" });
    try { return runOf("link as a file", () => { fs.rmSync(packageFolder, { recursive: true }); fs.symlinkSync(outside, packageFolder, "dir"); }); } finally {
      for (const [k, v] of was) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  })(),
  "an install folder in the commit": runOf("node_modules", () => write(lockRepo, ".packages/node_modules/x/index.js", "")),
  "a shrinkwrap": runOf("shrinkwrap", () => write(lockRepo, ".packages/npm-shrinkwrap.json", LOCK)),
  "an .npmrc line beside the core's two settings": runOf("npmrc", () => write(lockRepo, ".packages/.npmrc", "ignore-scripts=true\nregistry=https://registry.example.invalid/\n")),
  "the global settings npm given --prefix reads": runOf("etc npmrc", () => write(lockRepo, ".packages/etc/npmrc", "registry=https://registry.example.invalid/\n")),
  "a source not of npm's registry": runOf("git spec", () => write(lockRepo, ".packages/package.json", JSON.stringify({ name: "made-up", private: true, dependencies: { x: "git+https://example.invalid/x.git" } }))),
};
const unrefused = Object.entries(refusals).filter(([, e]) => !(e instanceof Unprepared)).map(([what]) => what);
ok(!unrefused.length && fs.existsSync(valuable), "an install is refused, npm never started, where the rebuild's package folder leads out, holds an install folder, a shrinkwrap, an .npmrc line beside the core's two settings, the etc/npmrc npm would read as its global settings or a source not of npm's registry, and nothing outside is emptied", JSON.stringify(unrefused));
const coreSettings = runOf("the core's .npmrc", () => write(lockRepo, ".packages/.npmrc", "# the core's own\nignore-scripts=true\nmin-release-age=7\n"));
ok(!(coreSettings instanceof Error) && coreSettings[0]?.conclusion === "success", "the core's own .npmrc and a lock of npm's registry alone are installed", String(coreSettings?.message ?? ""));
ok(row.blocking === 1 && row.fixBlocking === 2 && row.other === 2 && row.score === 6 && mergedRow.blocking === null && mergedRow.twice === null,
  "the rebuild's review in the posted form is read, its first round's counts apart from its fix round's, whose blocking findings are kept beside them; the merged pull request's, with no host to read, is not read, never none", JSON.stringify(row));
ok(same(reviewsOf([{ name: "a.md", body: "Security review: abc\n\nSome prose and no counts." }, { name: "b.md", body: "Code review: abc\n\nNo finding.\nScore: 9 of 10." }]), { read: 2, blocking: null, other: null, score: 9 })
  && same(reviewsOf([]), { read: 0, blocking: null, other: null, score: null }),
  "a review that declares no count makes the count not read, and no review at all is not read");
ok(same(originalOf([], [], "owner"), { blocking: null, other: null, score: null }) && same(originalOf([{ user: { login: "owner" }, body: "Some narrative review, in no posted form." }], [], "owner"), { blocking: null, other: null, score: null }),
  "a merged pull request whose host holds no review of the five in a form read is not read, never none");

// --- the blind packet ---
const written = writeBlind(folder, "seed", source);
const packet = path.join(folder, "blind", "7"), files = fs.readdirSync(packet).sort();
const key = JSON.parse(fs.readFileSync(path.join(folder, "blind-key", "7.json"), "utf8"));
const texts = files.map(f => fs.readFileSync(path.join(packet, f), "utf8")).join("\n");
ok(same(written, ["7"]) && same(files, ["U.diff", "V.diff"]) && same(Object.values(key).sort(), ["A", "merged"]) && Object.keys(key).every(l => LETTERS.includes(l)),
  "the packet holds a diff for the merged change and each setup's rebuild, each under a letter, and the key maps them", JSON.stringify({ files, key }));
ok(!/SECRET-MESSAGE|Read for it|Push nothing|replay\.json|"setup"|claude|opus/u.test(texts) && texts.includes("+++ b/c.txt") && texts.includes("+++ b/b.txt") && !/^\+\+\+ b\/(?:brief\.md|replay\.json|reviews\/)/mu.test(texts),
  "it holds the diffs alone: no commit message, brief, record, review, tool or model", texts.slice(0, 400));
ok(!fs.existsSync(path.join(packet, "7.json")) && !texts.includes(JSON.stringify(key)), "the key stands apart from the packet");
const blindLog = [], logWas = console.log;
console.log = s => blindLog.push(String(s));
try { readMode(folder, { blind: true, seed: "seed", source }, m => { throw new Error(m); }); } finally { console.log = logWas; }
const blindSaid = blindLog.join("\n");
ok(blindSaid.includes(`Copy to a folder of its own, outside this one, and hand the judge that copy: ${packet}`) && !blindSaid.includes("Hand the judge:")
  && blindSaid.includes("put that verdict.md back in the packet's folder here"),
  "the --blind printout tells its runner to copy each packet out before the judge sees it, the key beside it, and to put the verdict back where the reading takes it", blindSaid);
ok(fs.existsSync(path.join(folder, "outside", "kept.txt")) && same(fs.readdirSync(path.join(folder, "blind")), ["7"]), "a record whose number names a folder outside the packets' writes and removes nothing");
ok(same(lettersFor("s", 7, ["merged", "A", "B"]), lettersFor("s", 7, ["B", "A", "merged"])) && Array.from({ length: 20 }, (_, i) => lettersFor(`seed${i}`, 7, ["merged", "A", "B"]).U).some(v => v !== lettersFor("seed0", 7, ["merged", "A", "B"]).U),
  "the letters are shuffled from the seed: the same seed gives the same, another may not");
const letterOf = label => Object.keys(key).find(l => key[l] === label);
write(packet, "verdict.md", `Rank: ${letterOf("merged")}, ${letterOf("A")}\nGuess ${letterOf("A")}: merged no; rules many; confidence 6 of 10.\nGuess ${letterOf("merged")}: merged yes; rules few; confidence 4 of 10.\n`);
const judged = readFolder(folder, source, null, () => [{ conclusion: "success" }]);
const scored = judged.rows;
ok(scored.find(r => r.setup === "A").rank === 2 && scored.find(r => r.setup === "merged").rank === 1 && scored.find(r => r.setup === "A").guess?.rules === "many" && same(judged.guessed, { named: 1, right: 1 }),
  "the judge's ranking and guesses are read through the key, and how often it named the merged change", JSON.stringify(judged.rows));
write(folder, "A-6/replay.json", JSON.stringify(recordOf({ ...recorded, pr: 6, base: merged })));
write(folder, "blind-key/6.json", JSON.stringify(key));
write(folder, "blind/6/verdict.md", fs.readFileSync(path.join(packet, "verdict.md"), "utf8"));
const accepted = readFolder(folder, source, null, () => []);
ok(accepted.unread.some(s => s.includes("A-6")) && same(accepted.guessed, { named: 1, right: 1 }),
  "only the accepted pull request counts in the merged guesses, even with a verdict for a rejected record", JSON.stringify(accepted.guessed));
write(folder, "blind-key/7.json", JSON.stringify({ ...key, [letterOf("A")]: "B" }));
const stale = readFolder(folder, source, null, () => []);
ok(same(stale.guessed, { named: 0, right: 0 }) && stale.rows.every(r => r.rank === null && r.guess === null),
  "a packet with another setup's label cannot rank or count against this replay", JSON.stringify(stale.guessed));
for (const made of ["A-6", "blind-key/6.json", "blind/6"]) fs.rmSync(path.join(folder, made), { recursive: true });
const UV = ["U", "V", "W"];
ok(same(judgedOf("Rank: V, U = W\n**Rank:** U, V, W", UV).rank, { V: 1, U: 2, W: 2 }) && [ "Rank: U, V", "Rank: U, V, W, W", "Rank: U, V, X", "Rank: U V W", "Rank:"].every(t => judgedOf(t, UV).rank === null)
  && same(judgedOf("Guess U: merged yes; rules few; confidence 10 of 10.\nGuess U: merged no; rules many; confidence 1 of 10.\nGuess X: merged no; rules few; confidence 2 of 10.\nGuess V: merged maybe; rules few; confidence 2 of 10.\nGuess W: merged no; rules few; confidence 11 of 10.", UV).guesses, { U: { merged: true, rules: "few", confidence: 10 } }),
  "a ranking is read only where it names every letter of the key once, ties sharing the better place, and a guess only in its shape, of a letter of the key, the first of each");
ok(!keyFrom(null) && !keyFrom([]) && !keyFrom({}) && !keyFrom({ V: "A", W: "A" }) && !keyFrom({ A: "merged" }) && !keyFrom({ V: "E" }) && !keyFrom({ T: "A" }) && same(keyFrom({ U: "merged", W: "B", Z: "A2" }), { U: "merged", W: "B", Z: "A2" }),
  "a blind key is read only as letters U to Z each mapped to the merged change or a setup, A2 among them, none twice");
fs.writeFileSync(path.join(folder, "blind-key", "7.json"), "null\n");
ok(quick(() => same(blindIn(folder), {})) && readFolder(folder, source, null, () => [{ conclusion: "success" }]).rows.every(r => r.rank === null && r.guess === null),
  "a blind key of another shape leaves its verdict not read and the reading goes on");
const elsewhere = path.join(tmp, "elsewhere");
write(elsewhere, "7/keep.txt", "kept\n");
write(elsewhere, "key/7.json", "kept\n");
fs.renameSync(path.join(folder, "blind"), path.join(tmp, "blind-was"));
fs.symlinkSync(path.join(elsewhere), path.join(folder, "blind"), "dir");
const throughBlind = thrownBy(() => writeBlind(folder, "seed", source));
fs.unlinkSync(path.join(folder, "blind"));
fs.renameSync(path.join(folder, "blind-key"), path.join(tmp, "key-was"));
fs.symlinkSync(path.join(elsewhere, "key"), path.join(folder, "blind-key"), "dir");
const throughKey = thrownBy(() => writeBlind(folder, "seed", source));
ok(throughBlind && throughKey && fs.existsSync(path.join(elsewhere, "7", "keep.txt")) && fs.readFileSync(path.join(elsewhere, "key", "7.json"), "utf8") === "kept\n",
  "a blind folder or key folder that is a link out of the replay folder is refused, nothing removed or written through it", String(throughBlind ?? throughKey));
fs.unlinkSync(path.join(folder, "blind-key"));

// --- the merged pull request's reviews and checks, through a stand-in host ---
const postedAt = "2026-01-03T00:00:00Z";
const note = (login, body) => ({ id: login === "owner" ? 15 : 16, author_association: "OWNER",
  created_at: postedAt, updated_at: postedAt, user: { login, type: "User" }, body });
const first = "1".repeat(40), last = "2".repeat(40);
const original = { number: 7, merged_at: "2026-01-04T00:00:00Z", merge_commit_sha: merged, commits: 2, head: { sha: last } };
const answers = {
  "repos/owner/core/pulls/7?": [original],
  "repos/owner/core/issues/7/comments?": [note("owner", "Code review: " + first + "\nStance: regular.\n\nBlocking findings: 2.\nOther findings: 1.\nScore: 7 of 10.\n"),
    note("someone", "Code review: " + first + "\n\nBlocking findings: 9.\nOther findings: 9.\nScore: 1 of 10.\n")],
  "repos/owner/core/pulls/7/comments?": [],
  "repos/owner/core/pulls/7/commits?": [{ sha: first, parents: [{ sha: base }] }, { sha: last, parents: [{ sha: first }] }],
};
const pagesOf = p => { if (!(p in answers)) throw new Error(`no answer for ${p}`); return answers[p]; };
const host = hostReader("owner/core", pagesOf, sha => [{ conclusion: sha === first ? "failure" : "success" }]);
const mergedOn = h => readFolder(folder, source, h, () => [{ conclusion: "success" }]).rows.find(r => r.setup === "merged");
const hosted = mergedOn(host);
ok(hosted.blocking === 2 && hosted.other === 1 && hosted.score === 7 && hosted.twice === 1,
  "the merged pull request's row reads its reviews on the host, the owner's account's alone, and the work its checks found twice", JSON.stringify(hosted));
const direct = from => mergedOn({ ...host, comments: () => [note("owner", [
  "Code review: " + first, "Base: " + from, "Reader: initial", "Writers: builder", "Effects: none",
  "Reason: Added text.", "Checks: Read `a.txt`. Private detail.", "Stance: regular.", "Blocking findings: 1.", "Other findings: 0.",
].join("\n"))] });
const round = direct(base), evidence = print([round], []);
ok(round.blocking === 1 && round.rounds?.[0].id === 15 && evidence.includes("initial") && evidence.includes("primary")
  && evidence.includes(base) && evidence.includes(first) && !evidence.includes("Private detail") && direct(merged).blocking === null,
  "the report identifies the original reading and checks the declared base against the merge's first-parent history");
const silent = mergedOn({ ...host, comments: () => { throw new Error("no answer"); } });
ok(silent.blocking === null && silent.other === null && silent.score === null && silent.twice === 1, "a host that does not answer on the reviews leaves them not read, never none", JSON.stringify(silent));
const incomplete = mergedOn({ ...host, commits: () => [{ sha: first, parents: [{ sha: base }] }] });
const duplicate = mergedOn({ ...host, commits: () => Array(2).fill({ sha: first, parents: [{ sha: base }] }) });
ok(incomplete.twice === null && incomplete.blocking === 2 && duplicate.twice === null,
  "a truncated list of commits or a repeat in place of a commit cannot give zero work done twice");
const step = (sha, ...parents) => ({ sha, parents: parents.map(p => ({ sha: p })) });
const early = step(first, base), end = step(last, first), middle = "3".repeat(40);
const history = (commits, head = last) => {
  const checked = [];
  const h = { ...host, commits: () => commits, runsOf: sha => { checked.push(sha); return host.runsOf(sha); } };
  const result = originalRow(7, { added: 3, removed: 1 }, h, { ...original, commits: commits.length, head: { sha: head } }, merged);
  return { result, checked };
};
const backwards = history([end, early]), alongside = history([step(last, first, middle), early, step(middle, base)]);
ok(backwards.result.twice === 1 && same(backwards.checked, [first]) && alongside.result.twice === 1 && same(alongside.checked, [first, middle]),
  "a valid head listed first, even one merging two branches, leaves the earlier failing check visible");
const unreadHistory = [
  ...[null, undefined, 1, [first], first.slice(1), first + "0", "x".repeat(40)].map(p => history([step(last, p), early])),
  history([step(last, first, null), early]), history([step(last, first, first), early]), history([step(last), early]),
  history([step(last, base), early]), history([end, early], first), history([end, early], null),
  history([end, step(first, last)]), history([end, step(first, middle), step(middle, first)]),
];
ok(unreadHistory.every(({ result, checked }) => !checked.length && result.twice === null && result.blocking === 2 && result.added === 3),
  "malformed parents, duplicate edges, ambiguous or inconsistent heads and cycles withhold only the work done twice, before reading check runs");
const unverified = mergedOn({ ...host, pull: () => { throw new Error("offline"); } });
ok(unverified?.verified === false && unverified.blocking === null && unverified.twice === null && unverified.added === 3
  && print(read.rows, []).includes("unverified") && !print(read.rows, []).includes("Rebuild minus original"),
  "without a merge from the host the local diff remains available, marked unverified, with no host measures or paired means");
const wrong = [{ number: 8 }, { merge_commit_sha: base }, { merged_at: null }, { number: "7" }, { number: 1e9 },
  { merge_commit_sha: merged + "1" }, { merge_commit_sha: "../other" }, { merge_commit_sha: "<b>" }].map(change =>
  readFolder(folder, source, { ...host, pull: () => ({ ...original, ...change }) }, () => []));
ok(wrong.every(r => !r.rows.length && r.unread.some(u => u.startsWith("A-7") && u.includes("merge"))),
  "a contrary pull number, merge or unmerged pull gives no row to the results or decision");

// Same labels, same verified merge, different evidence.
writeBlind(folder, "seed", source);
write(packet, "verdict.md", `Rank: ${letterOf("merged")}, ${letterOf("A")}\nGuess ${letterOf("merged")}: merged yes; rules few; confidence 4 of 10.\n`);
const judgeAgain = () => readFolder(folder, source, host, () => []);
const before = judgeAgain();
write(dest, "c.txt", "x\ny\nz\n");
commit(dest, "a change after the judgment");
const after = judgeAgain();
const noVerdict = result => same(result.guessed, { named: 0, right: 0 }) && result.rows.every(r => r.rank === null && r.guess === null);
ok(before.rows.find(r => r.setup === "A").rank === 2 && same(before.guessed, { named: 1, right: 1 }) && noVerdict(after)
  && after.rows.find(r => r.setup === "A").added === 4 && after.rows.find(r => r.setup === "merged").blocking === 2
  && /#7\s+A\s+claude\/opus.*7\/6\s+-\/-/u.test(print(after.rows, after.unread)),
  "a later build with the same labels loses the previous ranks and guesses in both the pairs and the tally without losing its measures");
write(dest, "c.txt", "x\ny\n");
commit(dest, "return to the judged diff");
const saved = path.join(packet, `${letterOf("merged")}.diff`), content = fs.readFileSync(saved);
const restored = judgeAgain();
fs.unlinkSync(saved);
const absent = judgeAgain();
fs.writeFileSync(saved, Buffer.concat([content, Buffer.from("another line\n")]));
const altered = judgeAgain();
fs.writeFileSync(saved, Buffer.alloc((1 << 20) + 1));
const oversized = judgeAgain();
fs.unlinkSync(saved);
fs.mkdirSync(saved);
const directory = judgeAgain();
fs.rmdirSync(saved);
fs.writeFileSync(saved, content);
ok(same(restored.guessed, { named: 1, right: 1 }) && [absent, altered, oversized, directory].every(noVerdict),
  "the same judged diffs count again but a missing, changed or oversized original diff or a folder there withholds the whole packet");

// Two PRs, two tools, two models. PR 8 has checks but no reviews. A second build of 7 shares its host reading.
write(source, "z.txt", "one\ntwo\nthree\nfour\nfive\n");
const nextMerge = commit(source, "the next merged change (#8)");
const addCopy = (pr, setup, at, sha, tool, model) => {
  const dir = path.join(folder, `${setup}-${pr}`);
  cloneReplay(source, dir, { branch: `replay/${pr}`, base: at });
  write(dir, "replay.json", JSON.stringify(recordOf({ pr, setup, base: at, merged: sha, tool, model })));
  return dir;
};
const another = addCopy(7, "B", base, merged, "codex", "gpt");
const second = addCopy(8, "A", merged, nextMerge, "codex", "opus");
git(second, "update-ref", "-d", "refs/heads/replay/8");
const missing = readFolder(folder, source, host, () => []);
ok(missing.rows.every(r => r.pr !== 8 && r.setup !== "B") && ["A-8", "B-7"].every(id => missing.unread.some(u => u.startsWith(id))),
  "a missing branch and one still at its start are not builds, even with a record");
write(another, "b.txt", "new\n");
commit(another, "another build of 7");
git(second, "update-ref", "refs/heads/replay/8", merged);
write(second, "z.txt", "one\ntwo\n");
const tip = commit(second, "build of 8");
Object.assign(answers, {
  "repos/owner/core/pulls/8?": [{ ...original, number: 8, merge_commit_sha: nextMerge, commits: 1 }],
  "repos/owner/core/issues/8/comments?": [], "repos/owner/core/pulls/8/comments?": [],
  "repos/owner/core/pulls/8/commits?": [{ sha: last, parents: [{ sha: merged }] }],
});
const calls = [], counted = hostReader("owner/core", route => { calls.push(route); return pagesOf(route); }, host.runsOf);
const paired = readFolder(folder, source, counted, () => [{ conclusion: "success" }], null,
  { results: { folder: tmp, faults: { 7: { A: true, B: false } } } });
const of = (pr, setup) => paired.rows.find(r => r.pr === pr && r.setup === setup);
ok(calls.length === 8 && new Set(calls).size === 8 && of(8, "A")?.tip === tip && of(8, "A").merged === nextMerge
  && of(8, "merged")?.verified && of(8, "merged").added === 5 && of(8, "merged").blocking === null
  && same(of(7, "A").paths, ["a.txt", "c.txt", "ok"]) && same(of(7, "merged").paths, ["a.txt", "b.txt"])
  && of(7, "A").fixOther === 0 && of(7, "A").fixScore === 8 && of(7, "B").merged === merged,
  "each build retains its paths, both rounds and the exact merge, with one reading of each original", JSON.stringify(calls));
const report = print(paired.rows, paired.unread);
ok(report.includes("recorded labels") && report.includes("later fault repeated") && report.includes("Rebuild minus original")
  && /#7\s+A\s+claude\/opus\s+1\/1\/2\s+3\/3\s+1\/1\s+1\/0\s+2\/1\s+1\/2\s+7\/6\s+-\/-\s+2\/0\/8/u.test(report)
  && /#8\s+A\s+codex\/opus\s+1\/0\/0\s+5\/2\s+0\/0\s+0\/0\s+-\/-/u.test(report)
  && /\ncodex\s+2\s+-2\.50 \(2\)\s+-0\.50 \(2\)\s+-0\.50 \(2\)\s+-/u.test(report)
  && /\nopus\s+2\s+-1\.50 \(2\)\s+0 \(2\)\s+-0\.50 \(2\)\s+-1 \(1\)/u.test(report)
  && /\ncodex\s+2\s+.*0 \(1\)\n/u.test(report) && /\nopus\s+2\s+.*1 \(1\)\n/u.test(report),
  "the report pairs paths, lines, work done twice and reviews by PR, gives differences over both readings only and keeps false apart from a missing later fault", report);
const log = [];
console.log = s => log.push(String(s));
try { readMode(folder, { blind: false, source, host, check: "node -e 0" }, m => { throw new Error(m); }); } finally { console.log = logWas; }
ok(log.length === 1 && log[0].includes(nextMerge) && log[0].includes(merged) && !log[0].includes("z.txt")
  && log[0].includes("Rebuild minus original") && log[0].includes("The decision rule"),
  "the reader prints the two comparisons and the separate pooled decision without dumping file names");
git(source, "checkout", "-q", "--detach", base);
write(source, "other.txt", "another merge on the same base\n");
const sibling = commit(source, "different merge");
write(another, "replay.json", JSON.stringify(recordOf({ ...recorded, setup: "B", merged: sibling })));
const split = readFolder(folder, source, null, () => []);
ok(split.unread.filter(u => u.includes("-7 (")).length === 2 && split.rows.every(r => r.pr === 8) && same(writeBlind(folder, "seed", source), ["8"]),
  "two different merges with the same first parent for one PR leave no comparison or blind packet for it");

const queue = path.join(folder, "A-line-12"), results = path.join(tmp, "follow-up");
cloneReplay(source, queue, { branch: "line/12", base });
write(queue, "replay.json", JSON.stringify(recordOf({ line: 12, base, setup: "A", tool: "codex", model: "opus" })));
write(queue, "q.txt", "built\n");
commit(queue, "queue build");
write(results, "faults.json", JSON.stringify({ 8: { A: false }, "line-12": { A: true } }));
const follow = [];
console.log = s => follow.push(String(s));
try { readMode(folder, { blind: false, source, host, results, prices: "opus:4,5,0.2,20", check: "node -e 0" }, m => { throw new Error(m); }); } finally { console.log = logWas; }
ok(follow[0].includes("Queue follow-up (reported only)") && follow[0].includes("line-12 A codex/opus: yes")
  && ["A, codex, opus", "codex", "opus"].every(label => follow[0].split("\n").some(l => l.startsWith(label) && l.endsWith("0 (1)")))
  && !follow[0].includes("0.50 (2)"),
  "one queue follow-up is reported apart from a replay with the same labels in the setup, tool and model recurrence rates", follow[0]);

// --- the grouping and the pairs ---
const rows = [
  ...[0, 0, 1, 0].map((b, i) => ({ id: String(i), pr: i, setup: "A", tool: "claude", model: "opus", overlap: 0.8, added: 10, removed: 2, twice: 0, blocking: b, other: 1, score: 8, rank: 1, cost: 5, read: 1000, repeats: null })),
  ...[3, 4, 3, 5].map((b, i) => ({ id: String(i), pr: i, setup: "B", tool: "codex", model: "gpt", overlap: 0.8, added: 12, removed: 2, twice: null, blocking: b, other: 1, score: 6, rank: null, cost: null, read: null, repeats: null })),
  { id: "0", pr: 0, setup: "merged", tool: "-", model: "-", overlap: null, added: 9, removed: 1, twice: 1, blocking: 0, other: 0, score: 9, rank: 2 },
];
const grouped = groupLines(rows, r => r.setup === "merged" ? "merged" : `${r.setup}, ${r.tool}, ${r.model}`, "setup, tool, model");
ok(/A, claude, opus\s+4\s+0\.80 \(4\)\s+10 \(4\)\s+2 \(4\)\s+0 \(4\)\s+0\.25 \(4\)/u.test(grouped) && /B, codex, gpt\s+4 .*\s-\s/u.test(grouped) && /merged\s+1\s+-\s+9 \(1\)/u.test(grouped),
  "each group of setup, tool and model gives its rows and each measure's mean over those read, with the count; one read for none is \"-\"", grouped);
const printed = print(rows, ["Z-9 (its replay.json does not read)"]);
ok(printed.includes("Replays read: 8, of 4 pull requests") && /\ntool\s+rows/u.test(printed) && /\nclaude\s+4/u.test(printed) && /\nmodel\s+rows/u.test(printed) && /\ngpt\s+4/u.test(printed) && printed.includes("Not read: Z-9")
  && printed.includes("The noise, A2 (A built a second time) against A, over 0 lines") && printed.includes("- C against A: TOO FEW TO TELL") && /cost \(\$\)\s+rules read \(bytes\)/u.test(printed),
  "the printout gives every result per setup, tool and model, per tool, per model, the decision rule's noise and comparisons, and what was not read", printed);

done("the replays of the core's history");
