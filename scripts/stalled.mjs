// The stalled lanes (roles/orchestrator.md, "A stalled lane"; core archive 200): run in a project's clone on every
// wake of its orchestrator, it reads the repository's open pull requests (gh, page by page) and the time of each one's
// newest commit, prints obsolete waits and lists lanes with no push for longer than the given hours (HOURS unless --hours
// says otherwise), oldest first, so that no session's word that a lane is "running" stands in for the clock, each
// marked where its description holds no hand-off note (tasks/tools.md, "A change of tool loses nothing"; #306), the
// line "Hand-off:" the fresh builder reads first, and where its newest commit that is no merge names no next step (tasks/tools.md, "Each
// pushed commit names its next step"; #1505, point 1), the line "Next:" of that commit's message. Pull requests from a fork and Dependabot's own are no lanes and are
// left out. Where the way the sessions run through reports their states (tasks/ways.md, "A session's state is read
// where the way gives it"; #397), --states names a JSON file of each lane's pull request number or branch to its state,
// one of STATES: a lane given there is printed by that state and never judged by the clock. Then it names each lane at
// its fourth round of review or past it (tasks/reviews.md, point 6, "Loops end by themselves"; #1182), with the mend
// and the files a finding of such a round names that are unchanged since an earlier round (review-rounds.mjs, loopOf),
// and each lane with a round asked after one that found nothing blocking (tasks/reviews.md, point 5, "Cleared reviews
// end the edits"; afterCleared), for the orchestrator to ask its builder why. It prints one line when none has stalled and one when none is in a loop, reads only, posts nothing and always exits
// 0 where it could read: what to do with a stalled lane stays the orchestrator's. gh and Node's own modules.
//
//   node core/scripts/stalled.mjs [--hours N] [--repo owner/name] [--states <file>]
//   node core/scripts/stalled.mjs --inventory [--repo owner/name]
import { execFileSync } from "node:child_process";
import path from "node:path";
import { REPO } from "./core-cost.mjs";
import { aCommit, aRepository, jsonWithin, parseBounded } from "./guards.mjs";
import { readOwn } from "./own-read.mjs";
import { read } from "./queue.mjs";
import { reviewEvents } from "./review-comments.mjs";
import { LOOP, afterCleared, loopLines, loopOf, roundHeads } from "./review-rounds.mjs";
import { BODY_BYTES, HAND_OFF, branchOf, commentTime, waitFacts } from "./wait-facts.mjs";
import { timeOf } from "./moment.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

export { HAND_OFF };
export const handedOff = body => HAND_OFF.test(typeof body === "string" ? body : "");

// A commit message's next step: a line that opens "Next:" and names something.
export const NEXT = /^Next: *\S/mu;
export const namesNext = message => NEXT.test(typeof message === "string" ? message : "");

// How long a lane may go without a push before it counts as stalled, unless --hours says otherwise.
export const HOURS = 3;

// The states a way reports of a session, and how large a file of them may be.
export const STATES = ["working", "blocked", "waiting"];
const STATES_MAX = 1 << 20;

// The states a way reported, as `text` gives them (a JSON object of a pull request's number or a branch to one of
// STATES): a Map of each key to its state, or { problem } saying what is wrong and its mend.
export function readStates(text) {
  const mend = ownMend`Mend: write the file as one JSON object of each lane's pull request number or branch to ${STATES.slice(0, -1).join(", ")} or ${STATES.at(-1)}, as the way reports it, and no larger than ${STATES_MAX} bytes`;
  const { value, problem } = jsonWithin(text, { bound: STATES_MAX, what: "the states given", mend });
  if (problem) return { problem };
  if (!value || typeof value !== "object" || Array.isArray(value)) return { problem: `the states given are no JSON object. ${mend}` };
  const out = new Map();
  for (const [key, state] of Object.entries(value)) {
    if (!STATES.includes(state)) return { problem: `the state of ${JSON.stringify(plain(key).slice(0, 200))} is ${JSON.stringify(state)?.slice(0, 200)}, none of ${STATES.join(", ")}. ${mend}` };
    out.set(key, state);
  }
  return out;
}

