// The reading of replays (#1121; replay.mjs, beside this file, picks and sets them up): for each replay folder in the
// folder given that holds a replay.json, what was merged set against the rebuild, the work it did twice, its reviews
// and the blind verdicts on it, and, with --blind, the packets a blind judge reads; a queue line's build (replay.mjs's
// --line) the same, with no merge to set it against. Per replay it reads
//   paths and lines  `git diff --numstat` of the merged change (base to merge, in the core's clone) and of the rebuild
//                    (the copy's start, its setup's list committed on the base, to `replay/<pr>`, or a line's
//                    `line/<issue>`, in its copy), OWN_FILES left out, so the setup's own change is never the
//                    rebuild's; the overlap is the paths both changed over those either changed;
//   work done twice  the rebuild's commits after its start, as review-checks.mjs's checksOn reads the host's checks: its
//                    the command --check gives, else the base's quick check, never one of the replay's own, run on
//                    each commit but the last as replay-run.mjs says (exit code 0 passes, else, or where it cannot
//                    start, it fails), a head that failed and was then changed counted; none named, not read;
//   reviews          of the rebuild, the files reviews/*.md in its folder, each in the posted form (review-lines.mjs);
//                    of the pull request merged, its comments on the host (gh), through review-comments.mjs's perPull,
//                    the owner's account the repository's; one not read is "not read", never none;
//   blind verdicts   <folder>/blind/<id>/verdict.md's lines "Score <letter>: S of 10.", the letters read through the key
//                    <folder>/blind-key/<id>.json, the id the pull request's number or "line-<issue>".
// It prints, for each group of setup, tool and model, then each tool and each model, the mean of each measure over the
// replays it was read for, with their count, and for each pair of setups builder-trial.mjs's verdict on overlap, work
// done twice, blocking findings and blind score. It writes nothing but the blind packets (writeBlind). Git, gh (for the
// merged pull request's reviews alone) and Node's own modules.
//
//   node scripts/replay.mjs --read <folder> [--check <command>] [--blind [--seed S]]
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { grid } from "./core-cost.mjs";
import { blockingOf as pullBlocking, verdict } from "./builder-trial.mjs";
import { FIVE, findingsOf } from "./review-record.mjs";
import { checksOn } from "./review-checks.mjs";
import { blockingOf, otherOf, perPull, postedKind, scoreOf } from "./review-comments.mjs";
import { leadsOut, parseBounded } from "./guards.mjs";
import { ID, branchOf, idOf, keyFrom, recordFrom } from "./replay-record.mjs";
import { checkRun, commandFor } from "./replay-run.mjs";
import { readOwn } from "./own-read.mjs";
import { shown } from "./reading.mjs";
import { own } from "./own-mend.mjs";
import { gitExec } from "./git-entry.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

/** The replay's own files in its clone, never part of the rebuild. */
export const OWN_FILES = ["brief.md", "replay.json", "reviews"];
const EXCLUDED = OWN_FILES.map(f => `:(exclude,top)${f}`);
/** The letters a blind packet's diffs take: none of the setups' names, A to D, so no letter reads as a setup. */
export const LETTERS = ["V", "W", "X", "Y", "Z"];
const MEASURES = [["overlap", "overlap"], ["added", "lines added"], ["removed", "lines removed"], ["twice", "work done twice"],
  ["blocking", "blocking findings"], ["other", "other findings"], ["score", "review score"], ["blind", "blind score"]];
// (the measures the pairs are judged on, each with whether more of it is better)
const JUDGED = [["overlap", true], ["twice", false], ["blocking", false], ["blind", true]];

/** A seeded rank of `what`: the same seed and text give the same rank, so a choice made by sorting on it is repeatable. */
export const rank = (seed, what) => crypto.createHash("sha256").update(`${seed}\0${what}`).digest("hex");

/** The paths and lines a `git diff --numstat` gives: { paths, added, removed } (a binary file is a path with no lines). */
export function numstatOf(text) {
  const out = { paths: [], added: 0, removed: 0 };
  for (const row of String(text).split("\n").filter(Boolean)) {
    const [add, del, ...file] = row.split("\t");
    out.paths.push(file.join("\t"));
    if (/^\d+$/u.test(add) && /^\d+$/u.test(del)) { out.added += Number(add); out.removed += Number(del); }
  }
  return out;
}

