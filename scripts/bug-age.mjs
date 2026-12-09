// The age of the open bugs (roles/shared/inbox.md, "Bugs don't wait"; #2222), for every project that takes the core:
// of the open issues labelled bug that an owner (in a team, any account the host lets write) or GitHub's job opened
// (anyone else's is data, floor rule 4, and counts toward nothing), each one's days from its opening, its state label and whether a fix is in flight,
// one being where an open pull request of the repository's own, into its default branch, closes it ("Fixes #n",
// "Closes #n", "Resolves #n", as done-when.mjs reads them), read from the open pull requests the look already lists, so
// no call is spent per bug. Where issues cannot be read (the look's reach) and the inbox is its folder (inbox.mjs), the same is read from
// its files: a bug is a file that holds the bug form's own heading, "**What happened**", its age from the commit that
// added it, its state from its `State:` line, and its fix in flight a pull request whose description names the file. The
// mark is the shape check's config's "bug-age", in days (7 where it gives none, which shape.mjs lets rise only with a
// reason). The scheduled look keeps one issue open while any bug stands past the mark with no fix in flight and a state
// that does not say it waits (dueIssue, which look.mjs runs), the waiting ones (WAITING) listed apart and counting toward
// nothing; the monthly state report gives the open bugs, their median age, how many stand past the mark and the oldest
// (state-report.mjs). Counted, not judged: the session that takes the issue decides only the order of the fixes, and
// whether one is in truth a feature or already fixed. It reads, and fails nothing. gh, git and Node's own modules.
//
//   node core/scripts/bug-age.mjs --repo <owner>/<name> [--files]
//       the open bugs against the project's mark, those past it oldest first, from the issues or, with --files, from
//       the inbox's files; reads only.
import path from "node:path";
import fs from "node:fs";
import { aRepository, parseBounded } from "./guards.mjs";
import { timeOf } from "./moment.mjs";
import { ghApi, pagesOf } from "./labels.mjs";
import { FOLDER, items, STATES } from "./inbox.mjs";
import { closes } from "./done-when.mjs";
import { gitSync } from "./git-entry.mjs";
import { markOf as markIn, medianOf } from "./merge-wait.mjs";
import { BUG_AGE } from "./shape-config.mjs";
import { ownText } from "./own-read.mjs";
import { WRITERS, writersAmong } from "./review-writers.mjs";
import { started } from "./started.mjs";
import { named as asNamed } from "./mend.mjs";
import { own as ownMend } from "./own-mend.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

export const TITLE = "Bugs left open past the mark";
// The state labels that say a bug waits: listed apart, counted toward nothing.
export const WAITING = ["later", "on-hold", "needs-owner"];
// The bug form's own heading, which marks a file of the inbox as a bug.
export const BUG_HEADING = "**What happened**";
// The most bugs the issue lists of each kind, the oldest.
export const LISTED = 100;
const DAY = 86400000;
// GitHub's job, which opens issues for the look and the checks.
const JOB = "github-actions[bot]";

// (a bug's state: the first state label it holds, else none)
const stateOf = labels => STATES.find(s => labels.includes(s)) ?? null;

// The open bugs of the repository, read through gh: each { key ("#n"), opened (ms), state }, of those an owner opened
// alone: the owner's account (`owner`, else the repository's), in a team another account the host lets write
// (roles/shared/teams.md), its right read as the security-review check reads one (writersAmong), at most OPENERS
// accounts of those GitHub calls an owner, member or collaborator (WRITERS), those whose bugs are oldest first; or
// GitHub's job (the core's own workflows). The list's `unread` counts the openers whose right was not read, past
// OPENERS or with no answer, their bugs not counted, which the line and the issue say.
export const OPENERS = 10;
export function issueBugs(repo, owner = "", gh = ghApi) {
  const loginOf = i => String(i.user?.login ?? "").toLowerCase();
  const valid = pagesOf(`repos/${repo}/issues?state=open&labels=bug`, gh)
    .filter(i => i && typeof i === "object" && !i.pull_request && Number.isSafeInteger(i.number) && i.number > 0 && timeOf(i.created_at) !== null)
    .sort((a, b) => timeOf(a.created_at) - timeOf(b.created_at));
  const trusted = new Set([owner || repo.split("/")[0], JOB].map(l => l.toLowerCase()));
  const others = [...new Set(valid.filter(i => WRITERS.includes(i.author_association)).map(loginOf).filter(l => !trusted.has(l) && /^[a-z0-9-]{1,39}$/u.test(l)))];
  const { writers, unread } = writersAmong(others, login => parseBounded(gh(`repos/${repo}/collaborators/${login}/permission`)), OPENERS);
  const bugs = valid.filter(i => trusted.has(loginOf(i)) || writers.has(loginOf(i)))
    .map(i => ({ key: `#${i.number}`, opened: timeOf(i.created_at), state: stateOf((Array.isArray(i.labels) ? i.labels : []).map(l => (typeof l === "string" ? l : l?.name))) }));
  return Object.assign(bugs, { unread });
}

