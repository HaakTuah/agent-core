// The record of the core's prunings and when one is due (split from pruning.mjs, #888; core-changes/holders.md, "Rules are pruned by
// their numbers"; #303): the file RECORD and the proposals' folder UNHELD, a pruning in progress (open()), whether one is
// due (due(), said()) and the constants the parts share. pruning.mjs, beside this file, says what a pruning is and exports the names it
// exported before the split, those of this file and of the two beside it (pruning-list.mjs, pruning-read.mjs).
import fs from "node:fs";
import path from "node:path";
import { MEASURES } from "./outcomes.mjs";
import { MIB, readOwn } from "./own-read.mjs";
import { timeOf } from "./moment.mjs";
import { ROOT, rulesAt } from "./rules.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

export const RECORD = "reports/pruning.json", UNHELD = "reports/unheld";
export const EVERY = 2;
// The outcomes' direct measures (outcomes.mjs; #302) that a count gives, whose counts a pruning records: a median's
// measure gives only how many cases it read, not its value, so it is left out.
export const DIRECT = MEASURES.filter(m => m.direct && !m.median);
const ABOUT = "The prunings of the core's rules (scripts/pruning.mjs; core-changes/holders.md, \"Rules are pruned by their numbers\"): each pruning's day, the model of the session that took it, the span its counts read (from inclusive, to exclusive by run creation time for workflow runs, older records lack the exact end), each rule's number as it counted then (\"numbers\"), the count of each outcome's direct measure (\"direct\") and of each kind of correction (\"corrections\"), the failed steps of the runs on a pull request, by workflow and step (\"fired\"), the workflow revisions those keys refer to (\"fireRevisions\") and workflows with failures that could not be attributed (\"unreadFires\"), each such step's cost (\"checks\": fired, wrongly, rounds, seconds a run, weak; scripts/check-cost.mjs), pull requests with unassigned direct findings (\"unreadWeak\"), each rule's citations (\"cited\"), what the three questions read (#2407): the merged pull requests (\"merged\"), how often each file was named on their line \"Read for it:\" (\"picked\"), the numbers of the bugs that name each check or its test (\"bugs\"), the pull requests whose review findings named each rule (\"rounds\") and the corrections that name it (\"prevented\"), and each staged case's verdict with the rules it holds taken out (\"without\"), and \"recorded\" once its counts are written, which ends it. Written by `node scripts/pruning.mjs --read` and `--record`; committed in a pull request of its own.";

// The record: { prunings: [{ at, model, from, to, numbers, direct, corrections, fired, fireRevisions, unreadFires, checks, unreadWeak, cited, merged, picked, bugs,
// rounds, prevented, without, recorded }] }, oldest
// first, `at` the day a pruning began; `recorded` once --record has written its counts, which ends it.
export function readRecord(root = ROOT) {
  // (at most 64 mebibytes, far past what the record grows to, since one read as none is written again as none)
  try { const r = JSON.parse(readOwn(path.join(root, RECORD), { root, bound: 64 * MIB })); return Array.isArray(r.prunings) ? r : { prunings: [] }; } catch { return { prunings: [] }; }
}
export const writeRecord = (record, root = ROOT) => fs.writeFileSync(path.join(root, RECORD), `${JSON.stringify({ about: ABOUT, prunings: record.prunings }, null, 2)}\n`);
export const ordered = record => [...record.prunings].filter(p => /^\d{4}-\d\d-\d\d$/u.test(String(p?.at))).sort((a, b) => a.at.localeCompare(b.at));

// The caller supplies its session's model id. The comparison convention uses the entire label: a letter-only
// lineage name (words can be separated by hyphens, underscores or spaces), a separator, and a major number with
// at most one numeric minor component. Each number has at most three digits and no leading zero, and only the
// minor may be zero. Compare the same lineage and either two bare majors or two versions with the same minor separator.
function version(model) {
  if (typeof model !== "string") return null;
  const m = /^([A-Za-z]+(?:[-_ ][A-Za-z]+)*)[-_ ]([1-9]\d{0,2})(?:([.-])(?:0|[1-9]\d{0,2}))?$/u.exec(model.trim());
  return m && { lineage: m[1].toLowerCase(), major: Number(m[2]), minorSeparator: m[3] };
}
export const generation = model => version(model)?.major ?? null;
const monthIndex = month => { const [y, m] = String(month).split("-").map(Number); return y * 12 + m - 1; };
const monthAt = i => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;

// Whether a pruning is due in `month` (YYYY-MM): { due, why }. Due while one begun has no counts recorded, where none
// is recorded, where EVERY months have passed since the newest recorded, or where `model` is of a newer generation
// than its.
export function due({ month, record, model = null }) {
  const begun = ordered(record).find(x => !x.recorded), last = ordered(record).filter(x => x.recorded).at(-1);
  if (begun) return { due: true, why: `the pruning begun on ${begun.at} has no counts recorded yet` };
  if (!last) return { due: true, why: "no pruning is recorded yet" };
  const then = last.at.slice(0, 7);
  if (monthIndex(month) - monthIndex(then) >= EVERY) return { due: true, why: `the last pruning was in ${then}, and one is due with every second report` };
  const calendar = `the last pruning was in ${then}; the next is due in ${monthAt(monthIndex(then) + EVERY)}`;
  if (model === null) return { due: false, why: calendar };
  const now = version(model), was = version(last.model);
  if (!now || !was || now.lineage !== was.lineage || now.minorSeparator !== was.minorSeparator) {
    return { due: false, why: `${calendar}. The model ids are incomparable` };
  }
  if (now.major > was.major) {
    return { due: true, why: `the supplied model id (${model.trim()}) indicates a newer generation in the same lineage as the last pruning's id (${last.model.trim()})` };
  }
  const comparison = now.major === was.major ? "the same generation" : "an older generation";
  return { due: false, why: `${calendar}. The supplied model id indicates ${comparison}` };
}