/** The paths both changed over those either changed, 0 to 1; null where neither changed any. */
export function overlapOf(a, b) {
  const one = new Set(a), two = new Set(b), union = new Set([...one, ...two]);
  return union.size ? [...one].filter(p => two.has(p)).length / union.size : null;
}

// (the sum of the numbers, or null where there are none or one is not read)
const sumRead = ns => ns.length && ns.every(n => n !== null) ? ns.reduce((s, n) => s + n, 0) : null;
const mean = ns => ns.length ? ns.reduce((s, n) => s + n, 0) / ns.length : null;
const POSTED = ["code", "security", "design"];

/** What a rebuild's reviews found, from its files `reviews` as [{ name, body }]: { read, blocking, other, score },
 *  each count null (not read) where no review in the posted form is there, or one of them declares none; the score
 *  their mean. */
export function reviewsOf(files) {
  const posted = files.filter(f => POSTED.includes(postedKind(f.body)));
  const scores = posted.map(f => scoreOf(f.body)).filter(s => s !== null);
  return { read: posted.length, blocking: sumRead(posted.map(f => blockingOf(f.body))), other: sumRead(posted.map(f => otherOf(f.body))), score: mean(scores) };
}

/** What the merged pull request's reviews found on the host, from its issue comments and inline comments as GitHub's
 *  API gives them and the owner's account: { blocking, other, score }, each null where not read, and the counts null
 *  where no review of the five is found there, as reviewsOf reads none. */
export function originalOf(issueComments, inline, owner) {
  const reviews = perPull(issueComments, inline, owner), any = FIVE.some(key => reviews[key].got);
  const blocking = any ? pullBlocking(reviews) : null, all = any ? findingsOf(reviews) : null;
  const scores = issueComments.filter(c => String(c.user?.login ?? "").toLowerCase() === owner.toLowerCase() && POSTED.includes(postedKind(c.body)))
    .map(c => scoreOf(c.body)).filter(s => s !== null);
  return { blocking, other: blocking === null || all === null ? null : all - blocking, score: mean(scores) };
}

/** The scores a blind judge gave, from verdict.md's lines "Score <letter>: S of 10.", each letter once. */
export function verdictsOf(text) {
  const out = {};
  for (const line of String(text).replaceAll("\r", "").split("\n")) {
    const m = /^\s*(?:\*\*)?Score ([A-Z]):(?:\*\*)? (10|[1-9]) of 10\.\s*$/u.exec(line);
    if (m && !(m[1] in out)) out[m[1]] = Number(m[2]);
  }
  return out;
}

/** The letters of a blind packet for one pull request or queue line (`pr`, its id): { letter: label }, the labels
 *  ("merged", for a replay alone, and the setups) in an order shuffled from the seed. */
export function lettersFor(seed, pr, labels) {
  const order = [...labels].sort((a, b) => rank(seed, `${pr}:${a}`).localeCompare(rank(seed, `${pr}:${b}`)));
  return Object.fromEntries(order.map((label, i) => [LETTERS[i], label]));
}

/** Each row's blind score, from `blind`: { id: { scores, key } }, the key mapping a letter to a setup or "merged". */
export function withBlind(rows, blind) {
  return rows.map(r => {
    const b = blind[r.id];
    const letter = b && Object.keys(b.key).find(l => b.key[l] === r.setup);
    return { ...r, blind: letter && letter in b.scores ? b.scores[letter] : null };
  });
}

const fmt = n => n === null ? "-" : Number.isInteger(n) ? String(n) : n.toFixed(2);

/** The table of `rows` grouped by `keyOf`: each group's rows and the mean of each measure over those it was read
 *  for, with how many (in brackets). */
export function groupLines(rows, keyOf, title) {
  const groups = new Map();
  for (const r of rows) groups.set(keyOf(r), [...(groups.get(keyOf(r)) ?? []), r]);
  const cell = (rs, key) => { const v = rs.map(r => r[key]).filter(x => x !== null && x !== undefined); return v.length ? `${fmt(mean(v))} (${v.length})` : "-"; };
  return grid([[title, "rows", ...MEASURES.map(([, name]) => name)],
    ...[...groups].sort(([a], [b]) => a.localeCompare(b)).map(([key, rs]) => [key, String(rs.length), ...MEASURES.map(([k]) => cell(rs, k))])]);
}

