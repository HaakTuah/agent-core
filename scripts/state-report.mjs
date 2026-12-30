// The state report (roles/orchestrator.md, "The scheduled look"; core archive 218): once a month the scheduled look
// (look.mjs, beside this file) opens it, in the core and in every project that takes it. It reports and asks nothing
// (floor rule 14): led by the five outcomes and what the work cost (outcomes.mjs, beside this file; #302), each measure that keeps a baseline against the last report, in the core the rules of the floor and
// the modules by what holds them, and in a project its own rules (#662), those with none listed (holders.mjs, beside this file), whether the rules' pruning is
// due (pruning.mjs, beside this file; #303), which rules each role cited in
// the month before (cited.mjs, beside this file), what the look keeps open past a week, the open bugs and their age (bug-age.mjs, beside this file; #2222), and the step that files a check
// for each rule the reviews found twice or each finding a reviewer named a missing check on one (#1120) and the step that adds the rounds of review the pull requests took (#477), both
// read by review-record.mjs, the step that adds the merge line's measure (merge-line.mjs, beside this file; #702), beside it the wait from ready to merge (merge-wait.mjs, beside this file; #2217), which GitHub's job reads, and in the core the step that writes the evidence page again (evidence.mjs, beside this file; #1114). In a project it ends with its counts for the core,
// counts and conclusions only: the commit its copy holds and how far behind the core's main that is, the steps of a
// release not done, and of the pull requests merged the month before, the path groups and any supplied
// task purposes (core-cost.mjs). Use --projects only to report permitted, voluntarily shared existing counts:
// the repositories the account gh answers for can reach that hold a manifest naming this core, as the owner's or a
// collaborator's (an organisation's that is neither is not read), and any other whose manifest's row *shares its
// counts* says `yes`, each with the counts from its own newest state report, the rules its roles cited among them; a project of another owner, and a private
// one, is never named, nor is anything of its code or its discussions carried over (core archive 218). It reads only.
// gh, git and Node's own modules.
// Last line: yes
// Done: keep confirmed archives visible and read-only, and refuse an unread status.
//
//   node scripts/state-report.mjs --projects                 in the core, where gh answers for the owner's account
//   node scripts/state-report.mjs --projects --repo o/n ...  the same, of the repositories named alone (where gh may
//                                                            not list the account's, as in a cloud session)
import path from "node:path";
import { HEADING as CITED, citedFrom, mergeWindow } from "./cited.mjs";
import { CORE } from "./core-address.mjs";
import { classify, coreShare, fileGroup, purposeNote, taskCounts, taskReader } from "./core-cost.mjs";
import { HEADING as OUTCOMES, outcomesFrom } from "./outcomes.mjs";
import { pinOf } from "./core-moved.mjs";
import { baselineReading, configOf, named, reading, rulesOf } from "./dose.mjs";
import { unreachedReaders } from "./shape-readers.mjs";
import { notInstalled } from "./packages.mjs";
import { baselineOf } from "./strength.mjs";
import { ghApi, pagesOf } from "./labels.mjs";
import { FILES_MOST } from "./look-order.mjs";
import { counts as holderCounts, heldThere, ownHolders, report as holdersReport, shareLine } from "./holders.mjs";
import { said as pruningSaid } from "./pruning.mjs";
import { readNothing } from "./read-nothing.mjs";
import { tasks as readTasks, total as readTotal, tree as readTree } from "./read-total.mjs";
import { leftOut } from "./reading.mjs";
import { readHere, ruleFiles } from "./rule-files.mjs";
import { ROOT, rules } from "./rules.mjs";
import { started } from "./started.mjs";
import { billedLine, line as waitLine, measure as measureWait, selfHosted } from "./wait.mjs";
import { parseBounded } from "./guards.mjs";
import { archived, ownWhole } from "./own-repo.mjs";
import { configSlotCell, slotChoice } from "./manifest-rows.mjs";
import { readOwn } from "./own-read.mjs";
import { unreadWhy } from "./mend.mjs";
import { own as ownMend } from "./own-mend.mjs";

