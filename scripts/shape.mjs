// The shape check (tasks/code-shape.md; core archive 226; #246), for every project that takes the core: how its code
// is put together may not get worse. It reads the project's JavaScript and TypeScript (JSX among them), C#, Python and Rust (source functions only),
// each with its reader (shape-readers.mjs, beside this file), and fails what is new of:
//   - a function past a nesting or branching limit (length is advisory), tests left out;
//   - an import from one system into another that it does not declare it uses ("systems", each with its "paths", the
//     systems it "uses", its "entrance", its "domain" and the packages it "wraps");
//   - a direct raw input call (shape-input.mjs) outside its system's named entrance, tests left out;
//   - an import that reaches inside a system past its entrance, from anywhere outside it;
//   - an import that lies on a cycle between files (of what runs: a dynamic import or one of types alone makes none);
//   - an import of what binds code to one platform ("platform") outside a system of the domain "platform";
//   - a package the project ships with (a dependency, not one of development alone) imported outside the system that
//     wraps it, or, where none wraps it, from more than one system (systems of tools and of tests aside);
//   - the clock or randomness of its own in a system of the domain "rules", which is passed both;
//   - a name that joins the global space scripts with no import or export share: a second name of one file there, or
//     a name that two such files declare.
//   - a line of a comment that marks a change, by the marks of shape-readers.mjs and the config's "changes", counted by
//     file and mark (tasks/code-shape.md, "A comment says why the code is so, never what changed"; #458).
// Last line: yes
// Done: Reject new shape breaches, unsupported baseline changes and, against SHAPE_BASE, failures
// of the report, score and file checks for a new audit in audit-record.mjs.
// What stood before is in the baseline ("baseline", a file the project keeps), and never fails: a listed function may
// keep its branching and nesting allowances, and a listed import may go. The baseline only shrinks: against the branch a pull request
// merges into (SHAPE_BASE, set by the workflow) an entry may join only where it stood on that branch already, as this
// config reads that branch's code (the check reads more: a system named, a mark lowered, the first baseline), or
// where the baseline gives its reason under "grown", as a raised mark's is given, which the reviews read
// (roles/shared/review-guidelines.md, "What blocks"). Neither the config nor the baseline is read or written through a
// link. What a change to the config itself makes the check read (a use declared, a folder left out) no rule here
// judges, since none could without guessing what was meant: the config is a protected file, and the reviews read
// its change (floor rule 3). An entry that is gone is taken out with --write, which lowers the
// limits that fell too. A pull request that only improves on the baseline passes and says what --write would take
// out, which the next pull request that changes the baseline, or a cleaning task, writes; one that changes the
// baseline and leaves such an entry standing fails, so the baseline it writes lists the debt as it is (#750, point
// 5: improving pull requests had to rewrite this shared file, and collided); until it is written, an entry the base's
// code no longer holds covers no breach, in its own place or elsewhere, where the base is told (`heldAt`), and with
// no base told the mended one could come back unseen, the cost the owner accepted. Told the base, the baseline is
// read as it is told none, less those entries, so what passes there passes on the push to the branch, which is told
// none (`thenOf`); a breach left where another's entry is listed can leave one without, and fails until --write. A baseline names the readers
// whose finds it lists ("reads"): what a reader it does not name finds is said, never failed, where the base held it
// already or no base is told, until --write lists it, so that a sync that brings a reader turns nothing red
// (core-changes/projects.md, "Nothing locks a project"). It never guesses:
// an import that leads nowhere it can tell and a file whose JSX its reader cannot follow to its end are counted and
// said, never failed. Once the config names a system, a file of code the pull request adds that lies in none fails
// too, read against the base's files.
//
// The config's other keys: "code" and "tests", git pathspecs of what is read (tests for their imports alone);
// "aliases", each prefix an import may start with to the path it stands for; "suites", each suite's time mark in
// seconds, a number or one for each of Node's names for a platform ({ "linux": 60, "win32": 240 }); "slow", the names
// of those its builders moved off its pull requests for their time, which the sync's step reads (#2216); and those of what
// the tests cost (tasks/tests.md; #275, #321): "changes", the marks of a change the project adds, each plain text
// found anywhere in a comment line (the reader "changes"); "screens", what a test imports that opens a screen, a window or a
// device (a package or module by the name it is imported under, or the start of one), so that each test file that
// imports one is an entry ("screen: <test> -> <what>", found by the reader
// "screens"), new ones failing as any breach does; "clocks" and "processes", names beside those the check knows for
// each language (shape-readers.mjs, REACH) that a test calls or imports and that reach a real clock or start another
// process, so that each test file that reaches either is an entry ("timed: <test> -> <what>", "process: <test> ->
// <what>", found by the readers "clocks" and "processes"; #457), while one that may not run, skipping a case or saying
// "not run:", needs no key ("not run: <test> -> <what>", found by the reader "skips"; tasks/test-writing.md); "select", for select.mjs and select-reach.mjs beside this file: "proof", pathspecs of the
// tests never selected out, "whole", those of the tests that reach every file (one that copies or runs the whole
// project), and "none", those of the files no test reads; "wait", the time mark in seconds on the checks of one push
// (wait.mjs), which rises only as a suite's does; "merge-wait", the mark in hours on the median from a pull request's
// last marking ready to its merge (merge-wait.mjs; 8 where none is given), which rises only with a reason under
// "grown"; "bug-age", the mark in days past which the scheduled look counts an open bug (bug-age.mjs; 7 where none is
// given), which rises only so too; and "long", the seconds from which a measurement runs as a job of its own, outside the session (an hour
// where none is given).
//
//   node core/scripts/shape.mjs [<config>]            the check; with no config named, the one the manifest's *shape
//                                                     check* names (in the core, its AGENTS.md's), else
//                                                     checks/shape.json. A project that has not
//                                                     written one yet is held to the starter kit's own, with the
//                                                     pull request's base as its baseline: from the sync that
//                                                     brings the check nothing gets worse, and nothing that stood
//                                                     fails (core-changes/projects.md, "Nothing locks a project")
//   node core/scripts/shape.mjs <config> --first      write the first baseline, what stands when a project takes the
//                                                     check; only where no baseline exists yet
//   node core/scripts/shape.mjs <config> --write      lower the baseline to what still stands; it adds only what
//                                                     "grown" gives a reason for, what a reader the baseline did
//                                                     not name finds, and, with SHAPE_BASE set, what that branch
//                                                     held already, where the config reads more
//   node core/scripts/shape.mjs <config> --suite <name> -- <command>...   run a suite (with no shell) and measure its
//                                                     time against its mark, a warning past it, never a failure
//   node core/scripts/shape.mjs <config> --suite <name> --since <seconds>  measure the time since a start the
//                                                     workflow took (date +%s) against the suite's mark
// Run from the project's root, by the copies workflow (.github/workflows/copies.yml) on every pull request; in the
// core by its size workflow. Reads only, but for the baseline it writes when told; git and Node's own modules.
import { isObject, KIT, parseConfig, refuse, Refused, TEMPLATE, unchecked } from "./shape-config.mjs";
import { isDeepStrictEqual } from "node:util";
import { auditRecord } from "./audit-record.mjs";
import { spawnSync } from "node:child_process";
import { logged, loggedAlone, opener, reportRules, withoutMark } from "./guards.mjs";
import fs from "node:fs";
import { BOUND, git, noteScan, notLinked, offBy, rowNames, standing, standingAt, tolerant, where } from "./shape-files.mjs";
import path from "node:path";
import { align, available, numbersOf, parseBaseline, readerOf, said, unclaimed, unclaimedOf, preserveRust, written } from "./shape-baseline.mjs";
import { byKind, lengthAdvice, missingPrior, plural, readAt, sameConfig, thenOf, verdict } from "./shape-verdict.mjs";
import { bothSignals } from "./core-both.mjs";
import { coreItself, manifestRead, manifestText } from "./core-path.mjs";
import { andHidden } from "./hidden.mjs";
import { CORE_ROOT, readOwn } from "./own-read.mjs";
import { survey } from "./shape-survey.mjs";
import { rustGap, changedLosses } from "./rust-source.mjs";
import { REVISION, guardProcess } from "./revision.mjs";
import { ALL_READERS as READERS, unreachedReaders } from "./shape-readers.mjs";
import { installStep, notInstalled } from "./packages.mjs";
import { ParserFailed } from "./parser.mjs";
import { fileURLToPath } from "node:url";
import { guard, saysMend } from "./mend.mjs";
import { isFile, markOf, own as ownMend, ownParts } from "./own-mend.mjs";
import { stepOutput } from "./step-output.mjs";
guardProcess();
// (the manifest as the project's rules: none in the core's own repository, whatever manifest stands at its root, which reads AGENTS.md; #1842)
const rulesManifest = () => coreItself() ? null : manifestText("core-manifest.md");
export { KIT, MARKS, DOMAINS, OUTWARD, LONG, plainPath, parseConfig } from "./shape-config.mjs";
export { groupOf, fileOf, readerOf, unclaimed, parseBaseline } from "./shape-baseline.mjs";
export { survey } from "./shape-survey.mjs";
export { codeListed, outsideCopy, standing, standingAt, notLinked, where, scanMend, offBy } from "./shape-files.mjs";
export { verdict } from "./shape-verdict.mjs";

