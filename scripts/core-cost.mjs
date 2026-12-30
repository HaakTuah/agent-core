// Weekly UTC counts, changed paths and task purposes (core-changes/releases.md). Reads
// first-parent merges and squash subjects ending (#N), including rebased commits with such a
// subject. Other merges are invisible. Reject shallow gaps (#1027). --split groups before or from a UTC day.
// --tasks reads existing task decisions from private stdin, never titles, labels or branches.
//   {"version":1,"repo":"owner/project","merges":[{"number":42,"sha":"<40 lowercase hex>","task":17,"purpose":"upkeep"}]}
// Match each merged PR by number and sha in that repo. Give exactly one origin in the same
// repo: "task" for a separate issue or "pr" for a decision on a pull request. For example,
// use "pr":15 for both PR 15's requested sync and PR 16's licence adjustment for that sync.
// Purposes are sync, upkeep (including setup for a sync), product, update, mixed or unknown.
// Omit missing decisions. Matching a merge proves neither the source nor the purpose.
// --cost reads descriptions via gh. Session totals give coverage alone. Only historical PR shares
// (#1051) supply estimates. --cap always covers 14 days ending at the newest merge, regardless
// of --since (tasks/moves.md). --pulls sums the PRs named. Both imply --cost.
//
//   node core/scripts/core-cost.mjs [--since YYYY-MM-DD] [--split YYYY-MM-DD] [--cost] [--tasks < private.json]
//   node core/scripts/core-cost.mjs [--cap] [--pulls <n,n,...>]
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { execFileSync } from "node:child_process";
import { NO_COST, scoped } from "./pr-cost.mjs";
import { CORE } from "./core-address.mjs";
import { ruleFiles } from "./rule-files.mjs";
import { started } from "./started.mjs";
import { aCommit, parseBounded } from "./guards.mjs";
import { uniqueJson } from "./json-keys-read.mjs";
import { own as ownMend } from "./own-mend.mjs";
import { inputText, MIB } from "./own-read.mjs";
import { parseWireCounts } from "./usage.mjs";
import { dayOf, shallowGap } from "./shallow.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { pullNumberOf } from "./pull-number.mjs";
guardProcess();

export const DAY = /^\d{4}-\d{2}-\d{2}$/;
const git = args => gitExec(args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });
const within = (file, dir) => file === dir || file.startsWith(`${dir}/`);

// A repository's name as GitHub has it: an account (letters, digits, hyphens, and the underscore a managed account
// holds) and a name that is not dots alone, so it is one repository's route and never a path out of it.
export const REPO = /^[A-Za-z0-9_-]+\/(?!\.+$)[\w.-]+$/;

// File and branch group used by the review record and replay, independent of task purpose. A branch
// counts as Dependabot's only where it is the repository's own (`ours`): a fork may name a branch anything. A squash
// commit names none, so pullOf gives the branch of Dependabot's by the commit's author, and `ours` by the repository known.
export function classify(branch, files, rules, ours = true) {
  if (ours && /^dependabot\//.test(branch)) return "update";
  const copy = f => within(f, "core") || f === "core-manifest.md";
  if (files.length && files.some(f => within(f, "core")) && files.every(f => copy(f) || /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f))) return "sync";
  if (files.length && files.every(f => copy(f) || within(f, ".github") || within(f, ".claude") || rules.includes(f))) return "upkeep";
  return "own";
}

// The historical "own" group includes empty changes and edits on both sides of the boundary.
export function fileGroup(kind, files, rules) {
  if (kind !== "own") return kind;
  if (!files.length) return "empty";
  return files.some(f => classify("", [f], rules) !== "own") ? "mixed" : "own";
}

const taskError = ownMend`Unreadable or conflicting task evidence. Mend: supply one version 1 JSON document for this repository, at most 1 MiB and 5000 merges, as shown in core-cost.mjs.`;
const positive = n => Number.isSafeInteger(n) && n > 0;
const purposes = ["product", "sync", "upkeep", "update", "mixed", "unknown"];
const noTask = _merge => "unknown";
export const purposeNote = "Shares count one declared purpose per merge. Task links and outcomes are unverified";