export const TITLE = "State report";
export const COUNTS = "Counts for the core";
export const SHARES = { test: manifest => slotChoice(manifest, "shares its counts") === "yes" };
export const monthOf = iso => String(iso).slice(0, 7);
// The month before a month ("2026-11" gives "2026-10").
export const before = month => { const [y, m] = month.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; };

// The copies check's baseline, as the manifest's *copies check* row names its config: { at, count }, the count of old
// copies (windows) it lists; null where the project keeps none.
export function copies(root, manifest) {
  const cell = configSlotCell(manifest, "copies check");
  const config = /^.*`([^`]+\.json)`/u.exec(cell ?? "")?.[1];
  if (!config) return null;
  try {
    const at = JSON.parse(readOwn(path.join(root, config), { root })).baseline;
    const windows = JSON.parse(readOwn(path.join(root, at), { root })).windows ?? {};
    return { at, count: Object.keys(windows).length };
  } catch { return null; }
}

// Only a measured state needs the survey. A failed survey leaves both baseline counts and the dose named in the rules.
export function shape(root, manifest) {
  let rules, source;
  try {
    rules = rulesOf(manifest, root).rules;
    source = baselineReading(rules, root);
  } catch { return null; }
  if (!source) return null;
  const counts = { at: source.config.baseline, count: source.baseline.listed.size, strength: strength(root, source.config) };
  const unread = error => ({ ...counts, state: named(rules), why: unreadWhy(error) });
  try {
    const { state, found } = reading(rules, root, source);
    // A copy can skip a reader after an install failure instead of throwing.
    if (unreachedReaders().some(r => [...found.readers.values()].includes(r))) {
      return unread(notInstalled("web-tree-sitter"));
    }
    return { ...counts, state };
  }
  catch (e) { return unread(e); }
}

// The tests' strength baseline, beside the shape check's (strength.mjs): { at, count }, the faults no test catches it
// lists; null where it stands nowhere or cannot be read.
function strength(root, config) {
  const at = baselineOf(config);
  try { return { at, count: Object.values(JSON.parse(readOwn(path.join(root, at), { root })).listed).reduce((n, e) => n + (e.count ?? 0), 0) }; } catch { return null; }
}

// What a push waits on (wait.mjs), against the shape check's mark "wait", and the minutes GitHub bills a pull request,
// read through gh: the report's two lines, which say "not read", and why, where GitHub did not answer.
export function pushWait(repo, root, manifest, gh) {
  let mark, why; // (mark undefined: the config gives none; null: it could not be read, and why)
  try { mark = configOf(rulesOf(manifest, root).rules, root)?.config.wait; } catch (e) { mark = null; why = unreadWhy(e); }
  try { const m = measureWait({ repo, mark, why, ...(gh ? { gh } : {}) }); return `${waitLine(m)}\n${billedLine(m, selfHosted(root))}`; }
  catch {
    const why = "GitHub did not answer for the pull requests' checks: the look's job needs `pull-requests: read` and `checks: read`";
    return `- what a push waits on: not read (${why}).\n- billed minutes a pull request: not read (${why}).`;
  }
}

// The survey's reason is already one line. Quote it as a code span so file names and other values cannot become markup.
function surveyNote(reason) {
  const ticks = (reason.match(/`+/gu) ?? []).reduce((longest, run) => Math.max(longest, run.length), 0);
  const fence = "`".repeat(ticks + 1);
  return `${fence} ${reason} ${fence}`;
}