// (builder-trial.mjs's verdict for one measure, either way round: which of the two comes out worse, if either)
function pairVerdict(one, two, names, better) {
  const turn = ns => better ? ns.map(n => -n) : ns;
  const first = verdict(turn(one), turn(two));
  if (first.startsWith("worse")) return `${names[0]} ${first}`;
  const second = verdict(turn(two), turn(one));
  return second.startsWith("worse") ? `${names[1]} ${second}` : first;
}

/** For each pair of setups (never "merged"), builder-trial.mjs's verdict on each judged measure: which comes out
 *  worse, by more than twice the standard error of the difference, else "no worse within noise" or "too few to tell". */
export function pairLines(rows) {
  const setups = [...new Set(rows.map(r => r.setup))].filter(s => s !== "merged").sort();
  const values = (s, key) => rows.filter(r => r.setup === s).map(r => r[key]).filter(v => v !== null && v !== undefined);
  const out = [];
  for (let i = 0; i < setups.length; i++) for (const b of setups.slice(i + 1)) {
    const a = setups[i];
    out.push(`- ${a} against ${b}: ${JUDGED.map(([key, better]) => `${MEASURES.find(([k]) => k === key)[1]} ${pairVerdict(values(a, key), values(b, key), [a, b], better)}`).join("; ")}`);
  }
  return out.length ? out : ["- fewer than two setups read: no pair to set against each other"];
}

/** The printout, from the rows read (one a replay, and one a merged pull request, its setup "merged") and what was not. */
export function print(rows, unread) {
  const replays = rows.filter(r => r.setup !== "merged"), lines = new Set(replays.filter(r => r.pr === null).map(r => r.id)).size;
  const out = [`Replays read: ${replays.length}, of ${new Set(replays.filter(r => r.pr !== null).map(r => r.pr)).size} pull requests${lines ? ` and ${lines} queue lines` : ""}. Each a mean over those it was read for (how many: in brackets); a measure not read is "-", never zero.`,
    "Work done twice: the heads whose checks failed and were then changed (review-checks.mjs's count). The rows \"merged\" read the host's checks and reviews of the pull requests merged.", "",
    groupLines(rows, r => r.setup === "merged" ? "merged" : `${r.setup}, ${r.tool}, ${r.model}`, "setup, tool, model"), "",
    groupLines(replays, r => r.tool, "tool"), "", groupLines(replays, r => r.model, "model"), "",
    "Each pair of setups, on what decides between them: one is worse where its mean is worse than the other's by more than twice the standard error of the difference.",
    ...pairLines(replays)];
  if (unread.length) out.push("", `Not read: ${unread.join("; ")}`);
  return out.join("\n");
}

// --- what reads git, gh and the files ---

const git = (dir, args) => gitExec(args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });
const tipOf = (dir, record) => { try { return git(dir, ["rev-parse", "--verify", "--quiet", `refs/heads/${branchOf(record)}`]).trim(); } catch { return null; } };

/** Why a build's record does not hold in its copy and the core's clone `source`, or null where it does: a replay's base
 *  the first parent of its merge there; the start the base, or the one commit replay.mjs's applySetup makes on it (its
 *  one parent the base, by the name "replay"); and the start on the line of the build's branch, where one stands. The
 *  record is the building session's to write, and its start decides what is diffed, checked and shown blind. */