// (the time of the commit that added a file, null where no commit holds it)
const addedAt = (root, file) => {
  const out = gitSync(["log", "--diff-filter=A", "--format=%cI", "--", file], { cwd: root, encoding: "utf8" });
  return out.status === 0 ? timeOf(out.stdout.trim().split("\n").at(-1)) : null;
};

// The open bugs of the inbox's files: each { key ("inbox/<name>"), opened (ms), state }, one no commit holds left out.
export function fileBugs(root = ".", added = addedAt) {
  const out = [];
  for (const name of items(root)) {
    const file = `${FOLDER}/${name}`;
    const text = ownText(path.join(root, file), { root });
    if (text === null || !text.split(/\r?\n/u).some(l => l.trim() === BUG_HEADING)) continue;
    const opened = added(root, file);
    if (opened === null) continue;
    const state = /^State:[ \t]*(\S*)/mu.exec(text)?.[1] ?? "";
    out.push({ key: file, opened, state: STATES.includes(state) ? state : null });
  }
  return out;
}

// The bugs whose fix is in flight: the keys an open pull request of the repository's own, into its default branch,
// closes, and the inbox's files its description names, of its first 65,536 characters (GitHub's own limit). A fork's
// pull request, or one into another branch, hides none.
export function inFlight(pulls) {
  const keys = new Set();
  for (const p of Array.isArray(pulls) ? pulls : []) {
    if (!p?.own || !p.base || p.base !== p.trunk) continue;
    const text = String(p.body ?? "").slice(0, 65536);
    for (const k of closes(text)) keys.add(k);
    for (const m of text.matchAll(new RegExp(`\\b${FOLDER}/[\\w.-]+\\.md\\b`, "gu"))) keys.add(m[0]);
  }
  return keys;
}

// The bugs read against the mark: `open`, every one with its age in whole days, oldest first; `past`, those open longer
// than the mark's days with no fix in flight and a state that does not wait; `waiting`, those past it whose state waits;
// `unread`, the openers whose right was not read (issueBugs).
export function sorted(bugs, flight, mark, now = Date.now()) {
  const open = bugs.map(b => ({ ...b, days: Math.max(0, Math.floor((now - b.opened) / DAY)) })).sort((a, b) => a.opened - b.opened);
  const over = open.filter(b => now - b.opened > mark * DAY && !flight.has(b.key));
  return { open, past: over.filter(b => !WAITING.includes(b.state)), waiting: over.filter(b => WAITING.includes(b.state)), unread: bugs.unread ?? 0 };
}

// The mark of the project at `root`: its shape check config's "bug-age", else BUG_AGE.
export const markOf = (root, manifest) => markIn(root, manifest, "bugAge", BUG_AGE);

// Whether the inbox is its folder here.
const inFiles = root => fs.existsSync(path.join(root, FOLDER));

// The open bugs: from the repository's issues where they can be read (`issues`, the look's reach), else from the
// inbox's files where it is its folder, else none.
export const bugsOf = (repo, root, { issues = true, owner = "", gh = ghApi } = {}) => (issues ? issueBugs(repo, owner, gh) : inFiles(root) ? fileBugs(root) : []);

// (whether there is anything to read the bugs from)
const readable = (repo, root, issues) => (issues ? aRepository(repo) : inFiles(root));

const label = s => (s ? `\`${s}\`` : "no state label");
const row = b => `- ${b.key}: ${b.days} days, ${label(b.state)}`;
const unreadOf = n => `the rights of ${n} of the repository's other openers were not read, so their bugs are not counted`;

// The state report's line.
export function line(s, mark) {
  const more = s.unread ? `; ${unreadOf(s.unread)}` : "";
  if (!s.open.length) return `- the open bugs: none, against the mark of ${mark} days${more} (\`bug-age.mjs\`).`;
  return `- the open bugs: ${s.open.length}, a median age of ${medianOf(s.open.map(b => b.days))} days, ${s.past.length} past the mark of ${mark} days with no fix in flight (and ${s.waiting.length} more whose state says they wait), the oldest ${s.open[0].key} at ${s.open[0].days} days${more} (\`bug-age.mjs\`).`;
}

