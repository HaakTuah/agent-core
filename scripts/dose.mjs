// The dose (tasks/cleaning.md, "The state of a codebase sets the dose"; core archive 226; #246): the state a
// codebase is in, read from the shape check's baseline (shape.mjs, beside this file), and what that state makes due.
// The state is the share of what the check reads, its functions and its imports, that the baseline lists: in debt
// past DEBT, in standard at STANDARD or under, paying down between; a project's owner may name it instead, in one
// line of the manifest (its *dose* row: `in debt`, `paying down` or `in standard`, in backticks). Two things follow
// it, each an issue the scheduled look keeps (look.mjs, DUE) and a task an agent takes alone:
//   - cleaning, while the state is not in standard: the files to clean worst first, which is where change meets
//     tangle (listed entries times (changes + 1)), with the share of the work
//     the state gives the cleaning lane and the share it got: of the changes that reached the branch in the last DAYS
//     days, those that lowered the baseline on the measures still held;
//   - an audit by a reader: in debt after each cleaning batch (the baseline BATCH smaller than at the last audit),
//     and DAYS after the last at the latest, in debt and paying down; in standard only once what the check reads has
//     moved by MOVED since. Where, in debt, an audit comes due by its days and the baseline is no smaller than at
//     the last, the issue is the owner's to see (`owner`), and nothing fails.
// The numbers are first guesses, which use tunes. It reads, and with --audited writes the day and the counts of an
// audit into the baseline; it fails nothing but a run it cannot make, a shallow clone that cannot hold the history the
// cleaning's counts read among them (shallow.mjs; #1422: the look leaves that task as it stands, unread, with the mend).
// git and Node's own modules.
//
//   node core/scripts/dose.mjs             from a project's root: the state, the shares, what to clean first, and
//                                          whether an audit is due (in the core: node scripts/dose.mjs)
//   node core/scripts/dose.mjs --audited   record that the audit was made today: the session that takes the audit's
//                                          task runs it in the pull request that holds the audit's report
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { objectAt, originalBlob } from "./git-objects.mjs";
import { auditOf } from "./audit-record.mjs";
export { auditOf };
import path from "node:path";
import { fileOf, notLinked, parseBaseline, parseConfig, standing, survey, where } from "./shape.mjs";
import { bothSignals } from "./core-both.mjs";
import { coreItself, manifestRead, manifestText } from "./core-path.mjs";
import { andHidden } from "./hidden.mjs";
import { started } from "./started.mjs";
import { SAFE, guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { parseBounded } from "./guards.mjs";
import { MIB, readOwn } from "./own-read.mjs";
import { dayOf, isShallow, shallowGap } from "./shallow.mjs";
import { saysMend } from "./mend.mjs";
import { own, ownParts } from "./own-mend.mjs";
guardProcess();

export const STATES = ["in debt", "paying down", "in standard"];
export const DEBT = 0.05, STANDARD = 0.005, DAYS = 30, BATCH = 0.1, MOVED = 0.25;
export const SHARE = { "in debt": "most of the work", "paying down": "a quarter of the work", "in standard": "none beyond what the check holds" };
export const TITLES = { cleaning: "Cleaning due: how the code is put together", audit: "An audit of how the code is put together is due" };
const FIRST = 10; // how many files the list of what to clean first names
const HISTORY = 500; // the existing window for changes and the first-parent window for audit recovery

// The state a project's rules name for it (the manifest's *dose* row, or a line of the core's AGENTS.md), or null.
export const named = rules => STATES.find(s => new RegExp(`^.*\\*dose\\*.*\`${s}\`.*$`, "mu").test(String(rules ?? ""))) ?? null;

// The state: the one named, else read from the share of what the check reads that the baseline lists.
export function stateOf({ listed, read }, name = null) {
  if (name) return name;
  const share = read > 0 ? listed / read : 0;
  if (share > DEBT) return "in debt";
  return share > STANDARD ? "paying down" : "in standard";
}

const daysSince = (day, at) => Math.floor((Date.parse(at) - Date.parse(`${day}T00:00:00Z`)) / 86400000);

// Whether an audit by a reader is due: { why, owner } or null. `owner` where the project is in debt, the audit comes
// due by its days, and the baseline is no smaller than at the last or progress cannot be verified.
export function auditDue({ state, audited, listed, read, at, unknown = false }) {
  const last = auditOf(audited);
  if (state === "in standard") {
    const moved = last ? Math.abs(read - last.read) / Math.max(last.read, 1) : 0;
    return moved >= MOVED ? { why: `much of the code has changed since the audit of ${last.day}: the check read ${last.read} functions and imports then, and reads ${read} now`, owner: false } : null;
  }
  if (!last) return { why: "the baseline records no audit yet", owner: false };
  const days = daysSince(last.day, at);
  if (days >= DAYS) return { why: `the audit of ${last.day} is ${days} days old`, owner: state === "in debt" && (unknown || listed >= last.listed) };
  const batch = !unknown && state === "in debt" && last.listed > 0 && listed <= last.listed * (1 - BATCH);
  return batch ? { why: `a cleaning batch is done: the baseline lists ${listed}, a tenth or more under the ${last.listed} of the audit of ${last.day}`, owner: false } : null;
}

// The file an entry of the baseline lies in, as the shape check reads it, which knows every kind of its entries.
export { fileOf };

// What to clean first: rank files by entries times (changes + 1), so entries count even with zero changes.
export function worstFirst(ids, changes) {
  const entries = new Map();
  for (const id of ids) { const file = fileOf(id); entries.set(file, (entries.get(file) ?? 0) + 1); }
  return [...entries].map(([file, n]) => ({ file, entries: n, changes: changes.get(file) ?? 0 }))
    .sort((a, b) => b.entries * (b.changes + 1) - a.entries * (a.changes + 1) || a.file.localeCompare(b.file));
}

const git = (args, root) => gitExec([...SAFE, ...args], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
const tolerant = (read, otherwise) => { try { return read(); } catch { return otherwise; } };

// How often each file changed in the newest non-merge commits matching the configured source and test paths.
function changesOf(config, root) {
  const unread = own`could not read the history for the cleaning order. Mend: check that git can read this branch's history with the shape check's code and tests pathspecs, then run again`;
  const log = tolerant(() => git(["log", "--no-merges", "-n", String(HISTORY), "--format=%x00%cI", "--name-only", "-z", "--", ...config.code, ...config.tests], root), null);
  if (log === null) return { changes: new Map(), commits: 0, gap: unread };
  // Git ends each field with NUL and our format adds a NUL before each date. Git adds one newline before the first path.
  const commits = log ? log.slice(1, -1).split("\0\0") : [], changes = new Map();
  for (const commit of commits) {
    const [, ...files] = commit.split("\0");
    if (files.length) files[0] = files[0].slice(1);
    for (const file of new Set(files)) changes.set(file, (changes.get(file) ?? 0) + 1);
  }
  // (a shallow clone's oldest commit lists every file it holds as changed, and a count from it would pass a part for the
  // whole: the span read is the newest HISTORY commits, so the clone must hold them, or all the history where fewer came)
  const oldest = commits.length >= HISTORY ? dayOf(commits.at(-1).split("\0", 1)[0]) : null;
  return { changes, commits: commits.length, gap: tolerant(() => shallowGap(oldest, root, `the oldest of the ${HISTORY} commits read (${oldest})`), unread) };
}

// Compare both snapshots at today's marks. A function's length buys no cleaning credit.
function debtOf(text, marks) {
  const listed = tolerant(() => {
    parseBounded(text);
    return parseBaseline(text, "baseline", "", marks).listed;
  }, null);
  if (!listed) return null;
  let sum = 0;
  for (const [id, n] of listed) {
    for (const [key, value] of Object.entries(n)) if (key !== "lines" || !id.startsWith("function: ")) sum += value;
  }
  return { entries: listed.size, sum };
}

// The share the cleaning lane got: of the changes that reached this branch in the last DAYS days, as its first parents
// show them (a merged pull request is one), those that lowered the baseline: fewer entries than before, or the same
// with smaller numbers. One that only records an audit, or moves an entry, lowered nothing.
function shareGot(config, at, root) {
  const since = new Date(Date.parse(at) - DAYS * 86400000).toISOString();
  const gap = tolerant(() => shallowGap(dayOf(since), root, `the last ${DAYS} days (from ${dayOf(since)})`), null);
  if (gap) return { all: null, cleaning: null, gap };
  const commits = paths => tolerant(() => git(["log", "--first-parent", `--since=${since}`, "--format=%H", "--", ...paths], root).split("\n").filter(Boolean), null);
  const all = commits(["."]), touched = commits([config.baseline]);
  if (!all || !touched) return { all: null, cleaning: null, gap: null };
  const lowered = commit => {
    const [now, was] = [commit, `${commit}^`].map(c => debtOf(tolerant(() => git(["show", `${c}:${config.baseline}`], root), ""), config.marks));
    return !!now && !!was && (now.entries < was.entries || (now.entries === was.entries && now.sum < was.sum));
  };
  return { all: all.length, cleaning: touched.filter(lowered).length, gap: null };
}

// (a baseline lists each old breach of a project, so a large project's can pass a mebibyte: it is read up to sixteen)
const BASELINE_MAX = 16 * MIB;

// The config of the shape check alone, as the project's rules name it: { at, config }, null where it has no config yet;
// it throws where the config cannot be read. What needs no baseline and no parser (the mark "wait", for one) is read
// from it, never through the whole reading, which throws where the parser is not installed (#1966).
export function configOf(rules, root = ".") {
  const at = where(rules);
  if (!fs.existsSync(notLinked(at, root))) return null;
  return { at, config: parseConfig(readOwn(path.join(root, at), { root }), at) };
}

// The report can count both baselines without surveying the code (#2030).
export function baselineReading(rules, root = ".") {
  const got = configOf(rules, root);
  if (!got) return null;
  const { at, config } = got;
  const baseline = parseBaseline(readOwn(notLinked(config.baseline, root), { root, bound: BASELINE_MAX }), config.baseline, "run the shape check, which says how", config.marks);
  return { at, config, baseline };
}

// The project at `root` as the dose reads it: null where it has no config of the shape check yet; else its config,
// what the baseline lists, what the check reads (`found`, the survey's own: its counts and what stands today), the state
// and the last audit. It throws where the config or the baseline cannot be read, with the mend the shape check gives.
// The measures a choice's sign may name are read from it (choices-records.mjs, MEASURES).
export function reading(rules, root = ".", source = baselineReading(rules, root)) {
  if (!source) return null;
  const { at, config, baseline } = source;
  const now = standing(config, root), found = survey(now.texts, config, now.tests);
  const counts = { listed: baseline.listed.size, read: found.read.functions + found.read.imports };
  return { at, config, baseline, found, ...counts, state: stateOf(counts, named(rules)), named: named(rules) };
}

const percent = (n, of) => `${of > 0 ? Math.round(1000 * n / of) / 10 : 0}%`;
const stateLine = r => `The codebase is **${r.state}**${r.named ? " (named so in the project's rules)" : ""}: \`${r.config.baseline}\` lists ${r.listed} old breaches of how the code is put together, of ${r.read} functions and imports the shape check reads (${percent(r.listed, r.read)}).`;

// Whether the state asks for a cleaning task: the one reading of history it makes is made only then.
export const cleaningWanted = r => r.state !== "in standard" && r.listed !== 0;

// The cleaning task's text, or null where the state asks for none.
export function cleaningBody(r, { changes, commits }, got, home) {
  if (!cleaningWanted(r)) return null;
  const first = worstFirst([...r.baseline.listed.keys()], changes).slice(0, FIRST);
  const share = got.all === null ? "could not be read from git here" : `${got.cleaning} of the ${got.all} changes that reached this branch in the last ${DAYS} days lowered the baseline`;
  return [stateLine(r), "",
    `**The cleaning lane's share while it is so:** ${SHARE[r.state]}. What it got: ${share}. No check holds the share: it is shown, and the orchestrator hands out lanes by it.`, "",
    `**Clean first** (listed entries times (changes + 1), counting changes in the newest ${commits} commits matching the configured source and test paths), after the files the queue's next entries will touch:`,
    ...first.map(f => `- \`${f.file.replace(/`/gu, "'")}\`: ${f.entries} listed, changed ${f.changes} times`), "",
    `**How** (\`${home}tasks/cleaning.md\`): each a small pull request of its own that proves behaviour unchanged by the tests, takes its entries out of the baseline (\`node ${home}scripts/shape.mjs --write\`) and changes nothing a user sees; where the tests cannot prove it, they come first. A fault the tests' strength baseline lists is cleaning too: a test that catches it, and the entry taken out with \`node ${home}scripts/strength.mjs --lower <its file>\`. \`node ${home}scripts/dose.mjs\` gives this list as it stands.`].join("\n");
}