// ---- the commands ----

// A bad invocation leaves no shape finding to judge.
function notRun(what, mend) {
  reportRules([]);
  refuse(what, mend);
}

// A suite measured against its time mark: the command after --, run and timed, or the time since a start the workflow
// took.
function timed(name, rest, usage) {
  if (rest[0] === "--since" && /^\d+$/u.test(rest[1] ?? "") && rest.length === 2) return { took: Date.now() / 1000 - Number(rest[1]), status: 0 };
  if (rest[0] !== "--" || rest.length < 2) notRun("--suite takes a name, then -- and the suite's command, or --since and the second its run started at", usage);
  const start = process.hrtime.bigint();
  // (a project's suite, code the core did not write, so it is given no mark: own-mend.mjs)
  const r = spawnSync(rest[1], rest.slice(2), { env: withoutMark(), stdio: "inherit" });
  if (r.error) notRun(`the suite ${name} could not be started (${rest[1]})`, "name a command that runs here, with no shell, after the --");
  return { took: Number(process.hrtime.bigint() - start) / 1e9, status: r.status ?? 1 };
}

function suite(config, at, self, [name, ...rest]) {
  const mark = config.suites[name ?? ""];
  if (mark === undefined) notRun(`${at} gives the suite ${JSON.stringify(name ?? "")} no time mark`, `name it under "suites" in ${at} with its mark in seconds, set with room above what it takes today so that a slow runner fails nothing`);
  const limit = isObject(mark) ? mark[process.platform] : mark;
  const { took, status } = timed(name, rest, `run node ${self} ${at} --suite ${name} -- <command>`);
  if (status !== 0) {
    // Only a command that actually ran may receive the failure. It never has the printer's mark.
    if (markOf() && !isFile(2)) console.error(opener("suite-failed"));
    return status;
  }
  // (a time mark measures and never fails, tasks/tests.md; #733, point 5: past it, a warning, which the run shows)
  if (limit !== undefined && took > limit) {
    console.log(ownMend`${opener("warning")}the suite ${name} took ${Math.round(took)} s, past its mark of ${limit}, which fails nothing. Mend: add it to the open task on the tests' time, or file one where none is open: make it faster (set up only what each test needs, run only what the change can reach), or split it so that each part runs alone under a mark of its own; only where it cannot be, raise its mark in ${at} with the reason under "grown" in ${config.baseline} and in the pull request`);
    return 0;
  }
  console.log(`ok   the suite ${name} took ${Math.round(took)} s${limit === undefined ? `; ${at} gives it no mark on ${process.platform}` : `, within its mark of ${limit}`}`);
  return 0;
}

