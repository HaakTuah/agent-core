// The pruning of the core's rules (core-changes/holders.md, "Rules are pruned by their numbers"; #303). With every second monthly
// state report (state-report.mjs, beside this file, says when one is due), and in a month whose session runs on a newer
// generation of model than the last pruning's, the session that takes the report runs each staged case (staged.mjs)
// set from the core with the rules the case holds taken out, records the counts the rules' numbers read for the span
// since the last pruning, and adds the list this prints. The list answers, of each rule of the floor, the modules and
// the core's own, its AGENTS.md and core-changes/ (#1202), the three questions of pruning-questions.mjs (beside this
// file; #2407), each from a record: whether it changes what happens (a staged case that failed without it, read by
// --set and --read; a step of a workflow that runs its check and failed on a pull request, read from GitHub's record of
// each failed run's jobs and their steps, and from the workflows' steps as the core's own reader of YAML gives them,
// parse-yaml.mjs; a correction whose line "Rule:" names it), whether it reaches the session when its case comes up (read
// at a start, its file picked by reading.mjs, its check run by a hook of .claude/settings.json or failing on a pull
// request), and what it costs where it lives (its bytes read in the span, its checks' run time, the bugs against its
// check, the review rounds its findings caused). It lists each rule that moves or goes, with the question that decided
// it and its numbers: one that changes nothing, read at a role's start (an AGENTS.md rule is, here; one of core-changes/
// is not), at step 1, to move to a file read on need; one read on need at step 2, to go where nothing changed since it
// moved. Then each that may be made cheaper, read at a start or read on need with a check that costs, by the bugs
// against its check, then the review rounds, its checks' run time and its bytes read, and the count of those that stay.
// One that guards against rare and severe harm, of the floor or with a number marked "; rare harm", is judged by its
// staged case alone; one whose record cannot answer is not judged, and said so. After them, each check (a workflow's
// step) watched for what it costs (check-cost.mjs, beside this file; #692, point 10).
// Ahead of those, the rules holders.mjs (beside this file) counts as having no holder, worst first, a rule read at a
// role's start before one read on need, each with its proposal from UNHELD (#545): "check" or "case" (a check or a
// staged case could hold it, "by" the issue queued to build it), "move" (to a module read on need), "goes", or
// "describes", and beside a case, a move or a removal the form of the rule a check could hold, or why none exists
// (form(), #887); one with none, or a rule that guards against rare and severe harm proposed anything but a holder, is said so, and a
// proposal whose rule now has a holder or no longer stands is named to be taken out.
// A rule fewer than EARLY merged pull requests came under since it joined (read from git: the first commit that wrote
// its lead in bold, and the merges on the first-parent line since; a shallow clone that cannot hold that span fails the
// list, with its mend, #1422) is "too early" and not judged. Beside the list, under "in use", the citations of each rule
// in the span (cited.mjs, beside this file), which say a rule is applied and never that it helps. It removes nothing:
// the session that takes the pruning moves and removes from it in one pull request, listing each, and the owner gets
// that list once it merges. The record is RECORD, written by --read and --record into the pruning in progress (open()),
// which --record ends, and committed in a pull request of its own.
// The core's own repository alone. Git, gh and Node's own modules.
// The parts stand beside this file (#888), each read alone by whoever changes it, and are exported from here: the list in
// pruning-list.mjs (pure functions over the rules, numbers, steps and record), what is read from git, the workflows, the
// holders' list and gh in pruning-read.mjs, the record and when a pruning is due in pruning-record.mjs; this file holds
// the commands.
// Last line: yes
// Done: Refuse invalid holder evidence in the list and --record. Refuse to record a case, move or removal proposal without a checkable form or reason.
//
//   node scripts/pruning.mjs                               the list, from the record's newest pruning
//   node scripts/pruning.mjs --full                        the list with every reason and number, even past one note
//   node scripts/pruning.mjs --due [--model <id>]          whether a pruning is due this month, and why
//   node scripts/pruning.mjs --effect                      the effect of the rules each recorded pruning took out
//                                                          (the evidence page's, evidence.mjs; #1114)
//   node scripts/pruning.mjs --set <case> <dir>            sets the staged case up in <dir>, a new folder under the
//                                                          system's temporary folder, from the core at HEAD with the
//                                                          rules it holds taken out, and prints the brief
//   node scripts/pruning.mjs --read <case> <dir>           once that session has ended: its verdict, written into
//                                                          the pruning in progress
//   node scripts/pruning.mjs --record --repo <owner/name> [--model <id>] [--owner <login>]
//                                                          the counts of the span since the last pruning, read through
//                                                          gh and written into the pruning in progress, which ends it; refused,
//                                                          with its mend, while a proposal for a case, a move or a
//                                                          removal lacks both a form and a reason (#896)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { RETRIED } from "./removal-retries.mjs";
import { readOwn } from "./own-read.mjs";
import { git, holdersAt, joinedCounter, joinedIn, startOf, stepsAt, counts } from "./pruning-read.mjs";
import { checksOf, formsMend, list, readUnheld, stepsOf, without } from "./pruning-list.mjs";
import { EVERY, RECORD, due, effect, open, overlapNote, readRecord, spanOf, writeRecord } from "./pruning-record.mjs";
import { calledOf, checkFiles, hooksOf, removalOf, ruleTexts } from "./pruning-questions.mjs";
import { real } from "./reading.mjs";
import { FILE } from "./holder-form.mjs";
import { ROOT, rules } from "./rules.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