// The state report's lines on the pruning, for `month`.
export function said({ month, record = readRecord() }) {
  const d = due({ month, record });
  if (d.due) return [`- Due: ${d.why}. The session that takes this report prunes as the core's \`core-changes/holders.md\`, "Rules are pruned by their numbers", says. Set each staged case with the rules it holds taken out (\`node scripts/pruning.mjs --set <case> <dir>\`, for tools with project hooks add \`--isolated\` for setup only). Follow the launch instructions at the top of \`scripts/staged.mjs\` before delivery. Leave isolated setups and runs without verified completion unrun. Read only completed ordinary runs in fresh helpers (\`--read\`). Record the counts (\`--record --repo <this repository> --model <its model's id>\`), each rule with no holder given its proposal in \`${UNHELD}/\`, with a form of it a check could hold or why none exists, and its checks queued worst first, and the list \`node scripts/pruning.mjs\` prints added here as a note, \`${RECORD}\` in a pull request of its own; the moves and removals the list's answers call for go in one pull request, a few at a time, listing each with the question that decided it and its numbers, the owner sent that full list once it merges.`];
  return [`- Not due: ${d.why}, or sooner where the session that takes a report runs on a newer generation of model than the last pruning's (\`node scripts/pruning.mjs --due --model <its id>\`).`];
}

// The effect of the rules each pruning took out (#1114): for each recorded pruning after the first, the rules of the
// floor and the modules that stood on the day of the one before it and no longer stood on its own day, as `standing(at)`
// gives them (the rules of the newest commit of this clone's history on that day: standingOn), and each outcome's
// direct measure over its span beside the span before. A rule renamed or moved reads as taken out, and one added and
// taken out between two prunings is not seen; the counts say what moved while the rules were gone, never that their
// going moved it.
export function effect(record, standing = standingOn) {
  const done = ordered(record).filter(x => x.recorded);
  if (done.length < 2) return [`- No rule pruned to read the effect of: ${done.length ? `one pruning recorded (${done[0].at}), and the effect is read from the second on` : "no pruning is recorded yet"} (\`${RECORD}\`).`];
  return done.slice(1).map((b, i) => {
    const a = done[i], before = standing(a.at), after = standing(b.at);
    const gone = before && after ? before.filter(k => !after.includes(k)) : null;
    const moved = DIRECT.map(m => `${m.label}: ${a.direct?.[m.key] ?? "not read"}, then ${b.direct?.[m.key] ?? "not read"}`).join("; ");
    const out = gone === null ? "the rules that stood on their days not read, since this clone holds no commit of one of them (a shallow clone: fetch its whole history)" : gone.length ? `taken out between them, ${gone.join("; ")}` : "no rule taken out between them";
    return `- The pruning of ${b.at}, against ${a.at}: ${out}. The outcomes' direct counts, the span before it beside its own: ${moved}.`;
  });
}

// The rules of the floor and the modules (rules.mjs, rulesAt) as they stood at the end of the day `at` in this clone's
// history, the newest commit of HEAD's first parents by then; null where none is there to read.
export function standingOn(at, root = ROOT) {
  let sha = "";
  try { sha = gitExec(["-C", root, "rev-list", "-1", "--first-parent", `--before=${at}T23:59:59Z`, "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { /* (no history) */ }
  return sha ? [...new Set(rulesAt(root, sha).map(r => r.key))] : null;
}

// The pruning in progress: the newest whose counts are not yet recorded, made, dated today, where there is none; so a
// pruning whose cases run past midnight stays one.
export function open(record, model, at = new Date().toISOString().slice(0, 10)) {
  let p = ordered(record).filter(x => !x.recorded).at(-1);
  if (!p) { p = { at, model: model ?? "not said" }; record.prunings.push(p); }
  if (model) p.model = model;
  return p;
}

// The first span keeps the usual lookback. For older records keep the day query without claiming a known end.
export function spanOf(record, now = Date.now()) {
  const last = ordered(record).filter(p => p.recorded).at(-1);
  const stamp = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/u, "Z");
  const from = last ? (timeOf(last.to) === null ? `${last.at}T00:00:00Z` : last.to) : stamp(now - EVERY * 31 * 864e5);
  return { from, to: stamp(now) };
}

export function overlapNote(prunings) {
  const old = prunings.find(p => p.recorded && timeOf(p.to) === null);
  return old ? [`- The pruning begun on ${old.at} has no exact end. Its counts may overlap the next span. Summed counts can include the same event twice.`] : [];
}