function first(config, at, self, numbers, _base, found) {
  if (fs.existsSync(notLinked(config.baseline))) refuse(`${config.baseline} exists, and --first writes only a project's first baseline`, `run node ${self} ${at} to check, or with --write to lower the baseline`);
  stepOutput.mkdirSync(path.dirname(config.baseline), { recursive: true });
  stepOutput.writeFileSync(config.baseline, written(numbers, {}, null, found.slots, found.read.rust));
  console.log(`${config.baseline}: the first baseline, ${plural(numbers.size, "entry", "entries")} that stand today, to be cleaned over time`);
  noteScan(config.baseline);
  return 0;
}

// The Rust reader joins a project conditionally. Separate new findings from earlier ones on adoption.
function newEntries(numbers, covers, reads, found, config, there) {
  const joins = unclaimed(numbers, covers, config.marks);
  const reader = id => readerOf(id, found.readers);
  const held = joins.filter(id => reads.has(reader(id)));
  const firstRust = reads.has("rust-tree") ? [] : joins.filter(id => reader(id) === "rust-tree");
  if (!firstRust.length) return held;
  if (there) return held.concat(firstRust);
  // A local sync with no SHAPE_BASE may adopt only what HEAD already holds.
  const prior = tolerant(() => standingAt("HEAD", config));
  if (!prior) notRun("no committed Rust source to compare with", "set SHAPE_BASE to the pull request's base and run the check again");
  const last = readAt({ standing: () => prior }, config);
  return held.concat(unclaimedOf(firstRust, numbers, available(last.stood(), found, last.found()), config.marks));
}