// The lines of the measures against their baselines: each with its count at the last report, where that report gave it.
function measured({ core, measures, shape: shaped, previous, wait = null }) {
  const was = (name, count) => { const then = previous ? new RegExp(`^- ${name}: (\\d+)`, "m").exec(previous)?.[1] : undefined; return then === undefined ? "" : `, ${then} at the last report`; };
  const lines = [];
  if (measures) lines.push(`- copies: ${measures.count} old copies in its baseline (\`${measures.at}\`)${was("copies")}.`);
  if (shaped) {
    let state = shaped.state === null ? "state not read" : `the codebase is ${shaped.state}`;
    if (shaped.why) {
      if (shaped.state !== null) state += ", as named in the project's rules; code survey not read";
      state += ` (${surveyNote(shaped.why)})`;
    }
    lines.push(`- how the code is put together: ${shaped.count} old breaches in its baseline (\`${shaped.at}\`)${was("how the code is put together")}; ${state}.`);
  }
  if (shaped?.strength) lines.push(`- how strong the tests are: ${shaped.strength.count} faults no test catches in its baseline (\`${shaped.strength.at}\`)${was("how strong the tests are")}.`);
  if (wait) lines.push(wait);
  if (lines.length) return lines;
  return [core ? "- None: in the core's own repository no baseline may stand." : "- None: no measure keeps a baseline here yet."];
}

// File and branch evidence, independent of the supplied purpose.
export function share(pulls, rules) {
  const by = { sync: 0, upkeep: 0, update: 0, own: 0 };
  for (const { branch, files, ours } of pulls) {
    const group = files ? fileGroup(classify(branch, files, rules, ours), files, rules) : "unread";
    by[group] = (by[group] ?? 0) + 1;
  }
  return { all: pulls.length, ...by };
}

function taskLine(month, all, t) {
  return `merged in ${month}: ${all}, core share by supplied task ${coreShare(t, all)} (sync ${t.sync}, upkeep ${t.upkeep}, update ${t.update}, product ${t.product}, mixed ${t.mixed}, unknown ${t.unknown})`;
}

function mergeCounts(month, m) {
  if (!m) return [`- merged in ${month}: not read (the merge list could not be read).`];
  const tasks = m.tasks ?? { ...taskCounts(), unknown: m.all };
  return [`- ${taskLine(month, m.all, tasks)}.`, `- ${purposeNote}.`,
    `- changes in ${month}: copy ${m.sync}, rules ${m.upkeep}, other ${m.own}, mixed paths ${m.mixed ?? 0}, empty ${m.empty ?? 0}, unread ${m.unread ?? 0}, bot ${m.update}.`];
}

// The rules of the floor and the modules by what holds them, as holders.mjs reads them now; null where it cannot.
const heldNow = () => { try { return holdersReport(); } catch { return null; } };
// The total read (read-total.mjs, beside this file; #469), in KB, as it stands now; null where it cannot be read.
const totalNow = () => { try { return Math.round(readTotal(readTree(), readTasks()).sum / 1024); } catch { return null; } };
// The total read's lines: now, and the last report's beside it.
const TOTAL = "The total read";
function totalRead(now, previous) {
  const last = /^- Now: (\d+) KB\b/mu.exec(String(previous ?? "").split(`**${TOTAL}**`)[1] ?? "")?.[1];
  return [`**${TOTAL}**`, now === null ? "- Not read: `scripts/read-total.mjs` could not read it." : `- Now: ${now} KB, each role's start, each kind of task and the last 30 merged pull requests read by their builders and reviewers, each file opened counted as a KB (\`scripts/read-total.mjs\`).`,
    `- The last report's: ${last === undefined ? "none" : `${last} KB`}.`];
}

// What is overdue, and the open bugs' line below it where bug-age.mjs gave one.
const overdueLines = (overdue, bugs) => ["**What is overdue**",
  ...(overdue.length ? overdue.map(o => `- #${o.number} ${o.title}: open since ${o.since.slice(0, 10)}.`) : ["- Nothing: no task the look keeps has stood open past a week."]),
  ...(bugs ? ["", "**The open bugs**", bugs] : [])];