// The states in the file at `file`, as readStates() reads them, or { problem } where the file cannot be read.
export function statesIn(file) {
  let text;
  try { text = readOwn(file, { root: path.dirname(file), bound: STATES_MAX }); } catch {
    return { problem: ownMend`--states needs a file after it that can be read, of at most ${STATES_MAX} bytes: ${plain(file ?? "(none)")}. Mend: give the path of the file the way's states were written to` };
  }
  return readStates(text);
}

// The state `states` (readStates()'s Map) gives a lane, by its number or its branch, or undefined.
const stateOf = (p, states) => states?.get(String(p.number)) ?? (p.ref == null ? undefined : states?.get(String(p.ref)));

// The lanes, as stalled() takes them, whose state the way reported (`states`), each with it, in their numbers' order.
export function reported(pulls, states) {
  return pulls.filter(p => p.own && stateOf(p, states)).map(p => ({ ...p, state: stateOf(p, states) })).sort((a, b) => a.number - b.number);
}

// The lanes, given as { number, title, ref, own (its branch is in this repository), at (its newest commit) }, that have
// had no push for longer than `hours` at `now`, oldest first, each with how long it has waited; a lane whose state the
// way reported (`states`) is never judged by the clock.
export function stalled(pulls, now, hours, states = null) {
  return pulls
    .filter(p => p.own && !String(p.ref).startsWith("dependabot/") && timeOf(p.at) !== null && !stateOf(p, states))
    .map(p => ({ ...p, waited: (now - timeOf(p.at)) / 3600000 }))
    .filter(p => p.waited > hours)
    .sort((a, b) => b.waited - a.waited);
}

// A title or a branch's name as it may be printed: no control characters.
const plain = text => String(text ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, " ");

function nextNotice(lane) {
  if (lane.stepUnread) return "; could not read the next step from the newest non-merge commit";
  return namesNext(lane.message) ? "" : "; its newest commit that is no merge names no next step";
}

export function print(lanes, open, hours, given = []) {
  const said = given.length ? [`As the way reports, not judged by the clock: ${given.length} of ${open} open`, ...given.map(l => `  #${l.number} ${plain(l.ref)}: ${l.state} (${plain(l.title)})`)] : [];
  if (!lanes.length) return [`No lane stalled: ${open} open, none ${given.length ? "of the rest " : ""}without a push for over ${hours} h.`, ...said].join("\n");
  return [`Stalled, no push for over ${hours} h: ${lanes.length} of ${open} open`,
    ...lanes.map(l => `  #${l.number} ${plain(l.ref)}: ${l.waited.toFixed(1)} h since ${l.at} (${plain(l.title)})${handedOff(l.body) ? "" : "; no hand-off note"}${nextNotice(l)}`), ...said].join("\n");
}

// Whether work went on in the last `hours` (a day by default) at `now`: a push to a pull request of the repository's
// own (a fork's counts for nothing), or `latest`, the default branch's newest commit, a merge among them.
export const goesOn = ({ pulls, latest = null, now, hours = 24 }) =>
  [...pulls.filter(p => p.own).map(p => p.at), latest].some(at => timeOf(at) !== null && now - timeOf(at) < hours * 3600 * 1000);

// The work standing still (roles/orchestrator.md, "Never held back in silence"; #471): the *progress file*'s next line,
// as its readers read it (queue.mjs's `read`, given `closed`: a closed issue's line skipped, one held for the owner, or
// waiting, outside its `after`, on anything open or on a hold, not taken), where no work went on (goesOn) and no notice is open (`notices`,
// the titles of the open issues that the orchestrator's account opened; one that opens NOTICE is its word to the owner
// that it holds builders back). The issue numbers that line names first, or null where the work goes on, a notice says
// why it does not, or no line could be taken.
export const NOTICE = "Builders held back for usage";
export function standingStill({ queue, closed, pulls, notices, now, latest = null, hours = 24 }) {
  if (notices.some(t => String(t).startsWith(NOTICE)) || goesOn({ pulls, latest, now, hours })) return null;
  return read(String(queue ?? ""), closed).next?.issues ?? null;
}