// Do not compare a different shape configuration or an uncommitted one against an earlier audit.
function sameConfig(r, root, head) {
  const cfg = objectAt(root, head, r.at);
  if (cfg?.type !== "blob" || cfg.size > MIB) return null;
  const committed = parseBounded(originalBlob(root, cfg.oid).toString());
  const current = parseBounded(readOwn(path.join(root, r.at), { root }));
  return isDeepStrictEqual(committed, current) ? cfg.oid : null;
}

// An audit holds only a day and two totals. A fall can be the retirement of old length entries alone.
// Find the first matching record on this baseline's first-parent history. Read only revisions of these
// two paths within the existing history window, through git's batch reader. Allow two maximum-sized
// baselines in total (the audit and its rewrite), never a maximum-sized file per commit.
function atAudit(r, root, last) {
  if (Object.keys(last).length !== 3 || isShallow(root)) return null;
  const revs = git(["rev-list", "--first-parent", "-n", String(HISTORY + 1), "HEAD"], root).trim().split("\n");
  const range = revs.length > HISTORY ? [revs[0], `^${revs[HISTORY]}`] : [revs[0]];
  const file = r.config.baseline;
  // Allow a change each day of an audit period plus the record and its predecessor.
  const changes = git(["--literal-pathspecs", "log", "--first-parent", "-n", String(DAYS + 2), "--format=%H", "--no-renames",
    ...range, "--", r.at, file], root).trim().split("\n");
  const cfg = sameConfig(r, root, revs[0]);
  if (!cfg) return null;
  let candidate = null, left = 2 * BASELINE_MAX;
  for (const rev of changes) {
    const b = objectAt(root, rev, file);
    if (b?.type !== "blob" || b.size > BASELINE_MAX || b.size > left) return null;
    left -= b.size;
    const text = originalBlob(root, b.oid).toString(), raw = parseBounded(text);
    if (raw.audited?.day !== last.day) return candidate;
    if (!isDeepStrictEqual(raw.audited, last) || objectAt(root, rev, r.at)?.oid !== cfg) return null;
    candidate = countAtAudit(text, raw, r.config, last.listed);
    if (revs.length <= HISTORY && rev === revs.at(-1)) return candidate;
  }
  return null;
}