// The report's text. `core`: whether this is the core's own repository; `previous`: the last report's text, or null;
// `overdue`: [{ number, title, since }]; `counts` (a project): { pin, behind, steps, merged, held } as readCounts gives them;
// `holders`: the lines holders.mjs gives, in the core the rules of the floor and the modules by what holds them, read
// here where left out, and in a project its own rules (--own; #662), and null where they could not be read; `cited`: the lines cited.mjs gives for the month before,
// null where they were not counted; `outcomes`: the lines outcomes-read.mjs gives for the month before, which the report
// leads with (#302), null where they were not read; `pruning` (the core): the lines pruning.mjs gives for `month`;
// `read` (the core): the total read in KB, null where it could not be read; `ready` and `bugs`: the lines merge-wait.mjs
// and bug-age.mjs give, each left out where null.
export function body({ core, month, measures, shape: shaped = null, wait = null, ready = null, bugs = null, previous, overdue, counts = null, holders = core ? heldNow() : null, cited = null, outcomes = null, pruning = core ? pruningSaid({ month }) : null, read = core ? totalNow() : null, scripts }) {
  const lines = [
    `The state of ${core ? "the core" : "this project"} for ${month}, as the scheduled look reads it on its first run of the month (\`${scripts}/state-report.mjs\`). It reports and asks nothing: whatever is due already has its task. A session that reads it files as a task anything it shows that has none, and closes it.`,
    "",
    `**${OUTCOMES} in ${before(month)}**`,
    ...(outcomes ?? [`- Not read: \`${scripts}/outcomes-read.mjs\` was not run for ${before(month)}.`]),
    "",
    "**The measures against their baselines**",
    ...measured({ core, measures, shape: shaped, previous, wait }),
    "",
    "**The rules, by what holds them**",
    ...(holders ?? [core ? "- Not read: `scripts/holders.mjs` could not read them, so the report leaves them out rather than guess."
      : `- Not read: \`${scripts}/holders.mjs --own\` could not read this project's own rules, so the report leaves them out rather than guess.`]),
    ...(pruning ? ["", "**The pruning of the rules**", ...pruning] : []),
    ...(core ? ["", ...totalRead(read, previous)] : []),
    "",
    `**${CITED}**`,
    ...(cited ?? [`- Not counted: \`${scripts}/cited.mjs\` was not run for ${before(month)}.`]),
    "",
    ...overdueLines(overdue, bugs),
  ];
  if (core) lines.push("", `**Changes to the floor and the review guidelines merged in ${before(month)}, and whether each quoted the owner's yes**`,
    `- Not read by GitHub's job. The session that takes this report adds, as a note, what \`node scripts/meaning-kept.mjs --month ${before(month)}\` prints, so the owner can look them over (#886, point 2).`);
  if (core) lines.push("", "**The projects that take the core**",
    "- Not read by GitHub's job, whose token reaches this repository alone. Use only permitted, voluntarily supplied existing counts and conclusions. Report gaps without asking a project to do work.",
    "", "**The security-review status against the host's record**",
    "- Not read by GitHub's job, whose token may not read the collaborators. A session where gh answers for the owner's account runs `node scripts/security-review-record.mjs`, commits what it records in a pull request of its own, and files each difference it prints as a bug (#626).",
    "", "**The evidence page**",
    "- Not written by GitHub's job, whose token may not read what its scripts read. A session where gh answers for the owner's account, in a full clone, runs `node scripts/evidence.mjs --write` and commits `EVIDENCE.md` in a pull request of its own (#1114).");
  lines.push("", "**What the reviews found twice**",
    "- Even if no findings repeat, the orchestrator looks for missed faults and for rules or checks that reward worse work.",
    `- Not read by GitHub's job. The session that takes this report runs \`node ${scripts}/review-record.mjs --since ${before(month)}-01\` and, for each rule it lists under "Found twice", each finding it lists under "Named a missing check on a rule that stands" (#1120) and each it lists as named "by a posted review, so filed as an idea" that no open issue takes, files an issue as \`${scripts.replace(/scripts$/u, "tasks")}/review-record.md\`, "A finding seen twice becomes a check", says.`,
    "", "**The rounds of review**",
    `- Not read by GitHub's job. The same session adds, as a note, the last two lines that run printed under "Rounds of review": the median over the last 30 merged pull requests beside the last report's, and the five that took the most rounds.`,
    ...mergeLine(scripts, ready));
  if (counts) lines.push("", `**${COUNTS}**`,
    `- copy: ${counts.pin ?? "not read"}${counts.behind === null ? "" : `, ${counts.behind} commits behind the core's main`}.`,
    `- steps not done: ${counts.steps ?? "not read"}.`,
    ...mergeCounts(before(month), counts.merged),
    heldLine(counts.held));
  return lines.join("\n");
}