// How many merge commits at a branch's head openPulls steps back over to find a commit's message that is no merge's.
export const MERGES_SKIPPED = 10;

export const OPEN_PAGES = 50;
const PAGES = 30;
const PAGE_BYTES = 64 * (1 << 20);
const openRoute = repo => `repos/${repo}/pulls?state=open`;
// A missing body projects as false. GitHub's explicit null says the pull request has no description.
const PULL_ROW = '[.number, .title, .head.ref, .head.sha, .head.repo.full_name, .draft, (if has("body") then .body else false end), (.labels | if type == "array" then map(if type == "object" then .name else null end) else null end), .base.ref, .base.repo.default_branch]';

// Keep the head's time and the last message read. Only a known non-merge can settle Next:.
// Only the unbroken first-parent links witnessed on those same reads can prove an older hand-off.
export function openPulls(repo, api) {
  const pulls = paged(api, openRoute(repo), `.[] | ${PULL_ROW} + [.base.sha] | @json`, OPEN_PAGES)
    .map(([number, title, ref, sha, from, draft, body, labels, base, trunk, baseSha]) => ({
      number, title, ref, sha, baseSha, firstParents: [], own: aRepository(from) ? from.toLowerCase() === repo.toLowerCase() : null, draft, body: body === null ? "" : body, labels, base: base ?? "", trunk: trunk ?? "",
    }));
  for (const p of pulls) if (p.own && aCommit(p.sha)) newestCommit(p, repo, api);
  return pulls;
}

// Check the reply before length and @tsv can turn missing fields into a root or an empty message.
const COMMIT_ROW = `if (.parents | type) == "array" and (.commit.message | type) == "string" and (.sha | type) == "string"
  and (.parents == [] or ((.parents[0] | type) == "object" and (.parents[0].sha | type) == "string"))
  then ([.commit.committer.date, (.parents | length), .parents[0].sha, .sha] | @tsv) + "\\n" + .commit.message
  else [.commit.committer.date] | @tsv end`;

function newestCommit(p, repo, api) {
  let sha = p.sha;
  p.stepUnread = true;
  for (let step = 0; step < MERGES_SKIPPED + 1; step++) {
    let answer;
    try { answer = api(`repos/${repo}/commits/${sha}`, COMMIT_ROW); } catch (e) {
      if (step === 0) throw e;
      break; // (a parent that cannot be read: the message read so far stands)
    }
    const [head, ...message] = answer.split("\n");
    const [at, parents, first, actual, ...extra] = head.split("\t");
    if (step === 0) p.at = at;
    p.message = message.join("\n");
    if (actual !== sha || extra.length || !message.length) break;
    if (parents === "0") { p.stepUnread = first !== ""; break; }
    if (!aCommit(first)) break;
    if (p.firstParents.length === step && ["1", "2"].includes(parents)) p.firstParents.push(first);
    if (parents === "1") { p.stepUnread = false; break; }
    const count = /^[1-9]\d*$/u.test(parents) ? Number(parents) : NaN;
    if (!(count >= 2)) break;
    sha = first;
  }
}

// The rows of a list GitHub gives a page at a time, through `api` as openPulls takes it, each row a line of JSON that
// `jq` writes unless a reader is given for the whole page; up to `most` pages.
/** @param {(text: string, page: number) => any[]} [readPage] */
export function paged(api, route, jq, most = PAGES, readPage = text => text.split("\n").filter(Boolean).map(l => parseBounded(l))) {
  const rows = [];
  for (let page = 1; page <= most; page++) {
    const got = readPage(api(`${route}${route.includes("?") ? "&" : "?"}per_page=100&page=${page}`, jq), page);
    rows.push(...got);
    if (got.length < 100) break;
  }
  return rows;
}

function inventoryPage(text, page) {
  if (typeof text !== "string" || Buffer.byteLength(text) > PAGE_BYTES) throw new Error(`open pull request page ${page} exceeds the 64 MiB limit or is unreadable`);
  let rows;
  try { rows = parseBounded(text); } catch { throw new Error(`open pull request page ${page} is no JSON`); }
  if (!Array.isArray(rows) || rows.length > 100) throw new Error(`open pull request page ${page} is no list of up to 100 pull requests`);
  if (page === OPEN_PAGES && rows.length === 100) throw new Error(`the open pull request list may continue past ${OPEN_PAGES} pages`);
  return rows;
}