// The open pull requests in the form inFlight reads, through gh, for a run of its own (the look passes those it lists).
export const pullsOf = (repo, gh = ghApi) => pagesOf(`repos/${repo}/pulls?state=open`, gh).filter(p => p && typeof p === "object")
  .map(p => ({ own: String(p.head?.repo?.full_name ?? "").toLowerCase() === repo.toLowerCase(), base: p.base?.ref ?? "", trunk: p.base?.repo?.default_branch ?? "", body: p.body ?? "" }));

// (said where the open pull requests could not be listed, so no fix in flight is known)
const NO_PULLS = "the open pull requests could not be listed, so no fix in flight could be told";

// The state report's line, the fixes in flight read from `pulls`, the open pull requests the look lists (null where it
// could not, which the line says), which says "not read" where the bugs could not be read. `issues` and `owner` as
// bugsOf takes them.
export function reportLine(repo, root, manifest, pulls, { issues = true, owner = "", gh = ghApi } = {}) {
  if (!readable(repo, root, issues)) return issues ? "- the open bugs: not read (no repository on GitHub is named)." : "- the open bugs: not read (issues cannot be read here, and the inbox is no folder).";
  try { const mark = markOf(root, manifest), said = line(sorted(bugsOf(repo, root, { issues, owner, gh }), inFlight(pulls), mark), mark); return pulls === null ? said.replace(/\.$/u, `; ${NO_PULLS}.`) : said; }
  catch { return "- the open bugs: not read (GitHub did not answer for the issues: the look's job needs `issues: read`)."; }
}

// The issue's body: the bugs past the mark oldest first, then those that wait, apart, each LISTED at most.
export function body(s, mark) {
  const rows = list => [...list.slice(0, LISTED).map(row), ...(list.length > LISTED ? [`- and ${list.length - LISTED} more`] : [])];
  return [
    `These bugs stand open past the mark of ${mark} days with no fix in flight, oldest first (\`roles/shared/inbox.md\`, "Bugs don't wait"; #2222):`,
    ...rows(s.past),
    ...(s.waiting.length ? ["", "Past the mark too, but their state says they wait, so they count toward nothing:", ...rows(s.waiting)] : []),
    ...(s.unread ? ["", `Not counted: ${unreadOf(s.unread)}.`] : []),
    "",
    "The session that takes this issue, or the orchestrator, starts their fixes oldest first, as `tasks/bugs.md` says. It decides only their order, and whether one is in truth a feature (relabelled) or already fixed (closed by the commit that fixed it). No bug is closed by hand to meet the mark, and no fix passes a gate for its age. The look closes this issue once no bug that counts stands past the mark.",
  ].join("\n");
}

// The scheduled look's reader (look.mjs, DUE): its issue, its body null where no bug that counts stands past the mark,
// so the look closes it, and `unread` where the bugs or the open pull requests could not be read, so it stands as it
// is; an opener whose right was not read keeps no issue open, as none of theirs is counted, and is said in the body and
// the state report's line. The fixes in flight are read from the open pull requests the look lists (`pulls`); `issues`, the look's reach,
// and `owner`, its owner's account, as bugsOf takes them.
export function dueIssue({ repo, manifest, pulls, owner = "", issues = true }, root = process.cwd(), read = r => bugsOf(r, root, { issues, owner }), now = Date.now()) {
  if (!readable(repo, root, issues)) return null;
  if (pulls === null || pulls === undefined) return { title: TITLE, body: null, unread: NO_PULLS };
  const mark = markOf(root, manifest);
  let bugs;
  try { bugs = read(repo); } catch (e) { return { title: TITLE, body: null, unread: `the open bugs could not be read: ${String(e?.message ?? e).slice(0, 200)}` }; }
  const s = sorted(bugs, inFlight(pulls), mark, now);
  if (s.past.length) return { title: TITLE, owner: false, body: body(s, mark) };
  return { title: TITLE, body: null };
}

function main(argv) {
  const i = argv.indexOf("--repo"), repo = i >= 0 ? argv[i + 1] : undefined, issues = !argv.includes("--files");
  if (!aRepository(repo)) { console.error(ownMend`No repository was named. Mend: run node ${asNamed(import.meta.url)} --repo <owner>/<name>.`); return 1; }
  const mark = markOf(".", null), s = sorted(bugsOf(repo, ".", { issues }), inFlight(pullsOf(repo)), mark);
  console.log(line(s, mark));
  for (const b of s.past) console.log(`  ${row(b).slice(2)}`);
  for (const b of s.waiting) console.log(`  (waits) ${row(b).slice(2)}`);
  return 0;
}

if (started(import.meta.url)) process.exitCode = main(process.argv.slice(2));