export function faultOf(dir, record, source) {
  const said = (args, at = dir) => { try { return git(at, args).trim(); } catch { return null; } };
  if (record.merged && said(["rev-parse", "--verify", "--quiet", `${record.merged}^1`], source) !== record.base) return "its base is not the first parent of its merge in the core's clone";
  // (A is the base's own reading, and every other setup a list's change: a start another setup's shape would show its change
  // blind. Once step 4's patch is a commit of every copy, A's too, this holds A to that commit, not its base. Every value
  // compared here is one the copy holds, which its session can move: step 3's reader makes each start again from its base
  // and its setup's list, kept outside every copy)
  if ((record.setup === "A") !== (record.start === record.base)) return "its start is not its setup's: A starts at its base, and every other setup at its list's commit on it";
  if (said(["rev-parse", "--verify", "--quiet", "refs/remotes/origin/main"]) !== record.start) return "its start is not the copy's origin/main, where the copy was made to start";
  if (record.start !== record.base && (said(["rev-list", "--parents", "-n", "1", record.start]) !== `${record.start} ${record.base}`
    || said(["log", "-1", "--format=%an", record.start]) !== "replay")) return "its start is not the copy's start made on its base";
  const tip = tipOf(dir, record);
  if (tip && said(["merge-base", "--is-ancestor", record.start, tip]) === null) return "its start is not on the line of its branch";
  // (where the branch's work holds a copy's start, by any parent, the record names it: never the base, which would show the setup's change)
  const starts = tip ? (said(["log", "--format=%H %an %P", `${record.base}..${tip}`]) ?? "").split("\n").filter(l => l.endsWith(` replay ${record.base}`)).map(l => l.split(" ")[0]) : [];
  if (starts.some(s => s !== record.start)) return "its start is not the copy's start its branch holds";
  return null;
}

// (the ids whose builds in `folder`, each in the folder named for it, stand on more than one base or were briefed with
// more than one text: the same line is built from one start and one brief in every setup)
const splitBases = replays => {
  const seen = new Map();
  for (const { record } of replays.filter(r => r.record && path.basename(r.dir) === `${r.record.setup}-${idOf(r.record)}`)) {
    seen.set(idOf(record), [...(seen.get(idOf(record)) ?? []), `${record.base} ${record.brief}`]);
  }
  return new Set([...seen].filter(([, b]) => new Set(b).size > 1).map(([id]) => id));
};

/** The rebuild's commits after `base`, oldest first, as checksOn takes them: { sha, parents: [{ sha }] }. */
export const commitsOf = (dir, base, tip) => git(dir, ["rev-list", "--reverse", "--parents", `${base}..${tip}`]).split("\n").filter(Boolean)
  .map(l => { const [sha, ...parents] = l.split(" "); return { sha, parents: parents.map(p => ({ sha: p })) }; });

const reviewFiles = dir => { const at = path.join(dir, "reviews");
  return fs.existsSync(at) ? fs.readdirSync(at).filter(f => f.endsWith(".md")).sort().map(name => ({ name, body: readOwn(path.join(at, name), { root: dir }) })) : []; };

/** One replay as its row: what it changed against what was merged (and the merged change's lines, `mergedLines`), the
 *  work it did twice and its reviews; a queue line's build, with no merge, the same but the overlap. The merged change
 *  is read in `source`, the core's clone, since the replay's copy holds nothing after its base. `runsOf(dir, sha,
 *  command)` runs its checks on one commit (replay-run.mjs's checkRun), the command `check`, else the base's quick
 *  check, never the record's. */
export function readReplay(dir, record, source, runsOf = checkRun, check = null) {
  const tip = tipOf(dir, record);
  const merged = record.merged ? numstatOf(git(source, ["diff", "--numstat", "--no-renames", record.base, record.merged])) : null;
  const rebuilt = tip ? numstatOf(git(dir, ["diff", "--numstat", "--no-renames", record.start, tip, "--", ".", ...EXCLUDED])) : null;
  const command = tip ? commandFor(source, record.base, check) : null;
  const checks = command ? checksOn(commitsOf(dir, record.start, tip), sha => runsOf(dir, sha, command)) : null;
  return { id: idOf(record), pr: record.pr, line: record.line, setup: record.setup, tool: record.tool, model: record.model, effort: record.effort ?? null,
    overlap: rebuilt && merged ? overlapOf(merged.paths, rebuilt.paths) : null, added: rebuilt?.added ?? null, removed: rebuilt?.removed ?? null,
    twice: checks?.failed ?? null, mergedLines: merged, ...reviewsOf(reviewFiles(dir)) };
}

/** The replay folders in `folder`: [{ dir, name, record }], each a folder holding a replay.json (record null where it
 *  does not read or a field has another shape: replay-record.mjs). */