// (what the list, the reader of the host and the record hold, exported from here as before they were split)
export { EARLY, MARKS, rare, unheldLines } from "./pruning-list.mjs";
export { firedOf } from "./pruning-read.mjs";
export { DIRECT, UNHELD, generation, said } from "./pruning-record.mjs";
export { RECORD, EVERY, checksOf, counts, formsMend, due, effect, joinedIn, list, open, readRecord, readUnheld, stepsAt, stepsOf, without };

const fail = msg => { console.error(`FAIL: ${msg}`); process.exitCode = 1; };
// The workflows' steps, or null after the failure that says why they were not read (the YAML package is not installed; #1849).
const stepsRead = () => stepsAt(ROOT).catch(e => (fail(String(e.message)), null));

// The staged case named, with the folder after it, or null where either is missing, said with its mend.
async function caseAndDir(argv, flag) {
  const { caseOf, CASES } = await import("./staged.mjs");
  const c = caseOf(argv[argv.indexOf(flag) + 1]), dir = argv[argv.indexOf(flag) + 2];
  if (!c) return fail(own`no staged case is named ${argv[argv.indexOf(flag) + 1] ?? "(none)"}. Mend: name one of ${CASES.map(x => x.name).join(", ")}`), null;
  if (!dir) return fail(own`${flag} needs the case's folder after its name. Mend: give a new folder under the system's temporary folder`), null;
  return { c, dir: path.resolve(dir) };
}

// The staged seal fingerprints the post-cut commit. Every intended rule must be absent there.
function removed(c, meta) {
  return meta?.case === c.name && typeof meta.commit === "string" && /^[0-9a-f]{40}$/u.test(meta.commit)
    && same(meta.rules, Object.fromEntries(c.holds.map(key => [key, null])));
}