const labelName = name => typeof name === "string" && /^[^\u0000-\u001f\u007f-\u009f]{1,50}$/u.test(name) && name === name.trim();

function descriptionFacts(body, labels, { waitsOn, issuesOf, createHash }) {
  const description = body === null ? "" : typeof body === "string" && Buffer.byteLength(body) <= BODY_BYTES ? body : null;
  const wait = description === null ? null : waitsOn(description);
  const needsOwner = Array.isArray(labels) && labels.every(labelName) ? labels.includes("needs-owner") : null;
  return {
    wait: wait?.said.length > 200 ? { ...wait, said: wait.said.slice(0, 200), truncated: true } : wait,
    handOff: description === null ? null : handedOff(description),
    declaredIssues: description === null ? null : issuesOf(description),
    needsOwner, ownerMismatch: description === null || needsOwner === null ? null : needsOwner !== (wait?.kind === "the owner"),
    bodyHash: description === null ? null : createHash("sha256").update(description).digest("hex"),
  };
}

// Metadata for every open PR, ordered by number for comparison. Issue references are the description's first three
// as issuesOf reads them. A null hash marks an unread body. With a hash, null wait means the line is absent and a
// null wait kind means it was unrecognised. Label disagreement is unknown where the body or labels were unread.
// Separate page responses can omit a PR that stays open while other PRs move. See pagination before using absence.
export async function openInventory(repo, api) {
  const [{ BASE_FORM, repoInForm, waitsOn }, { issuesOf }, { createHash }] = await Promise.all([
    import("./pr-waits.mjs"), import("./owner-yes.mjs"), import("node:crypto"),
  ]);
  const seen = new Set();
  let pages = 0;
  const summarize = row => {
    if (!Array.isArray(row) || row.length !== 10 || !Number.isSafeInteger(row[0]) || row[0] < 1) throw new Error("the open pull request list contains a malformed row");
    const [number, , ref, sha, from, draft, body, labels, base] = row;
    if (seen.has(number)) throw new Error(`the open pull request list repeats #${number}`);
    seen.add(number);
    const headRepo = typeof from === "string" && repoInForm(from) ? from : null;
    return {
      number, ref: branchOf(ref), base: branchOf(base), sha: typeof sha === "string" && BASE_FORM.test(sha) ? sha : null, headRepo,
      draft: typeof draft === "boolean" ? draft : null,
      ...descriptionFacts(body, labels, { waitsOn, issuesOf, createHash }),
    };
  };
  const jq = `if type == "array" then map(if .state == "open" then ${PULL_ROW} else null end) else null end | @json`;
  const pulls = paged(api, openRoute(repo), jq, OPEN_PAGES, (text, page) => {
    pages = page;
    return inventoryPage(text, page).map(summarize);
  }).sort((a, b) => a.number - b.number);
  return { pulls, pagination: { pages, mayOmitOpenPulls: pages > 1 } };
}

// The files changed from `sha` to `head` (git diff <sha> <head>), read from GitHub's comparison of the two, or null
// where it cannot tell: `sha` is not behind `head` alone (a branch rewritten), or the comparison holds GitHub's most,
// 300 files, or more. A file renamed counts under both its names.
export function changedSince(repo, api, sha, head) {
  let got;
  try { got = parseBounded(api(`repos/${repo}/compare/${sha}...${head}`, '[.status, .behind_by, (.files | length), [.files[] | .filename, (.previous_filename // empty)]] | @json')); } catch { return null; }
  const [status, behind, count, files] = Array.isArray(got) ? got : [];
  return ["ahead", "identical"].includes(status) && behind === 0 && count < 300 && Array.isArray(files) ? new Set(files) : null;
}