export function replaysIn(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).filter(e => e.isDirectory() && fs.existsSync(path.join(folder, e.name, "replay.json")))
    .map(e => { const dir = path.join(folder, e.name);
      try { return { dir, name: e.name, record: recordFrom(parseBounded(readOwn(path.join(dir, "replay.json"), { root: dir }))) }; } catch { return { dir, name: e.name, record: null }; } })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The blind verdicts and keys in `folder`: { id: { scores, key } }, for each pull request or queue line that has both,
 *  its key of the shape replay-record.mjs's keyFrom reads (else its verdict is not read). */
export function blindIn(folder) {
  const out = {}, keys = path.join(folder, "blind-key");
  if (!fs.existsSync(keys)) return out;
  for (const f of fs.readdirSync(keys).filter(n => n.endsWith(".json") && ID.test(n.slice(0, -5)))) {
    const id = f.slice(0, -5), said = path.join(folder, "blind", id, "verdict.md");
    if (!fs.existsSync(said)) continue;
    try {
      const key = keyFrom(parseBounded(readOwn(path.join(keys, f), { root: folder })));
      if (key) out[id] = { key, scores: verdictsOf(readOwn(said, { root: folder })) };
    } catch { /* (a key that does not read: no verdict) */ }
  }
  return out;
}

/** The merged pull request's own row: its lines, and its reviews and checks on the host where `host` reads them
 *  ({ comments(pr), inline(pr), commits(pr), runsOf(sha), owner }, each throwing or null where it cannot). */
export function mergedRow(pr, lines, host) {
  let reviews = { blocking: null, other: null, score: null }, twice = null;
  if (host) {
    try { reviews = originalOf(host.comments(pr), host.inline(pr), host.owner); } catch { /* (not read) */ }
    try { twice = checksOn(host.commits(pr), host.runsOf)?.failed ?? null; } catch { /* (not read) */ }
  }
  return { id: String(pr), pr, line: null, setup: "merged", tool: "-", model: "-", overlap: null, added: lines.added, removed: lines.removed, twice, ...reviews };
}

/** Every replay and queue line's build in `folder` read, the merged changes in `source`, with a row for each pull
 *  request merged: { rows, unread }. */
export function readFolder(folder, source, host, runsOf = checkRun, check = null) {
  const rows = [], unread = [], mergedOf = new Map();
  // (each printed through reading.mjs's shown, since a folder's name and an error that holds it are the rebuilding
  // session's to choose, and a control character would reach the reader's terminal)
  const replays = replaysIn(folder), split = splitBases(replays);
  for (const { dir, name, record } of replays) {
    if (!record) { unread.push(shown(`${name} (its replay.json does not read)`)); continue; }
    if (name !== `${record.setup}-${idOf(record)}`) { unread.push(shown(`${name} (its replay.json names another setup, pull request or line than its folder)`)); continue; }
    if (split.has(idOf(record))) { unread.push(shown(`${name} (the builds of ${idOf(record)} stand on more than one base or were briefed with more than one text)`)); continue; }
    try {
      const fault = faultOf(dir, record, source);
      if (fault) throw new Error(fault);
      const { mergedLines, ...row } = readReplay(dir, record, source, runsOf, check);
      rows.push(row);
      if (mergedLines && !mergedOf.has(record.pr)) mergedOf.set(record.pr, mergedLines);
    } catch (e) { unread.push(shown(`${name} (${String(e.message).split("\n")[0]})`)); }
  }
  for (const [pr, lines] of mergedOf) rows.push(mergedRow(pr, lines, host));
  return { rows: withBlind(rows, blindIn(folder)), unread };
}

// (the folder is the rebuilding sessions' to write, so a path on its way may be a link out of it: none is removed or
// written through, each checked again as it is made)
const inside = (folder, at) => { if (leadsOut(folder, at)) throw new Error(`${path.relative(folder, at)} leads out of the replay folder, through a link`); return at; };

/** The blind packets: for each pull request replayed or queue line built in `folder`, <folder>/blind/<id>/<letter>.diff
 *  for the merged change, a replay's alone (read in `source`, the core's clone, from its base), and each setup's build,
 *  `git diff` alone from the copy's start, and the key in <folder>/blind-key/<id>.json, the letters shuffled from `seed`. The ids written. */