// --set: keep the scope from the uncut clone with the seal, before giving out the brief.
async function setCmd(argv, access) {
  const got = await caseAndDir(argv, "--set");
  if (!got) return;
  const { setCase } = await import("./staged.mjs");
  const { memo, memoOf } = await import("./staged/scratch.mjs");
  const core = fs.mkdtempSync(path.join(os.tmpdir(), "pruning-core-"));
  try {
    // (with no origin, the kit holds the pin to no main: the commit that takes the rules out stands on none)
    gitExec(["clone", "--quiet", "--", ".", core], { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] });
    git(["remote", "remove", "origin"], core);
    const all = rules(core, { agents: true }), cut = without(got.c.holds, all, f => readOwn(path.join(core, f), { root: core }));
    if (cut.missing.length) return fail(own`${got.c.name} holds rules that no longer stand: ${cut.missing.join("; ")}. Mend: bring the case's list of rules up to date in scripts/staged/${got.c.name}.mjs, in a pull request of its own`);
    const removal = removalOf(got.c, ruleTexts(all));
    for (const [f, t] of Object.entries(cut.texts)) fs.writeFileSync(path.join(core, f), t);
    git(["-c", "user.name=pruning", "-c", "user.email=pruning@example.invalid", "-c", "commit.gpgsign=false", "commit", "-q", "-am", `Taken out for the pruning: ${got.c.holds.join("; ")}`], core);
    const brief = setCase(got.c, got.dir, { core, at: git(["rev-parse", "HEAD"], core).trim() }, access);
    const dir = fs.realpathSync(got.dir), meta = memoOf(dir, "meta");
    if (!removal || !removed(got.c, meta)) throw new Error("the case's rule removal could not be verified");
    memo(dir, "meta", { ...meta, removal });
    console.log(brief);
  } catch (e) {
    fail(own`${got.c.name} could not be set without its rules in ${got.dir}: ${String(e.message).split("\n").filter(Boolean).join(" ")}. Mend: give a new folder under the system's temporary folder, from a clone of the core with git on its path`);
  } finally { fs.rmSync(core, { recursive: true, force: true, ...RETRIED }); }
}

// Private setup child only. Neither CLI accepts a switch to change the assignment.
export function setAdviserFixture(dir) {
  return setCmd(["--set", "adviser-remark", dir], "fixture");
}

// --read: the verdict of a case set by --set, into today's pruning.
async function readCmd(argv, get) {
  const got = await caseAndDir(argv, "--read");
  if (!got) return;
  const { memoOf, sealOf, Unreadable } = await import("./staged/scratch.mjs"), { unplaced } = await import("./staged.mjs");
  const dir = fs.existsSync(got.dir) && fs.realpathSync(got.dir);
  if (!dir || !fs.existsSync(path.join(sealOf(dir), "meta.json"))) return fail(own`${got.dir} holds no case set by --set. Mend: give the folder the case was set in`);
  const meta = memoOf(dir, "meta"), current = removalOf(got.c, ruleTexts(rules(ROOT, { agents: true })));
  if (!current || !removed(got.c, meta) || !same(meta.removal, current))
    return fail(own`${got.dir} lacks proof that ${got.c.name} was set with its current rules taken out. Mend: set it with \`node scripts/pruning.mjs --set ${got.c.name} <a new folder>\` and read only a qualified run`);
  let v;
  try { v = got.c.read(dir); } catch (e) { if (!(e instanceof Unreadable)) throw e; v = { pass: false, why: `its repositories could not be read: ${e.message}` }; }
  const record = readRecord(), p = open(record, get("--model"));
  (p.without ??= {})[got.c.name] = { verdict: v.pass ? "pass" : "fail", why: unplaced(v.why), removal: meta.removal };
  writeRecord(record);
  console.log(`${got.c.name}, without its rules: ${v.pass ? "pass" : "fail"}: ${v.why}\nrecorded in ${RECORD}`);
}