function validDecision(row) {
  return positive(row?.number) && (positive(row.task) || positive(row.pr)) && aCommit(row.sha) &&
    purposes.includes(row.purpose) && Object.keys(row).length === 4;
}

function taskInput(repo, text) {
  if (typeof text !== "string" || Buffer.byteLength(text) > MIB || !uniqueJson(text, 3)) throw new Error(taskError);
  const { value, invalid } = parseWireCounts(text, new Set(["version", "number", "task", "pr"]));
  if (value.version !== 1 || invalid?.has(value) || Object.keys(value).length !== 3 ||
    typeof value.repo !== "string" || value.repo.length > 140 || !REPO.test(value.repo) ||
    value.repo.toLowerCase() !== repo?.toLowerCase() || !Array.isArray(value.merges) || value.merges.length > 5000) throw new Error(taskError);
  return { merges: value.merges, invalid };
}

// A source task and its association are supplied evidence, never a lookup address.
// An older decision for the same PR cannot describe another merge.
export function taskReader(repo, text) {
  if (text === undefined) return noTask;
  const { merges, invalid } = taskInput(repo, text);
  const byNumber = new Map(), bySha = new Map(), issues = new Set();
  for (const row of merges) {
    if (!validDecision(row) || invalid?.has(row)) throw new Error(taskError);
    if (byNumber.has(row.number) && !isDeepStrictEqual(byNumber.get(row.number), row)) throw new Error(taskError);
    if (bySha.has(row.sha) && bySha.get(row.sha) !== row.number) throw new Error(taskError);
    byNumber.set(row.number, row);
    bySha.set(row.sha, row.number);
    if (row.task) issues.add(row.task);
  }
  // A PR number alone can rule out an issue. Only an exact commit can supply a purpose.
  if (merges.some(row => issues.has(row.number) || issues.has(row.pr))) throw new Error(taskError);
  return ({ number, sha = null }) => {
    if (issues.has(number)) throw new Error(taskError);
    const row = byNumber.get(number);
    return row && row.sha === sha ? row.purpose : "unknown";
  };
}

export function taskCounts(merged = [], purposeOf = noTask) {
  const tasks = Object.fromEntries(purposes.map(p => [p, 0]));
  for (const m of merged) tasks[purposeOf(m)]++;
  return tasks;
}

export const coreShare = (tasks, all) => !all ? "none merged" : tasks.mixed || tasks.unknown ? "unknown" :
  `${Math.round(100 * (tasks.sync + tasks.upkeep) / all)}%`;

// The branch whose merges are read: the default branch as the clone knows its origin's, else origin's main, else its
// own main (the core's projects all name it so: core.yml), by the first of them `has`; never the branch checked out,
// which may be a task's. Null where there is none of them.
export const defaultRef = has => ["refs/remotes/origin/HEAD", "refs/remotes/origin/main", "refs/heads/main"].find(has) ?? null;

// The Monday (UTC) of the week a moment falls in, as YYYY-MM-DD.
export function weekOf(iso) {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}

// Historical session-cost lines, still used for review sessions and reported PR shares.
const PARTS = ["answers", "input", "written", "read", "out"];
const COUNTS = String.raw`([\d,]+) answers(?: \(([A-Za-z]+(?:, [A-Za-z]+)*)\))?; tokens in ([\d,]+), cache written ([\d,]+), cache read ([\d,]+), out ([\d,]+)\.`;
const LINE = new RegExp(String.raw`^Session so far: ${COUNTS}(?: This pull request: (?:${COUNTS}|not told apart, .+))?$`, "u");
function countsOf(fields) {
  const [answerCount, families = "", ...tokens] = fields;
  const found = [answerCount, ...tokens];
  if (!found.every(n => /^(?:\d+|\d{1,3}(?:,\d{3})+)$/u.test(n))) return null;
  const [answers, input, written, read, out] = found.map(n => Number(n.replaceAll(",", "")));
  if (![answers, input + written + read, out].every(Number.isSafeInteger)) return null;
  const names = families ? families.split(", ") : [];
  if (names.length > answers || new Set(names).size !== names.length) return null;
  return { answers, input, written, read, out, families };
}
export function reading(body) {
  return scoped(body) === null ? allocation(body) : null;
}