function checkLosses(found, old, config, there, then) {
  if (!found.read.rust?.lost.size) return then?.then;
  const standingBefore = there ? there.standing() : tolerant(() => standingAt("HEAD", config));
  const previous = there ? then.then : tolerant(() => parseBaseline(git(["show", "HEAD:" + config.baseline], { maxBuffer: BOUND }), config.baseline, "", config.marks));
  if (changedLosses(found, () => standingBefore, old.grown, previous?.grown).size) notRun("cannot verify unchanged Rust omissions",
    "set SHAPE_BASE to the pull request's base and restore or mend each new or changed unread Rust file before writing. For code that builds beyond the grammar, give a fresh reason under grown by id (lost: <path>) and in the pull request for independent review");
  if (!there && standingBefore && previous?.positions.size) {
    align(previous, survey(standingBefore.texts, config, standingBefore.tests), null, true);
  }
  return previous;
}

// The baseline lowered to what still stands: an entry that is gone goes, one that moved is listed where it stands, a
// number that fell is lowered, and nothing joins but what "grown" gives a reason for and, where the base is told,
// what the base held already as this config reads its code (the check reads more than it did); there, what stands is
// read against what the old baseline covers against the base, as the check reads it (`thenOf`), so a mended entry an
// earlier pull request left listed lists nothing in its place, and a baseline written twice is the same (#750, point 5).
// What a reader the old baseline did not list finds joins it too: what stood when the check came to read it.
function write(config, at, self, numbers, base, found, named) {
  const text = readOwn(notLinked(config.baseline), { bound: BOUND });
  const old = parseBaseline(text, config.baseline, `write it again from what stands (delete it, then node ${self} ${at} --first), in a pull request the reviews read`, config.marks);
  const reads = new Set(old.reads);
  const there = base && readAt(toldOf(base, named, config), config);
  const then = there && thenOf(there, old, text, config, found);
  const previous = checkLosses(found, old, config, there, then);
  if (!there) align(old, found, () => previousSource(config, at, text, found));
  const preserved = preserveRust(old, found, previous ?? old);
  const covers = then ? then.covers : available(old.listed, found);
  let joins = newEntries(numbers, covers, reads, found, config, there);
  const unknown = there ? [] : missingPrior(old, joins, numbers);
  if (unknown.length) return failures(unknown);
  if (there && joins.length) joins = unclaimedOf(joins, numbers, available(there.stood(), found, there.found()), config.marks);
  joins = new Set(joins);
  const kept = new Map([...numbers].filter(([id]) => !joins.has(id) || said(old.grown, id)));
  for (const [id, row] of preserved) kept.set(id, row.limit);
  const grown = Object.fromEntries(Object.entries(old.grown).filter(([id]) => kept.has(id) || id.startsWith("mark: ")));
  stepOutput.writeFileSync(config.baseline, written(kept, grown, old.audited, found.slots, found.read.rust || reads.has("rust-tree"), preserved));
  console.log(`${config.baseline}: ${plural(kept.size, "entry", "entries")} listed, ${old.listed.size} before`);
  if ([...kept.keys()].some(id => !old.listed.has(id))) noteScan(config.baseline);
  return 0;
}