// A new audit can already count the filtered entries even if --write has not run yet.
function countAtAudit(text, raw, config, recorded) {
  const count = parseBaseline(text, config.baseline, "", config.marks).listed.size;
  return recorded === count || recorded === Object.keys(raw.listed).length ? count : null;
}

// The audit task's text, or null where none is due.
export function auditBody(r, at, home, root = ".") {
  const last = auditOf(r.baseline.audited);
  const compare = last && r.state === "in debt" && r.listed < last.listed;
  const prior = compare ? tolerant(() => atAudit(r, root, last), null) : last?.listed;
  const due = auditDue({ ...r, audited: last && { ...last, listed: prior ?? last.listed }, at, unknown: prior === null });
  if (!due) return null;
  return { owner: due.owner, unassigned: true, body: [`An audit by a reader is due: ${due.why}.`, "", stateLine(r), "",
    ...(due.owner ? [`**For the owner to see:** the project is in debt. ${prior === null ? "The check cannot compare the audit with the current baseline on the same measures. Progress is unknown" : `The baseline is no smaller than at the last audit (${prior} then)`}. Nothing fails and no work waits: the share the cleaning lane gets is the owner's to change.`, ""] : []),
    `**How** (\`${home}tasks/cleaning.md\`, "The audit's reader"): a fresh auditor (\`${home}roles/auditor.md\`), which built none of what it reads, answers the fixed questions, each with its evidence and on the one scale, from \`node ${home}scripts/code-shape.mjs\` and the code itself, and changes nothing${home ? "" : ", and in the core's own repository is also given what \`node scripts/read-total.mjs --candidates\` prints, the files several kinds of task open, most read first, to say of each whether a part of it is all most of its readers need (#469)"}; the session that takes this task writes its answers as a report beside the last one's and records the audit with \`node ${home}scripts/dose.mjs --audited\`, in one pull request. Where the project names a *mutation tool*, the same pull request holds the tests' whole run, outside the suite: \`node ${home}scripts/strength.mjs --whole\` writes their strength baseline, whose number the reader reads beside the last one's. The report holds the table of \`node ${home}scripts/test-record.mjs\` (each test's time, failures and what it alone catches), and the reader decides on each test it proposes (\`${home}tasks/tests.md\`). Once the report is written, a second fresh session that wrote no part of it reads it whole for what it missed, its finds go into the report with a line that opens "Challenged" and gives the day (\`${home}tasks/cleaning.md\`, "An inventory or an audit is challenged once for what it missed").`].join("\n") };
}