// Git's --no-renames counts both paths. A missing side cannot establish the file group.
function changedFiles(repo, pull, gh) {
  try {
    let count = 0;
    const files = pagesOf(`repos/${repo}/pulls/${pull.number}/files`, gh, f => {
      if (++count >= FILES_MOST) throw new Error("possibly truncated file list");
      const renamed = f.status === "renamed" || (f.status === undefined && f.previous_filename !== undefined);
      return renamed ? [f.previous_filename, f.filename] : [f.filename];
    }).flat();
    if (pull.changed_files !== undefined && pull.changed_files !== count) return null;
    return files.every(f => typeof f === "string" && f.length && f.length <= 4096) ? files : null;
  } catch { return null; }
}

// `tasks` accepts the same optional private JSON text as core-cost --tasks. The scheduled
// look supplies none. The merge list and file evidence are still useful without it.
export function readCounts({ repo, manifest, month, steps, gh = ghApi, tasks = undefined }) {
  const purposeOf = taskReader(repo, tasks);
  const pin = pinOf(manifest ?? "");
  let behind = null, merged = null, range;
  try { if (pin) behind = Number(gh(`repos/${CORE}/compare/${pin}...main`, "--jq", ".ahead_by").trim()); } catch { /* (not read) */ }
  if (!Number.isFinite(behind)) behind = null;
  try { range = mergeWindow(repo, `${before(month)}-01T00:00:00Z`, `${month}-01T00:00:00Z`, gh); } catch { /* (not read) */ }
  // A closed PR can contradict an issue origin even if it never merged.
  if (tasks !== undefined && range) for (const number of range.numbers) purposeOf({ number });
  if (range?.complete) try {
    const seen = new Set();
    const pulls = range.pulls.map(p => {
      if (!Number.isSafeInteger(p.number) || p.number < 1 || seen.has(p.number)) throw new Error("invalid or repeated pull request number");
      seen.add(p.number);
      return { number: p.number, sha: p.merge_commit_sha, files: changedFiles(repo, p, gh),
        branch: p.head?.ref ?? "", ours: p.head?.repo?.full_name?.toLowerCase() === repo.toLowerCase() };
    });
    merged = { ...share(pulls, ruleFiles(undefined, undefined, { tools: true })), tasks: taskCounts(pulls, purposeOf) };
  } catch { /* (not read) */ }
  return { pin, behind, steps, merged, held: heldHere(manifest) };
}

// The share's line, or that it was not read.
const heldLine = held => (held ? shareLine(held.own, held.there) : "- rules held by a check: not read.");

// Of the project's rules, those a check holds whole (#459, point 3): its own, by its list (holders.mjs --own), and the
// core's it takes, none counted whose every check read nothing here (read-nothing.mjs; the licence check, which reads part, is no such check); null where they cannot be read.
export function heldHere(manifest) {
  try {
    const nothing = readNothing(process.cwd(), manifest ?? "", readHere).filter(n => !n.partial).map(n => n.script);
    return { own: holderCounts(ownHolders(process.cwd())), there: heldThere(ROOT, nothing, leftOut(manifest ?? "")) };
  } catch { return null; }
}

// The merge line's section: the measure a session adds by hand, then the wait from ready to merge where the look read it.
function mergeLine(scripts, ready) {
  const out = ["", "**The merge line**",
    `- Not read by GitHub's job, whose token may not read the runs. The same session adds, as a note, the line \`node ${scripts}/merge-line.mjs --repo <this repository> --measure\` prints, the pushes whose checks ran for each merged pull request and the minutes from its turn to its merge, beside the last report's (#702).`];
  if (ready) out.push(ready);
  return out;
}