// The base a pull request merges into, as SHAPE_BASE names it: { name, show: file => its text there or null }, or null.
function baseOf() {
  const name = process.env.SHAPE_BASE || "";
  if (!name) return null;
  if (!REVISION.test(name)) notRun(`SHAPE_BASE (${JSON.stringify(name).slice(0, 80)}) is no plain name of a commit or branch`, "set it to the pull request's base, such as origin/main");
  try { git(["rev-parse", "--verify", "--quiet", `${name}^{commit}`]); } catch { notRun(`${name} is not a commit here`, `fetch it (git fetch origin ${name.replace(/^origin\//u, "")}), or set SHAPE_BASE to the pull request's base`); }
  return { name, show: file => tolerant(() => git(["show", `${name}:${file}`])) };
}

// Where the config is: the one named, else the one the project's rules name (its manifest; in the core, its
// AGENTS.md), else the kit's; null where the project has none yet.
function configAt(named, self, base) {
  const at = named ?? where(rulesManifest() ?? andHidden(".", "AGENTS.md", manifestText("AGENTS.md"), manifestText));
  if (fs.existsSync(notLinked(at))) return aFile(at);
  if (named) notRun(`there is no config at ${at}`, `write it as the starter kit does (core/setup/template/shape.json.tmpl), then node ${self} ${at} --first`);
  const was = base ? baseFiles(base, named) : null; // (where the base's own manifest places it, if this one moved it)
  const held = base?.show(at) != null ? at : was?.config != null ? was.at : null;
  if (held !== null) refuse(`${at} is gone, and ${base.name} holds it${held === at ? "" : ` at ${held}, where its manifest names it`}: no pull request takes the shape check's config out`, `take the config back as ${base.name} holds it (git checkout ${base.name} -- ${held}), and the manifest's *shape check* row with it where this pull request changed it`);
  return null;
}

const aFile = at => {
  if (!fs.statSync(at).isFile()) refuse(`${at}, where the shape check's config is named, is no file`, "name the config's own file in the manifest's *shape check* row, or move what stands at that path out of its way");
  return at;
};

// Keep the full set if even one failure has no precise rule, including a baseline refusal
// alongside new breaches. Only the survey's kinds select rules, never the displayed text.
function failures(groups) {
  const boundary = "tasks/code-shape.md: Between systems, absolute for new code";
  const reach = "tasks/test-writing.md: A test reaches a real clock or another process only where it guards it";
  const rules = {
    audit: "tasks/cleaning.md: The audit's reader has a fixed brief and fixed questions",
    function: "tasks/code-shape.md: A function is held to three marks",
    input: "tasks/code-shape.md: Data is checked once, where it enters the program",
    change: "tasks/code-shape.md: A comment says why the code is so, never what changed",
    crossing: boundary, inside: boundary, cycle: boundary, package: boundary, clock: boundary,
    platform: "tasks/code-shape.md: Portable by default",
    screen: "tasks/test-writing.md: A test opens a screen only where the screen is what it guards",
    timed: reach, process: reach,
    "not run": "tasks/test-writing.md: A test that did not run is counted as not run",
  };
  for (const line of groups.flat()) console.error(logged(line));
  const keys = groups.map(group => rules[group.kind]);
  if (keys.every(Boolean)) reportRules(keys);
  return 1;
}

// Warn before reading the configured paths. Their listing may itself fail.
function warnRust() {
  const gap = rustGap();
  if (gap) console.log(ownMend`${opener("warning")}${gap.why}. Mend: review Rust boundaries separately and check any source the parser did not measure`);
  return gap;
}