export function writeBlind(folder, seed, source) {
  const byId = new Map(), replays = replaysIn(folder), split = splitBases(replays);
  // (only a build whose record holds, as readFolder reads it, so no start the building session chose unblinds its packet)
  for (const r of replays.filter(r => r.record && r.dir && !split.has(idOf(r.record)) && path.basename(r.dir) === `${r.record.setup}-${idOf(r.record)}` && !faultOf(r.dir, r.record, source))) {
    byId.set(idOf(r.record), [...(byId.get(idOf(r.record)) ?? []), r]);
  }
  const written = [];
  for (const [id, builds] of byId) {
    const { record } = builds[0];
    const diffs = record.merged ? { merged: git(source, ["diff", "--no-color", "--no-renames", record.base, record.merged]) } : {};
    for (const r of builds) { const tip = tipOf(r.dir, r.record); diffs[r.record.setup] = tip ? git(r.dir, ["diff", "--no-color", "--no-renames", r.record.start, tip, "--", ".", ...EXCLUDED]) : ""; }
    const key = lettersFor(seed, id, Object.keys(diffs)), at = inside(folder, path.join(folder, "blind", id));
    fs.rmSync(at, { recursive: true, force: true });
    fs.mkdirSync(inside(folder, at), { recursive: true });
    for (const [letter, label] of Object.entries(key)) fs.writeFileSync(inside(folder, path.join(at, `${letter}.diff`)), diffs[label]);
    fs.mkdirSync(inside(folder, path.join(folder, "blind-key")), { recursive: true });
    fs.writeFileSync(inside(folder, path.join(folder, "blind-key", `${id}.json`)), `${JSON.stringify(key, null, 2)}\n`);
    written.push(id);
  }
  return written;
}

/** The reader of the host for mergedRow, from `pages` (stand-in-record.mjs) and review-checks.mjs's runsReader. */
export const hostReader = (repo, pages, runsOf) => ({
  owner: repo.split("/")[0],
  comments: pr => pages(`repos/${repo}/issues/${pr}/comments?`, ".[] | {at: .created_at, user: {login: .user.login, type: .user.type}, body} | @json"),
  inline: pr => pages(`repos/${repo}/pulls/${pr}/comments?`, ".[] | {in_reply_to_id, at: .created_at, commit_id, original_commit_id, user: {login: .user.login, type: .user.type}, body} | @json"),
  commits: pr => pages(`repos/${repo}/pulls/${pr}/commits?`, ".[] | {sha, parents: [.parents[] | {sha}]} | @json"),
  runsOf,
});

/** The --read mode: `folder` as given, `blind` whether to write the packets, `seed` theirs, `source` the core's clone,
 *  `host` the reader of the host (or null). `fail` is called with what is wrong. */
export function readMode(folder, { blind, seed, source, host, check }, fail) {
  if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) fail(own`--read needs the folder the replays stand in. Mend: give the --dir the setups were made in, after --read`);
  if (!replaysIn(folder).length) fail(own`no replay found in the folder given (a folder in it holding a replay.json). Mend: make one with --setup or --line and this --dir, or give the folder they stand in`);
  if (blind) {
    let ids;
    try { ids = writeBlind(folder, seed ?? crypto.randomBytes(16).toString("hex"), source); } catch (e) { return fail(own`a blind packet could not be written (${shown(String(e.message).split("\n")[0])}). Mend: run it in the core's clone that holds the merges replayed, \`git fetch --unshallow\` if it is shallow`); }
    console.log([`Blind packets written, one a pull request or queue line, each diff under a letter (${LETTERS.join(", ")}), the key apart.`,
      ...ids.map(id => `Copy to a folder of its own, outside this one, and hand the judge that copy: ${path.join(folder, "blind", id)}`),
      `Keep from the judge: ${path.join(folder, "blind-key")}, and this folder with it, since the key stands beside the packets. The judge writes its scores in verdict.md in its copy, a line "Score <letter>: S of 10." each; put that verdict.md back in the packet's folder here, where the reading takes it.`].join("\n"));
    return;
  }
  const { rows, unread } = readFolder(folder, source, host, checkRun, check);
  console.log(print(rows, unread));
}