// What a push waits on and the minutes GitHub bills a pull request (wait.mjs), from a state report's measures, above its
// counts: their numbers alone, each read by a whole-line form.
function waitsFrom(text) {
  const out = [];
  for (const line of String(text ?? "").split(/\r?\n/)) {
    let m;
    if ((m = /^- what a push waits on: (\d{1,6}\.\d) min, the median of the last (\d{1,3}) merged pull requests' checks[,;]/.exec(line))) out.push(`a push waits ${m[1]} min (median of ${m[2]})`);
    else if ((m = /^- billed minutes a pull request: (\d{1,9}), the median of the last (\d{1,3}) merged pull requests' last push,/.exec(line))) out.push(`billed minutes a pull request: ${m[1]} (median of ${m[2]})`);
  }
  return out;
}

// A project's counts for the core, from its state report's text, as one line: each count of its own heading read by a
// whole-line form that holds numbers and fixed words alone, and written anew from what it holds, so no other text of
// the project's reaches the core's report, then, read so from its measures, what a push waits on and the minutes GitHub
// bills a pull request (wait.mjs), and after them the rules its roles cited (cited.mjs's citedFrom, which lets
// through the core's own rule names alone, `known`), and, of a public project (`open`), its outcomes (outcomes.mjs's
// outcomesFrom, which lets through its own measures' names and words alone); null where none is in its form. The commit its copy holds is kept
// only where `named` (the owner's public project).
// (each count's whole-line form, and what is written anew from it; `named`, whether the copy's commit is kept)
function suppliedTasks(m) {
  const [all, sync, upkeep, update, product, mixed, unknown] = m.slice(2).map(Number);
  const line = taskLine(m[1], all, { sync, upkeep, update, product, mixed, unknown });
  return all === sync + upkeep + update + product + mixed + unknown && m[0] === `- ${line}.` ? `${line}. ${purposeNote}` : null;
}
function historicalPaths(m) {
  const [sync, upkeep, update, own] = m.slice(4).map(Number), all = Number(m[2]);
  if (sync + upkeep + update + own !== all || m[3] !== coreShare({ sync, upkeep }, all)) return null;
  return `merged in ${m[1]}: ${all}, the core's share ${m[3]} (sync ${sync}, upkeep ${upkeep}, update ${update}, own ${own}) [historical path estimate, task purpose unknown]`;
}
/** @type {[RegExp, (match: RegExpExecArray, named: boolean) => string | null, ("merged" | "changes")?][]} */
const COUNT_FORMS = [
  [/^- copy: ([0-9a-f]{40}|not read)(?:, (\d{1,9}) commits behind the core's main)?\.$/, (m, named) => `copy${named && m[1] !== "not read" ? ` ${m[1]}` : ""}${m[2] ? ` ${m[2]} commits behind the core's main` : m[1] === "not read" ? " not read" : ""}`],
  [/^- steps not done: (\d{1,6}|not read)\.$/, m => `steps not done: ${m[1]}`],
  [/^- merged in (\d{4}-\d\d): (\d{1,6}), core share by supplied task (?:\d{1,3}%|none merged|unknown) \(sync (\d{1,6}), upkeep (\d{1,6}), update (\d{1,6}), product (\d{1,6}), mixed (\d{1,6}), unknown (\d{1,6})\)\.$/u, suppliedTasks, "merged"],
  [/^- changes in (\d{4}-\d\d): copy (\d{1,6}), rules (\d{1,6}), other (\d{1,6}), mixed paths (\d{1,6}), empty (\d{1,6}), unread (\d{1,6}), bot (\d{1,6})\.$/u,
    m => `changes in ${m[1]}: copy ${m[2]}, rules ${m[3]}, other ${m[4]}, mixed paths ${m[5]}, empty ${m[6]}, unread ${m[7]}, bot ${m[8]}`, "changes"],
  [/^- merged in (\d{4}-\d\d): (\d{1,6}), the core's share (\d{1,3}%|none merged) \(sync (\d{1,6}), upkeep (\d{1,6}), update (\d{1,6}), own (\d{1,6})\)\.$/,
    historicalPaths, "merged"],
  [/^- merged in (\d{4}-\d\d): not read /, m => `merged in ${m[1]}: not read`, "merged"],
  [/^- rules held by a check: the project's own (\d{1,6}) of (\d{1,6}), the core's (\d{1,6}) of (\d{1,6})\.$/, m => `rules held by a check: its own ${m[1]} of ${m[2]}, the core's ${m[3]} of ${m[4]}`],
  [/^- rules held by a check: not read\.$/, () => "rules held by a check: not read"],
];
// Keep the two accounts of the same merges together, even when their lines arrive apart.
function countLines(part, named) {
  const out = [], months = new Map();
  for (const line of part.split(/\r?\n/)) for (const [form, write, kind] of COUNT_FORMS) {
    const m = form.exec(line);
    if (!m) continue;
    const said = write(m, named);
    if (!kind) { out.push(said); break; }
    const month = m[1], total = kind === "merged" ? m[2] && Number(m[2]) : m.slice(2).reduce((sum, n) => sum + Number(n), 0);
    if (!months.has(month)) months.set(month, { at: out.length, total });
    const row = months.get(month);
    if (!said || row.total !== total || (row[kind] && row[kind] !== said)) row.conflict = true;
    row[kind] = said;
    out[row.at] = row.conflict ? `merged in ${month}: not read` : [row.merged, row.changes].filter(Boolean).join("; ");
    break;
  }
  return out;
}
export function countsFrom(text, named, known = new Set(rules().map(r => r.key)), open = named) {
  const parts = String(text ?? "").split(`**${COUNTS}**`, 3);
  const out = parts.length === 2 ? countLines(parts[1], named) : [];
  out.push(...waitsFrom(text));
  const cited = citedFrom(text, known);
  if (cited) out.push(cited);
  const outcomes = open ? outcomesFrom(text) : null; // (a private project's outcomes are not carried: #450's security review)
  if (outcomes) out.push(outcomes);
  return out.length ? out.join("; ") : null;
}

// How a project is shown in the core's public report: by name only the owner's own public project.
export const shownAs = (name, own, isPrivate) => (own && !isPrivate ? `\`${name}\`` : own ? "a private project of the owner's" : "a project of another owner");

// The state report a project's look wrote: the newest issue titled "State report, YYYY-MM" opened by GitHub's job or by
// the project owner's account, never another's.
export const reportOf = (issues, owner) => [...issues].filter(i => /^State report, \d{4}-\d\d$/.test(i.title) && !i.pull_request
  && ["github-actions[bot]", String(owner).toLowerCase()].includes(String(i.user?.login ?? "").toLowerCase())).sort((a, b) => b.title.localeCompare(a.title))[0] ?? null;

// Whether the account is a collaborator of a repository.
const collaboratorOf = (gh, account, name) => { try { gh(`repos/${name}/collaborators/${account}`); return true; } catch { return false; } };

// Whether the account owns `r` all the way back (scripts/own-repo.mjs), its own answer read through gh where a list's
// says too little; a failure to read throws, never read as own or not.
function ownedWhole(gh, account, r, name = undefined) {
  const own = ownWhole(account, r, repo => parseBounded(gh(`repos/${repo}`)), name);
  if (own === null) throw new Error(`gh gave no answer for ${r.full_name} that says whose it is`);
  return own;
}

// The repositories to read, as { private, owner, own, shared, archived } by full name: the ones named, or all the account
// reaches; `own` where the account owns it all the way back (ownedWhole).
function reached(gh, account, named) {
  const found = new Map();
  // (a named repository counts as given access where it is private and readable, or the account is its collaborator,
  // read-only too, as GitHub answers; else, a public one of another owner, only by its row)
  if (named.length) for (const name of named) {
    const r = parseBounded(gh(`repos/${name}`)), theirs = String(r.owner?.login).toLowerCase() !== account.toLowerCase();
    found.set(r.full_name, { private: r.private, archived: r.archived, owner: r.owner?.login, own: ownedWhole(gh, account, r, name), shared: theirs && !r.private && !r.permissions?.push && !collaboratorOf(gh, account, r.full_name) });
  }
  else for (const r of pagesOf("user/repos?affiliation=owner,collaborator", gh)) found.set(r.full_name, { private: r.private, archived: r.archived, owner: r.owner?.login, own: ownedWhole(gh, account, r), shared: false });
  return found;
}

// The projects whose manifests say they share their counts, added to `found`.
function addSharing(gh, found) {
  try {
    const hits = JSON.parse(gh("-X", "GET", "search/code", "-f", 'q="shares its counts" filename:core-manifest.md'));
    for (const h of hits.items ?? []) if (!found.has(h.repository.full_name)) found.set(h.repository.full_name, { private: h.repository.private, owner: h.repository.owner?.login, shared: true });
  } catch { console.log("- (GitHub's code search gave no answer: projects that share their counts without giving access are not listed this time.)"); }
}

// A project's counts, as its row says them, from its newest state report.
function countsOf(gh, name, r, own) {
  let counts = "its existing counts could not be read here";
  try {
    const report = reportOf(pagesOf(`repos/${name}/issues?state=all&labels=by%3Alook`, gh), r.owner);
    const read = report && countsFrom(report.body, own && !r.private, undefined, !r.private);
    if (read) counts = `from its report of ${report.title.slice(-7)}: ${read}`;
    else if (!report) counts = "it has no state report yet";
  } catch { /* (the default above) */ }
  return counts;
}

// A project's row, or null where it is the core, has no readable manifest that pins one, or does not share its counts.
// Only GitHub's answer that the manifest is not there (404) reads as "not a project"; any other failure (an outage, no
// sign-in) throws, so that a reading that could not be taken is never taken for none (#1112).
export function rowOf(gh, account, name, r) {
  if (!takesCore(gh, name, r)) return null;
  const own = r.own === true;
  const shown = shownAs(name, own, r.private);
  const status = own && archived(r) ? "Archived (read-only): " : "";
  return `- ${status}${shown}: ${countsOf(gh, name, r, own)}.`;
}

// Whether a repository found is a project of the core: not the core, its manifest pins a copy, and, where it was found
// by its row alone, the row says it shares its counts; a failure but 404 throws (rowOf, above).
function takesCore(gh, name, r) {
  if (name.toLowerCase() === CORE.toLowerCase()) return false;
  let manifest;
  try { manifest = Buffer.from(parseBounded(gh(`repos/${name}/contents/core-manifest.md`)).content ?? "", "base64").toString("utf8"); } catch (e) { if (/\(HTTP 404\)\s*$/.test(String(e?.message).trim())) return false; throw e; }
  return manifest.length <= (1 << 20) && Boolean(pinOf(manifest)) && (!r.shared || SHARES.test(manifest));
}

// --projects: each project the account reaches, with its kind and the counts from its own newest state report.
export function projects(named, gh = ghApi) {
  const account = gh("user", "--jq", ".login").trim();
  const found = reached(gh, account, named);
  if (!found.size) throw new Error("GitHub listed no repository");
  if (!named.length) addSharing(gh, found);
  const rows = [];
  for (const [name, r] of found) {
    const row = rowOf(gh, account, name, r);
    if (row) rows.push(row);
  }
  console.log([`**The projects that take the core** (read ${new Date().toISOString().slice(0, 10)} by \`node scripts/state-report.mjs --projects\`, counts and conclusions only)`, ...(rows.length ? rows : ["- None found."])].join("\n"));
}

if (started(import.meta.url)) {
  const [what, ...rest] = process.argv.slice(2);
  const named = rest.filter((a, i) => rest[i - 1] === "--repo");
  if (what !== "--projects" || rest.some((a, i) => a !== "--repo" && rest[i - 1] !== "--repo") || !named.every(n => /^[\w-]+\/[\w.-]+$/.test(n) && !/\/\.+$/.test(n))) {
    console.error("FAIL: it takes --projects, and --repo owner/name for each repository to read in place of the account's (the look writes the monthly report itself)");
    process.exitCode = 1;
  } else try { projects(named); } catch { console.error(ownMend`FAIL: gh gave no answer, or none that could be read, for the account, a repository named or a manifest, so no project was read (not none found). Mend: run it again where gh answers for the owner's account, or name the repositories it can reach by --repo`); process.exitCode = 1; }
}