// A refused current-file read or an initial parser load failure gives no verdict. A later comparison can have other findings.
function readCurrent(config) {
  let now, gap;
  try {
    gap = warnRust();
    now = standing(config);
  } catch (error) {
    if (error instanceof Refused) reportRules([]);
    throw error;
  }
  try {
    const found = survey(now.texts, config, now.tests);
    const rust = found.read.rust;
    if (gap) console.log(`note Rust source paths: ${[...gap.sources].filter(file => !Object.hasOwn(now.texts, file)).length} outside the config. No macro expansion, import or build boundaries, compiler or test execution checked.`);
    if (rust) {
      const missing = [...rust.skipped, ...rust.lost];
      if (missing.some(file => now.texts[file] === null && !now.omitted.has(file))) {
        rust.failure ??= "Rust source unavailable in the checkout or past the file size limit";
      }
      console.log(`note Rust source functions: ${rust.files - missing.length - rust.tests} of ${rust.files} files measured, ${plural(rust.functions, "function")}, ${plural(rust.tests, "test file")} exempt, ${missing.length} unread. Direct #[test] and #[cfg(test)] items exempt.`);
      if (missing.length) console.log("note Rust files without measurements (first 20): " + logged(missing.slice(0, 20).join(", ")));
    }
    return { ...found, gap, omitted: now.omitted };
  } catch (error) {
    const cause = error?.cause;
    if (cause instanceof ParserFailed && cause.kind === "load") reportRules([]);
    throw error;
  }
}

function requireRust(found) {
  if (found.read.rust?.failure) notRun(found.read.rust.failure, `restore readable UTF-8 Rust files and run ${installStep("parser")} before checking again`);
}
const outcome = found => found.gap ? "note Partial Rust coverage" : "ok   nothing new in how the code is put together";

// A project that has not written its config yet: held to the starter kit's own, with the pull request's base as its
// baseline, so that from the sync that brings the check nothing gets worse and nothing that stood before fails.
function unwritten(self, base) {
  const config = parseConfig(readOwn(TEMPLATE, { root: CORE_ROOT }), "the starter kit's config");
  const yet = `the project has not written its config of the shape check yet (${KIT}; core/setup/sync-notes/, "how code is put together")`;
  if (!base) { warnRust(); console.log(`ok   ${yet}, and there is no base to compare with: nothing was held`); return 0; }
  const found = readCurrent(config);
  const current = new Map([...found.entries].map(([id, e]) => [id, e.n]));
  const before = readAt({ standing: () => standingAt(base.name, config) }, config);
  warn(lengthAdvice(found, before, config));
  const news = unclaimed(current, available(before.stood(), found, before.found()), config.marks);
  const fail = byKind([...new Set([...news, ...changedLosses(found, before.standing)])], found, current, config, `; a file of tests is not held to the marks once the project's own config names it under "tests"`);
  if (fail.length) return failures(fail);
  requireRust(found);
  console.log(`${outcome(found)} against ${base.name}, by the starter kit's config: ${yet}`);
  return 0;
}

// The base's config and baseline as the base's own rules place them, so that a pull request that moves either is
// compared with the old one: the config one named on the command line (the workflow's), else the one the base's
// manifest (in the core, its AGENTS.md) names; the baseline where that config names it.
function baseFiles(base, named) {
  const own = where((coreItself() ? null : base.show("core-manifest.md")) ?? andHidden(".", "AGENTS.md", base.show("AGENTS.md"), base.show));
  const at = named !== null && base.show(named) !== null ? named : own; // (a config newly named is compared with the old)
  const config = base.show(at), baseline = config === null ? null : tolerant(() => parseConfig(config, base.name).baseline);
  return { at, config, baseline: baseline === null ? null : base.show(baseline) };
}

// The base as the verdict reads it: its name, its config and baseline as its own rules place them, and its files as
// this config reads them, or (`own`) as another does.
const toldOf = (base, named, config) => base && { name: base.name, ...baseFiles(base, named), standing: () => standingAt(base.name, config), own: other => standingAt(base.name, other) };

// Local advice can use the last commit without treating it as the PR base.
function localBase(config, found) {
  if (!found.long.size) return null;
  const last = tolerant(() => standingAt("HEAD", config));
  return last && readAt({ standing: () => last }, config);
}