// The rules a project's dose is read from, and where its copy of the core lies: its manifest, else the core's own
// AGENTS.md with its part in the hidden place (hidden.mjs).
export function rulesOf(manifest, root) {
  if (manifest !== null && manifest !== undefined) return { rules: manifest, home: "core/" };
  return { rules: andHidden(root, "AGENTS.md", manifestText(path.join(root, "AGENTS.md")), f => manifestText(path.join(root, f))) ?? "", home: "" };
}

// The scheduled look's readers (look.mjs, DUE): each the issue it keeps, its body null where nothing is due, so the
// look closes one it keeps; `unread` where the project could not be read, so it leaves the issue as it stands.
const reader = (title, body) => ({ manifest, at, root = "." }) => {
  const { rules, home } = rulesOf(manifest, root);
  let r;
  try { r = reading(rules, root); } catch (e) { return { title, body: null, unread: String(e.message).split(". Mend: ")[0] }; }
  return { title, ...(r ? body(r, at, home, root) : { body: null }) };
};
// The cleaning's reading of history, or its gap: where the clone is shallow and cannot hold what the count reads, the
// task is left as it stands, unread, with the mend (#1422), never counted from a part.
function historyOf(r, at, root) {
  if (!cleaningWanted(r)) return { changes: { changes: new Map(), commits: 0 }, got: { all: null, cleaning: null }, gap: null };
  const changes = changesOf(r.config, root), got = shareGot(r.config, at, root);
  return { changes, got, gap: changes.gap ?? got.gap ?? null };
}
export const cleaningDue = reader(TITLES.cleaning, (r, at, home, root) => {
  const h = historyOf(r, at, root);
  return h.gap ? { body: null, unread: h.gap.split(". Mend: ")[0] } : { body: cleaningBody(r, h.changes, h.got, home) };
});
export const auditIsDue = reader(TITLES.audit, (r, at, home, root) => auditBody(r, at, home, root) ?? { body: null });