// --record: the counts of the span, into today's pruning.
async function recordCmd(get) {
  const repo = get("--repo");
  if (!/^[\w-]+\/[\w.-]+$/u.test(repo ?? "")) return fail(own`--record needs --repo <owner/name>. Mend: name the core's repository, as GitHub spells it`);
  // (a proposal for a case, a move or a removal with neither form nor why none exists keeps the pruning open; #896, part 2)
  const h = real(ROOT, FILE) === "folder" ? await holdersAt(ROOT) : null;
  const forms = formsMend(readUnheld(ROOT).proposals, h?.noChecks);
  if (forms) return fail(forms);
  if (!h) return fail(own`no holder entries could be read. Mend: restore ${FILE}/ as a folder of the checkout itself`);
  if (h.wrong.length) return fail(h.wrong.join("\n"));
  const { ghApi } = await import("./labels.mjs");
  const record = readRecord(), span = spanOf(record);
  let c;
  const steps = await stepsRead();
  if (!steps) return;
  const stepsOfRule = key => checksOf(key, h.named).flatMap(by => stepsOf(by, steps));
  const all = rules(ROOT, { agents: true }), files = checkFiles(all.flatMap(r => checksOf(r.key, h.named)));
  try { c = await counts({ repo, ...span, owner: get("--owner") ?? repo.split("/")[0], gh: ghApi, requireTotals: true, all, files, numbers: h.numbers, stepsOfRule, steps, known: new Set(Object.entries(steps).flatMap(([w, list]) => list.map(x => `${w}#${x.name}`))) }); }
  catch (e) { return fail(own`the counts for ${repo} could not be recorded: ${String(e.message).split("\n")[0]}. Mend: run --record where gh answers for the owner's account once the results are available`); }
  Object.assign(open(record, get("--model")), span, c, { recorded: true });
  writeRecord(record);
  console.log(`the counts from ${span.from} up to but excluding ${span.to} recorded in ${RECORD}`);
  for (const warning of overlapNote(record.prunings)) console.log(warning);
}

async function main(argv) {
  const get = flag => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] ?? null : null; };
  if (argv.includes("--set")) return setCmd(argv);
  if (argv.includes("--read")) return readCmd(argv, get);
  if (argv.includes("--record")) return recordCmd(get);
  if (argv.includes("--effect")) return console.log(effect(readRecord()).join("\n"));
  if (argv.includes("--due")) { const d = due({ month: new Date().toISOString().slice(0, 7), record: readRecord(), model: get("--model") }); return console.log(`${d.due ? "due" : "not due"}: ${d.why}`); }
  const { startRules } = await import("./cited.mjs");
  const { CASES } = await import("./staged.mjs");
  // (the core's AGENTS.md, which every builder here reads at its start, with the floor and the modules)
  const all = rules(ROOT, { agents: true }), starts = new Set([...all.filter(r => r.file === "AGENTS.md").map(r => r.key), ...[...startRules(all).values()].flatMap(x => [...x])]);
  const { counts: heldCounts } = await import("./holders.mjs");
  const steps = await stepsRead();
  if (!steps) return;
  // (what picks each rule file for a task, and the scripts Claude Code's hooks run at the action)
  const { whenOf } = await import("./reading.mjs"), read = f => { try { return readOwn(path.join(ROOT, f), { root: ROOT }); } catch { return ""; } };
  const called = Object.fromEntries([...new Set(all.map(r => r.file))].map(f => [f, calledOf(whenOf(read(f)))]));
  const held = await holdersAt(ROOT), counter = joinedCounter();
  const lines = list({ full: argv.includes("--full"), all, named: held.named, numbers: held.numbers, noChecks: held.noChecks, record: readRecord(), cases: CASES, steps, starts, since: startOf(), toolStarts: new Set(all.filter(r => r.file.startsWith("tools/")).map(r => r.key)), called, hooks: hooksOf(read(".claude/settings.json")), joined: counter.joined,
    none: heldCounts(held).none, ownNone: heldCounts(held.own).none, ...readUnheld() });
  // (a count refused for a shallow clone is no "too early" and no unread rule: the list is not printed, and the failure says why)
  if (counter.gap()) return fail(`the list could not be made: ${counter.gap()}`);
  if (held.wrong.length) return fail(held.wrong.join("\n"));
  console.log(lines.join("\n"));
}

if (started(import.meta.url)) await main(process.argv.slice(2));