// A baseless push normally has the first parent. A local edit has HEAD.
// Use only an unchanged configuration and listing to settle ambiguous old
// ordinals. In a shallow checkout there may be no additional evidence.
function previousSource(config, at, text, found, head = null) {
  const last = head?.standing() ?? tolerant(() => standingAt("HEAD", config));
  if (!last) return null;
  const rev = isDeepStrictEqual(last.texts, found.texts) ? "HEAD^1" : "HEAD";
  const show = file => tolerant(() => git(["show", rev + ":" + file], { maxBuffer: BOUND }));
  if (show(config.baseline) !== text || !tolerant(() => sameConfig(parseConfig(show(at), at), config))) return null;
  if (rev === "HEAD" && head) return head.found();
  const prior = rev === "HEAD" ? last : tolerant(() => standingAt(rev, config));
  return prior && survey(prior.texts, config, prior.tests);
}

function warn(warnings) {
  for (const warning of warnings.slice(0, 20)) console.log(opener("warning") + logged(warning));
  if (warnings.length > 20) console.log(`note ${warnings.length - 20} more changed functions above the advisory length mark`);
}

function check(config, at, self, found, base, named) {
  if (!fs.existsSync(notLinked(config.baseline))) refuse(`there is no baseline at ${config.baseline}`, `write the project's first with node ${self} ${at} --first, and commit it`);
  const baselineText = readOwn(config.baseline, { bound: BOUND });
  const then = toldOf(base, named, config);
  const local = then ? null : localBase(config, found);
  const previous = () => previousSource(config, at, baselineText, found, local);
  const v = verdict({ config, at, self, found, baselineText, base: then, previous });
  const audit = auditRecord(config, then, baselineText, () => {
    const manifest = rulesManifest();
    return { manifest, rules: manifest ?? andHidden(".", "AGENTS.md", manifestText("AGENTS.md"), manifestText) };
  });
  warn(then ? v.warnings : lengthAdvice(found, local, config));
  if (audit.note) console.log(`note ${logged(audit.note)}`);
  if (audit.fail) v.fail.push(Object.assign([audit.fail], { kind: "audit" }));
  for (const note of v.notes) console.log(`note ${logged(note)}`);
  const skipped = unreachedReaders().filter(r => [...found.readers.values()].includes(r));
  // (why, with its mend, as packages.mjs words it: the registry not answering, or what the copy's installer said where it
  // ran for this check and did not install the parser's packages; #719, #1093, point 1)
  const { what: why, mend } = ownParts(notInstalled("web-tree-sitter"));
  if (skipped.length) console.log(ownMend`${opener("warning")}The shape check did not read ${skipped.map(r => `${READERS[r]} (the reader ${r})`).join(", ")}: ${why}, so what it would find there on the parser is reported, never failed${v.kept ? `, and the ${plural(v.kept, "entry", "entries")} its baseline lists there (functions, ${found.read.inputsMissed ? "raw input calls, " : ""}files the grammar cannot read, and all of a file of C# or Python) ${v.kept === 1 ? "is" : "are"} kept as listed, never failed as gone` : ""}; what it reads without the parser is held as ever. Mend: ${mend}`);
  if (!base) console.log("note no base to compare with (set SHAPE_BASE to the branch the work started from), so the baseline was not checked for what joined it, and what the config newly reads is not told from what is new");
  if (v.fail.length) return failures(v.fail);
  console.log(`${outcome(found)}: ${plural(found.read.functions, "function")} and ${plural(found.read.imports, "import")} read, ${plural(v.listed, "old breach", "old breaches")} listed in ${config.baseline}, to be cleaned`);
  return 0;
}

// Whether the project's manifest turns the check off with a reason: it then says so, and why, and where the pull
// request's base did not, that this pull request turns it off, which only the owner does. A `none` with no reason turns
// nothing off, and it says so.
function isOff(named, rest, base) {
  if (named !== null || rest.length) return false; // (a config named, or a write or a suite asked, reads the config)
  const said = offBy(rulesManifest());
  if (said === "") console.log(ownMend`note the manifest's *shape check* row says \`none\` with no reason, which turns nothing off: the check runs. Mend: where the owner turns it off, give the owner's reason after \`none\`; else name the config there, or take the \`none\` out`);
  if (!said) return false;
  if (base && !offBy(coreItself() ? null : base.show("core-manifest.md"))) {
    console.log(`${opener("warning")}this pull request turns the shape check off (the manifest's *shape check* row says \`none\`: ${logged(said)}), which only the owner does; ${base.name} did not, so it runs here and is off from the next pull request on (core/tasks/code-shape.md, "Only the owner turns the shape check off")`);
    return false;
  }
  console.log(`ok   the shape check is off: the manifest's *shape check* row says \`none\`: ${logged(said)} (core/tasks/code-shape.md, "Only the owner turns the shape check off")`);
  return true;
}

// A row that says `none` keeps naming a config of the project's own path after its reason, which the config's other
// readers (the selection, the strength, the mutation) read too: a pull request whose row says `none` and drops the path
// its base names fails, whether or not the check is off by then.
function pathKept(named, base) {
  const manifest = rulesManifest();
  if (named || !base || offBy(manifest) === null || rowNames(manifest) !== null) return;
  const was = baseFiles(base, null).at;
  if (was !== KIT) refuse(`the manifest's *shape check* row says \`none\` and no longer names the config at ${was}, which ${base.name}'s names, so the config's other readers (the selection, the strength, the mutation) would read the starter kit's at ${KIT}`, `keep the path in the row after the reason: | *shape check* | \`none\`: <the owner's reason>; config \`${was}\` |`);
}

// Where no config is named, the manifest places it and may turn the check off: one that stands but was not read is
// refused, never read as none, which would read the starter kit's config in the project's place.
function manifestRefused(named) {
  const { unread } = named || coreItself() ? { unread: null } : manifestRead("core-manifest.md");
  if (unread) throw new Refused(unread);
}

// A repository that tracks both the core's own script and a manifest with a "Core:" line is said, and the check goes on (core-both.mjs, #1843).
function noteBoth() {
  const both = bothSignals();
  if (both) console.log(`note ${both}`);
}

function main(argv) {
  const self = path.relative(process.cwd(), fileURLToPath(import.meta.url)).replace(/\\/gu, "/"); // (as a mend names it)
  const named = argv[0] && !argv[0].startsWith("--") ? argv[0] : null, rest = named ? argv.slice(1) : argv;
  manifestRefused(named);
  noteBoth();
  const base = baseOf();
  pathKept(named, base);
  if (isOff(named, rest, base)) return 0;
  const at = configAt(named, self, base);
  if (at === null) return unwritten(self, base);
  const config = parseConfig(readOwn(at, { bound: BOUND }), at);
  unchecked();
  if (rest[0] === "--suite") return suite(config, at, self, rest.slice(1));
  const command = { "--first": first, "--write": write }[rest[0] ?? ""];
  if (rest.length > 1 || (rest.length && !command)) notRun(`the check does not know ${rest.join(" ")}`, `run node ${self} [<config>] [--first | --write], or --suite <name> with -- <command> or --since <seconds>`);
  const found = readCurrent(config);
  // (a baseline is written only where every reader of a file the project holds could run: one that has no file to read
  // is no reason to refuse, so a project with no file a reader on the parser reads writes its own with the parser's
  // packages not installed)
  const skipped = unreachedReaders().filter(r => [...found.readers.values()].includes(r));
  if (!command) return check(config, at, self, found, base, named);
  requireRust(found);
  if (skipped.length) notRun(`the core's packages are not installed, so ${skipped.map(r => READERS[r]).join(", ")} cannot be read and a baseline written now would leave out what stands there`, `run ${installStep("all")} until it installs them, then run this again`);
  if (command === write && !fs.existsSync(config.baseline)) refuse(`there is no baseline at ${config.baseline}`, `write the project's first with node ${self} ${at} --first, and commit it`);
  return command(config, at, self, new Map([...found.entries].map(([id, e]) => [id, numbersOf(e.n)])), base, found, named);
}

if (guard(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  // (a reader's own failure that says its mend, as the parser's that cannot be loaded, is told as the check's own)
  catch (e) { if (!(e instanceof Refused) && !saysMend(e?.message)) throw e; console.error(`FAIL: ${loggedAlone(e.message)}`); process.exitCode = 1; }
}