// A full share describes the very same answers. A partial one can only use a subset.
function fits(whole, own) {
  if (!own?.answers) return false;
  const full = own.answers === whole.answers;
  if (!PARTS.every(k => full ? own[k] === whole[k] : own[k] <= whole[k])) return false;
  if (!whole.families || !own.families) return true;
  if (full) return whole.families === own.families;
  const remaining = new Set(whole.families.split(", "));
  return own.families.split(", ").every(f => remaining.delete(f)) && remaining.size <= whole.answers - own.answers;
}

function allocation(body) {
  if (typeof body !== "string" || !body.includes("Session so far:")) return null;
  const lines = body.split(/\r\n|\r|\n/u).filter(l => l.trimStart().startsWith("Session so far:") || l.trim() === NO_COST);
  const m = lines.length === 1 ? LINE.exec(lines[0].trimEnd()) : null;
  const whole = m && countsOf(m.slice(1, 7));
  if (!whole) return null;
  const own = m[7] && countsOf(m.slice(7));
  return { ...whole, own: fits(whole, own) ? own : null };
}

// The pull requests whose descriptions count, from what gh gave of each ([number, the repository its branch is in, its
// description]): only those from a branch of the repository itself. Anyone can write a fork's line.
export function readings(rows, repo, oldest) {
  // (a number that is no whole number GitHub could give, text "12" or one past the safe integer, is read as none)
  return rows.filter(([number, from]) => Number.isSafeInteger(number) && number > 0 && number >= oldest && String(from ?? "").toLowerCase() === repo.toLowerCase())
    .map(([number, , body]) => {
      const snapshot = scoped(body);
      return { number, body, reading: snapshot === null ? allocation(body) : null, observed: snapshot || false };
    });
}

export const withInputTotal = r => ({ ...r, into: r.input + r.written + r.read });

// A shifting page boundary can repeat a PR. Discard conflicting versions, even if one recurs.
// The trials need the same unambiguous descriptions for model, effort and family prices.
export function priced(pulls, seen = new Set(), bodies = undefined) {
  const byNumber = new Map(), took = new Map();
  for (const p of pulls) {
    if (!byNumber.has(p.number)) byNumber.set(p.number, p);
    else if (!isDeepStrictEqual(byNumber.get(p.number), p)) byNumber.set(p.number, null);
  }
  for (const p of byNumber.values()) {
    if (!p) continue;
    bodies?.set(p.number, p.body);
    if (p.observed || p.reading) seen.add(p.number);
    const own = p.reading?.own;
    if (own) took.set(p.number, withInputTotal(own));
  }
  return took;
}

// What the pull requests numbered `numbers` took, of those `took` (priced()) prices: { answers, out, into, priced, of },
// with coverage since a missing allocation leaves the total unknown.
export function sumOf(took, numbers) {
  const unique = new Set(numbers);
  const sum = { answers: 0, out: 0, into: 0, priced: 0, of: unique.size };
  for (const n of unique) {
    const t = took.get(n);
    if (!t || ![t.answers, t.out, t.into].every(Number.isSafeInteger)) continue;
    sum.answers += t.answers; sum.out += t.out; sum.into += t.into; sum.priced++;
  }
  return sum;
}

// The days a move's cap reads back from the newest merge (#515, point 9: a first guess).
export const CAP_DAYS = 14;

function capWindow(merged) {
  const newest = merged.reduce((max, m) => Math.max(max, Date.parse(m.when)), -Infinity);
  const from = newest - CAP_DAYS * 86400000;
  return { from, newest, pulls: merged.filter(m => Date.parse(m.when) > from) };
}

export function cap(merged, took) {
  if (!merged.length) return null;
  const { from, newest, pulls } = capWindow(merged);
  return { ...sumOf(took, pulls.map(m => m.number)), from: dayOf(new Date(from).toISOString()), to: dayOf(new Date(newest).toISOString()) };
}

// A sum as one line: what it is, then the answers, output tokens and tokens carried in, and how many were priced.
export function summed(what, s) {
  if (!s.priced) return `${what}: unknown, 0 of ${s.of} pull requests priced.`;
  const coverage = s.priced === s.of ? "historical estimates" : "incomplete estimates, remaining budget unknown";
  return `${what}: ${s.answers.toLocaleString("en-US")} answers, ${s.out.toLocaleString("en-US")} output tokens, ${s.into.toLocaleString("en-US")} tokens carried in, from ${s.priced} of ${s.of} pull requests priced (${coverage}).`;
}