// The lanes, as openPulls gives them, at round LOOP of review or past it (tasks/reviews.md, point 6, "Loops end by
// themselves"; #1182), each with loopOf's answer, or a problem where its comments, commits or files could not be read;
// and those, in a loop or not, with a round asked after one that found nothing blocking (`after`, afterCleared's).
// The reviews counted are those review-record.mjs counts, posted by `owner`'s account or Codex's. Reads only.
export function loops(repo, api, pulls, owner, times = null) {
  const out = [];
  for (const p of pulls.filter(p => p.own && !String(p.ref).startsWith("dependabot/") && /^[0-9a-f]{40}$/.test(p.sha))) {
    try {
      const user = '{login: .user.login, type: .user.type}';
      const rows = 'if type == "array" then .[] else null end';
      const comments = paged(api, `repos/${repo}/issues/${p.number}/comments`, `${rows} | {at: .created_at, user: ${user}, body} | @json`);
      const inline = paged(api, `repos/${repo}/pulls/${p.number}/comments`, `${rows} | {in_reply_to_id, at: .created_at, commit_id, original_commit_id, path, user: ${user}, body} | @json`);
      times?.set(p.number, commentTime(comments, inline, PAGES * 100));
      const commits = paged(api, `repos/${repo}/pulls/${p.number}/commits`, ".[] | {sha, at: .commit.committer.date, parents: [.parents[] | {sha}]} | @json", 3);
      const events = reviewEvents(comments, inline, owner);
      const heads = roundHeads(events, commits), after = afterCleared(heads);
      if (heads.length < LOOP) {
        if (after.length) out.push({ number: p.number, title: p.title, rounds: heads.length, after });
        continue;
      }
      const own = new Set(paged(api, `repos/${repo}/pulls/${p.number}/files`, ".[] | .filename | @json"));
      const kept = events.map(e => ({ ...e, files: (e.files ?? []).filter(f => own.has(f)) }));
      out.push({ number: p.number, title: p.title, ...loopOf(kept, commits, sha => changedSince(repo, api, sha, p.sha)), after });
    } catch (e) { out.push({ number: p.number, title: p.title, problem: String(e.message ?? e).split("\n")[0].slice(0, 200) }); }
  }
  return out;
}

function main(args) {
  const fail = msg => { console.error(`FAIL: ${msg}`); process.exit(1); };
  const at = args.indexOf("--repo"), h = args.indexOf("--hours"), st = args.indexOf("--states");
  if (at >= 0 && !REPO.test(args[at + 1] ?? "")) fail("--repo needs owner/name after it");
  const states = st >= 0 ? statesIn(args[st + 1]) : null;
  if (states?.problem) fail(states.problem);
  const hours = h >= 0 ? Number(args[h + 1]) : HOURS;
  if (!(hours > 0 && hours <= 168)) fail("--hours needs a number of hours above 0 and up to 168 after it");
  let repo = at >= 0 ? args[at + 1] : process.env.GITHUB_REPOSITORY;
  if (!repo) try {
    repo = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(gitExec(["remote", "get-url", "origin"], { encoding: "utf8" }).trim())?.[1];
  } catch { /* (no origin) */ }
  if (!REPO.test(repo ?? "")) fail("the repository is not known: give --repo owner/name, or run in a clone of it");
  const inventory = args.includes("--inventory");
  const api = (path, jq) => execFileSync("gh", ["api", path, "--jq", jq], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: PAGE_BYTES, timeout: inventory ? 30000 : undefined });
  if (inventory) {
    const read = (...params) => {
      try { return api(...params); } catch { throw new Error("could not read the open pull requests from GitHub"); }
    };
    openInventory(repo, read).then(rows => console.log(JSON.stringify(rows))).catch(e => fail(e.message));
    return;
  }
  reportLanes(repo, api, hours, states);
}

function reportLanes(repo, api, hours, states) {
  const pulls = openPulls(repo, api), comments = new Map(), now = Date.now();
  console.log(print(stalled(pulls, now, hours, states), pulls.length, hours, reported(pulls, states)));
  console.log(loopLines(loops(repo, api, pulls, repo.split("/")[0], comments), plain));
  const { report, unread } = waitFacts(repo, pulls, now, { comments });
  if (report) console.log(report);
  if (unread) console.log(unread);
}

if (started(import.meta.url)) main(process.argv.slice(2));