// The audit recorded in the baseline: its day and the counts it stood at.
function audited(r, at) {
  const raw = parseBounded(readOwn(r.config.baseline, { bound: BASELINE_MAX }));
  const { audited: _was, ...rest } = raw;
  fs.writeFileSync(r.config.baseline, `${JSON.stringify({ audited: { day: at.slice(0, 10), listed: r.listed, read: r.read }, ...rest }, null, 2)}\n`);
  return `${r.config.baseline}: the audit of ${at.slice(0, 10)} is recorded, at ${r.listed} listed of ${r.read} read.`;
}

function main(args) {
  const at = new Date().toISOString();
  const both = bothSignals();
  if (both) console.error(`note ${both}`);
  // (a manifest that stands but was not read is never read as none, which would read the starter kit's config, and
  // record an audit in its baseline, in the project's place)
  const { text, unread } = coreItself() ? { text: null, unread: null } : manifestRead("core-manifest.md"); // (the core's own repository reads AGENTS.md, #1842)
  if (unread) throw new Error(unread);
  const { rules, home } = rulesOf(text, ".");
  const r = reading(rules);
  if (!r) return `No config of the shape check at \`${where(rules)}\` yet, so no dose is read (${home}setup/sync-notes/, "how code is put together").`;
  if (args[0] === "--audited") return audited(r, at);
  const audit = auditBody(r, at, home), h = historyOf(r, at, ".");
  if (h.gap) throw new Error(h.gap);
  return [cleaningBody(r, h.changes, h.got, home) ?? `${stateLine(r)}\n\nNo cleaning beyond what the shape check holds.`, "", audit ? audit.body : "No audit by a reader is due."].join("\n");
}

if (started(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args[0] && args[0] !== "--audited")) { console.error(own`FAIL: the dose does not know that. Mend: run it with no option, or with --audited`); process.exitCode = 1; }
  else try { console.log(main(args)); } catch (e) {
    // (a cause's own mend, the tag's, is passed on last, so the printer gives it as the line's field: own-mend.mjs)
    const { what, mend } = ownParts(String(e.message).replace(/^FAIL: /u, ""));
    console.error(mend !== null ? own`FAIL: the dose could not be read here (${what}). Mend: ${mend}`
      : `FAIL: the dose could not be read here (${what})${saysMend(what) ? "" : own`. Mend: run it from the project's root, a git repository, once the shape check passes there`}`);
    process.exitCode = 1;
  }
}