// The pull requests --pulls names, as numbers, or null where it is not given; `fail` where it names none.
export function pullsOf(argv, fail) {
  if (!argv.includes("--pulls")) return null;
  const named = String(argv[argv.indexOf("--pulls") + 1] ?? "");
  if (!/^\d+(,\d+)*$/.test(named)) fail("--pulls takes the numbers of pull requests, separated by commas: --pulls 12,15,20");
  return named.split(",").map(Number);
}

// What --cap and --pulls print: the cap of a move, and what the pull requests named took, each a line.
export function sums(merged, took, capped, named) {
  const c = capped ? cap(merged, took) : null;
  return [c && summed(`The cap of a move (core/tasks/moves.md), what the pull requests merged from ${c.from} to ${c.to} took`, c),
    named && summed(`What pull requests ${named.map(n => `#${n}`).join(", ")} took`, sumOf(took, named))].filter(Boolean).join("\n");
}

export const median = list => { const s = [...list].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };

// The rows of the table: one for each group (a week, or a side of the split), in order, each with its counts.
export function table(merged, groupOf, purposeOf = noTask) {
  // A contradiction in another week or on the other side of a split invalidates the input.
  const declared = merged.map(m => purposeOf(m));
  const rows = new Map();
  for (const [i, m] of merged.entries()) {
    const key = groupOf(m), purpose = declared[i];
    const row = rows.get(key) ?? { key, all: 0, tasks: taskCounts(),
      own: 0, sync: 0, upkeep: 0, update: 0, mixed: 0, empty: 0, lines: 0, took: { all: [], own: [], core: [] }, unpriced: 0, observed: 0 };
    row.all++; row.tasks[purpose]++; row[m.group ?? m.kind]++; row.lines += m.lines;
    if (!m.took) {
      row.unpriced++;
      if (m.observed) row.observed++;
    } else {
      row.took.all.push(m.took);
      if (purpose === "product") row.took.own.push(m.took);
      else if (purpose === "sync" || purpose === "upkeep") row.took.core.push(m.took);
    }
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => a.key < b.key ? -1 : 1);
}

// The rows of a table as text, the first column left and the rest right, each as wide as its widest cell.
export function grid(lines) {
  const width = lines[0].map((_, i) => Math.max(...lines.map(l => l[i].length)));
  return lines.map(l => l.map((c, i) => i ? c.padStart(width[i]) : c.padEnd(width[i])).join("  ")).join("\n");
}

export function print(rows, cost) {
  const head = ["", "merged", ...purposes, "core share", "paths copy/rules/other/mixed/empty/bot", "other lines"];
  if (cost) head.push("all priced: answers", "out tokens", "product PR: answers", "out tokens", "core PR: answers", "priced", "scoped only", "no reading");
  const lines = [head, ...rows.map(r => {
    const row = [r.key, r.all, ...purposes.map(p => r.tasks[p]), coreShare(r.tasks, r.all),
      [r.sync, r.upkeep, r.own, r.mixed, r.empty, r.update].join("/"), r.lines];
    if (cost) {
      const med = (list, k) => { const v = median(list.map(t => t[k])); return v === null ? "-" : Math.round(v).toLocaleString("en-US"); };
      const of = (list, k) => list.length ? `${med(list, k)} (of ${list.length})` : "-";
      row.push(of(r.took.all, "answers"), med(r.took.all, "out"),
        of(r.took.own, "answers"), med(r.took.own, "out"), of(r.took.core, "answers"), `${r.took.all.length} of ${r.all}`, r.observed, r.unpriced - r.observed);
    }
    return row.map(String);
  })];
  return grid(lines);
}

// The repository this clone is of (GitHub's own variable, else origin's address), or null where it is not known.
export function repoOf() {
  let repo = process.env.GITHUB_REPOSITORY;
  if (!repo) try { repo = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(git(["remote", "get-url", "origin"]).trim())?.[1]; } catch { /* (no origin) */ }
  return REPO.test(repo ?? "") ? repo : null;
}

// The project's rule files for `classify`: in the core's own repository every file is protected (its SECURITY.md, rule 3),
// so every file is a rule file. Elsewhere use the list its SECURITY.md gives
// (`read`, rule-files.mjs).
export const EVERY = { includes: () => true };
export const rulesFor = (repo, read = ruleFiles) => (repo === CORE ? EVERY : read());

// The pull request a line of the first-parent log (hash, committer date, author's address, parents and subject, tab
// apart) is, as { number, sha, when, branch, ours }, or null where it is none (pull-number.mjs says which commits are).
// A merge commit names its branch, and `ours` is that the branch is the repository's own. A squash commit names none
// (#1927): its branch is Dependabot's where its author is, the account GitHub gives a squash commit (a commit merged
// another way keeps the address its writer chose, so this reading belongs to a measure and decides nothing), and
// `ours` is only that the repository is known, which mergedPulls says where it is not.
function pullOf(line, owner, repo) {
  const [sha, when, email, parents, ...rest] = line.split("\t"), subject = rest.join("\t");
  const number = pullNumberOf(subject, parents);
  if (number === null || !parents) return null; // (a root commit has no parent to read what it changed against)
  const m = parents.split(" ").length === 2 && /^Merge pull request #\d+ from ([^/\s]+)\/(\S+)/.exec(subject);
  if (m) return { number, sha, when, branch: m[2], ours: m[1].toLowerCase() === owner };
  const bot = /(^|\+)dependabot\[bot\]@users\.noreply\.github\.com$/.test(email);
  return { number, sha, when, branch: bot ? "dependabot/" : "", ours: Boolean(repo) };
}

// One NUL-delimited diff preserves both names of a rename and literal tabs or newlines in a path.
function changesOf(pull, rules) {
  const { number, sha, when } = pull, files = [];
  let lines = 0;
  const rows = git(["diff", "--numstat", "-z", "--no-renames", `${sha}^1`, sha]);
  for (const row of rows.split("\0").filter(Boolean)) {
    const [add, del, ...parts] = row.split("\t"), file = parts.join("\t");
    files.push(file);
    if (/^\d+$/u.test(add) && classify("", [file], rules) === "own") lines += Number(add) + Number(del);
  }
  const kind = classify(pull.branch, files, rules, pull.ours);
  return { number, sha, when, kind, group: fileGroup(kind, files, rules), lines: kind === "own" ? lines : 0, files };
}

// A cap needs the entire time window but no per-merge file diffs.
export function mergedPulls(rules, since = null, capped = false) {
  if (capped) since = null;
  const ref = defaultRef(name => { try { git(["rev-parse", "--verify", "--quiet", `${name}^{commit}`]); return true; } catch { return false; } });
  if (!ref) throw new Error("the clone knows no default branch: neither origin's, nor a main of origin's or of its own");
  const gap = shallowGap(since);
  if (gap) throw new Error(gap);
  const log = git(["log", "--first-parent", "--format=%H%x09%cI%x09%ae%x09%P%x09%s", ...(since ? [`--since=${since}T00:00:00Z`] : []), ref]);
  const repo = repoOf();
  // (said, never passed over: without it no branch counts as Dependabot's, and its merges count by what they changed)
  if (!repo) console.error("note: the repository is not known (GITHUB_REPOSITORY, or origin's address), so no merge is counted as an update of Dependabot's");
  const owner = repo?.split("/")[0].toLowerCase();
  const pulls = log.split("\n").filter(Boolean).map(line => pullOf(line, owner, repo)).filter(Boolean);
  if (capped) return { repo, merged: capWindow(pulls).pulls };
  return { repo, merged: pulls.map(pull => changesOf(pull, rules)) };
}

// What each pull request took (priced()), read from the descriptions gh gives of the repository's pull requests,
// newest first. A move can name open PRs outside the range of merged PRs.
function tookFrom(repo, merged, named, purposeOf) {
  const pulls = [], oldest = Math.min(...merged.map(m => m.number), ...(named ?? []));
  for (let page = 1; page <= 200; page++) {
    const out = execFileSync("gh", ["api", `repos/${repo}/pulls?state=all&sort=created&direction=desc&per_page=100&page=${page}`,
      "--jq", ".[] | [.number, (.head.repo.full_name // \"\"), (.body // \"\")] | @json"], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28 });
    const rows = out.split("\n").filter(Boolean).map(l => parseBounded(l));
    // Even a PR whose price we cannot use rules out an issue with its number.
    if (purposeOf) for (const [number] of rows) purposeOf({ number });
    // Compare the whole description, including both family labels, without retaining up to 200 pages of text.
    for (const { body, ...pull } of readings(rows, repo, oldest)) {
      pulls.push({ ...pull, version: createHash("sha256").update(String(body ?? "")).digest("hex") });
    }
    if (rows.length < 100 || rows.some(([number]) => number < oldest)) break;
  }
  const seen = new Set();
  return { took: priced(pulls, seen), seen };
}

const fail = msg => { console.error(`FAIL: ${msg}`); process.exit(1); };

// What each merged pull request took, each merge given its price in `took`; and what --cap and --pulls print, where
// either is given (sums()).
function addCosts(merged, repo, capped, named, purposeOf) {
  if (!repo) fail("--cost: the repository is not known (GITHUB_REPOSITORY, or origin's address)");
  const { took, seen } = tookFrom(repo, merged, named, purposeOf);
  for (const m of merged) {
    m.took = took.get(m.number) ?? null;
    m.observed = seen.has(m.number);
  }
  return sums(merged, took, capped, named);
}

function showTable(merged, split, purposeOf, supplied, cost) {
  const groupOf = split ? m => (dayOf(m.when) < split ? `before ${split}` : `from ${split} on`) : m => `week of ${weekOf(m.when)}`;
  const rows = table(merged, groupOf, purposeOf);
  if (split) rows.sort((a, b) => a.key.startsWith("before") ? -1 : 1);
  console.log(print(rows, cost));
  console.log(supplied ? `${purposeNote}. A mixed or unknown purpose leaves the core share unknown.`
    : "Task purposes and core share unknown. Supply existing task decisions with --tasks on stdin (see core-cost.mjs).");
  console.log("Path groups describe changes. Bot updates count separately. Other lines include edits outside the copy and rule paths in mixed changes.");
  if (cost) console.log("\nAnswers and output tokens are medians of historical PR estimates (sample size in brackets). A reported share may include unrelated work or omit work. Scoped only means a session or thread reading with no allocation. A core task is a sync or other upkeep.");
}

function main(argv) {
  const value = name => { const i = argv.indexOf(name); return i < 0 ? null : argv[i + 1]; };
  const since = value("--since"), split = value("--split"), capped = argv.includes("--cap"), named = pullsOf(argv, fail);
  const cost = [argv.includes("--cost"), capped, named].some(Boolean);
  const supplied = argv.includes("--tasks");
  if (supplied && (capped || named)) fail(ownMend`Task attribution is for the table. Mend: use --tasks without --cap or --pulls.`);
  for (const [name, v] of [["--since", since], ["--split", split]]) if (argv.includes(name) && !DAY.test(v ?? "")) fail(`${name} takes a day, YYYY-MM-DD`);
  let rules;
  try {
    process.chdir(git(["rev-parse", "--show-toplevel"]).trim());
    rules = rulesFor(repoOf(), () => ruleFiles(undefined, undefined, { tools: true }));
  } catch (e) { fail(`run it in a project that takes the core: ${e.message.split("\n")[0]}`); }
  let repo, merged;
  try { ({ repo, merged } = mergedPulls(rules, since, capped)); } catch (e) { fail(e.message); }
  if (!merged.length) fail("no merged pull request found on the default branch's first-parent line");

  let purposeOf;
  if (supplied) try { purposeOf = taskReader(repo, inputText({ bound: MIB })); } catch { fail(taskError); }
  if (cost) {
    const said = addCosts(merged, repo, capped, named, purposeOf);
    if (said) return console.log(said);
  }
  showTable(merged, split, purposeOf, supplied, cost);
}

if (started(import.meta.url)) try { main(process.argv.slice(2)); }
catch (e) {
  if (e.message === taskError) fail(taskError);
  throw e;
}
