// An orchestrator's read-only wake report (roles/orchestrator.md, "A stalled lane").
// Commit age is a clue only for own non-Dependabot lanes without a reported state
// (--states maps PR numbers or branches to STATES, tasks/ways.md). Oldest first,
// flag missing Hand-off: and Next: (tasks/tools.md). Read review loops and changed
// waits independently. The orchestrator decides what to do, keeping owner holds.
//
//   node core/scripts/stalled.mjs [--hours N] [--repo owner/name] [--states <file>]
//   node core/scripts/stalled.mjs --inventory [--repo owner/name]
import { execFileSync } from "node:child_process";
import path from "node:path";
import { REPO } from "./core-cost.mjs";
import { aCommit, aRepository, jsonWithin, parseBounded } from "./guards.mjs";
import { readOwn } from "./own-read.mjs";
import { labelName, read } from "./queue.mjs";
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

// Bare callers supply their own dates. The two reports verify the host's head first.
export function stalled(pulls, now, hours, states = null) {
  return ages(pulls, now, hours, states, p => p.at).lanes;
}

const headDate = p => p.headMatched === true && aCommit(p.sha) ? p.at : null;

export function laneAges(pulls, now, hours, states = null) {
  return ages(pulls, now, hours, states, headDate);
}

// Direct callers of the daily advisory can supply a date and a SHA for checks.
// Every host row carries a match result, even if the lookup could not be made.
export function idleAges(pulls, now, hours) {
  return ages(pulls, now, hours, null, p => "headMatched" in p ? headDate(p) : p.at);
}

// A commit dated after the observation cannot establish activity or elapsed time.
function observedTime(date, now) {
  const at = timeOf(date);
  return at > now ? null : at;
}

function ages(pulls, now, hours, states, dateOf) {
  const lanes = [], skipped = { fork: 0, Dependabot: 0, "unknown source": 0, "unread time": 0 };
  let measured = 0;
  for (const p of pulls) {
    if (!p.own) { skipped[p.own === false ? "fork" : "unknown source"]++; continue; }
    if (stateOf(p, states)) continue;
    if (String(p.ref).startsWith("dependabot/")) { skipped.Dependabot++; continue; }
    const at = observedTime(dateOf(p), now);
    if (at === null) { skipped["unread time"]++; continue; }
    measured++;
    const waited = (now - at) / 3600000;
    if (waited > hours) lanes.push({ ...p, waited });
  }
  return { lanes: lanes.sort((a, b) => b.waited - a.waited), measured, skipped };
}

// A title or a branch's name as it may be printed: no control characters.
const plain = text => String(text ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, " ");

function nextNotice(lane) {
  if (lane.stepUnread) return "; could not read the next step from the newest non-merge commit";
  return namesNext(lane.message) ? "" : "; its newest commit that is no merge names no next step";
}

// Pass laneAges for inventory. A bare list assumes all unreported lanes were measured.
export function print(result, open, hours, given = []) {
  const bare = Array.isArray(result), lanes = bare ? result : result.lanes;
  const scope = bare ? `${open} open` : `${open} open PR row${open === 1 ? "" : "s"} read`;
  const said = given.length ? [`As the way reports, not judged by the clock: ${given.length} of ${scope}`, ...given.map(l => `  #${l.number} ${plain(l.ref)}: ${l.state} (${plain(l.title)})`)] : [];
  let heading;
  if (open && !bare) {
    const gaps = Object.entries(result.skipped).filter(([, count]) => count)
      .map(([why, count]) => `${count} ${why}${count !== 1 && why !== "Dependabot" ? "s" : ""}`);
    heading = `Head commit age measured for ${result.measured} of ${scope}, ${lanes.length} over ${hours} h.`;
    if (gaps.length) heading += ` Skipped ${gaps.join(", ")}.`;
  } else heading = lanes.length ? `Stalled, no push for over ${hours} h: ${lanes.length} of ${scope}`
    : `No lane stalled: ${scope}, none ${given.length ? "of the rest " : ""}without a push for over ${hours} h.`;
  return [heading,
    ...lanes.map(l => `  #${l.number} ${plain(l.ref)}: ${l.waited.toFixed(1)} h since ${l.at} (${plain(l.title)})${handedOff(l.body) ? "" : "; no hand-off note"}${nextNotice(l)}`), ...said].join("\n");
}

// A recent default branch commit or matching recent head commit suffices. Otherwise an unread head
// leaves activity unknown. Callers supplying dates directly omit both head identity fields.
export function goesOn({ pulls, latest = null, now, hours = 24 }) {
  const since = now - hours * 3600000;
  const merged = observedTime(latest, now);
  if (merged !== null && merged > since) return true;
  let unread = latest !== null && merged === null;
  for (const p of pulls) {
    if (p.own === false) continue;
    const direct = !("sha" in p) && !("headMatched" in p);
    const at = observedTime(direct ? p.at : headDate(p), now);
    if (p.own !== true || at === null) unread = true;
    else if (at > since) return true;
  }
  return unread ? undefined : false;
}

// The work standing still (roles/orchestrator.md, "Never held back in silence"; #471): the *progress file*'s next line,
// as its readers read it (queue.mjs's `read`, given `closed`: a closed issue's line skipped, one held for the owner, or
// waiting, outside its `after`, on anything open or on a hold, not taken), where no work went on (goesOn) and no notice is open (`notices`,
// the titles of the open issues that the orchestrator's account opened; one that opens NOTICE is its word to the owner
// that it holds builders back). Only the candidate issues on that line, or null where the work goes on, a notice says
// why it does not, or no line could be taken. Undefined means eligibility or activity was uncertain.
export const NOTICE = "Builders held back for usage";
export function standingStill({ queue, closed, pulls, notices, now, latest = null, hours = 24 }) {
  if (notices.some(t => String(t).startsWith(NOTICE))) return null;
  const active = goesOn({ pulls, latest, now, hours });
  if (active) return null;
  const { next, unread } = read(String(queue ?? ""), closed);
  if (!next) return unread ? undefined : null;
  return active === undefined ? undefined : next.issues;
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
export function openPulls(repo, api, { allowUnreadHead = false } = {}) {
  const pulls = paged(api, openRoute(repo), `.[] | ${PULL_ROW} + [.base.sha] | @json`, OPEN_PAGES)
    .map(([number, title, ref, sha, from, draft, body, labels, base, trunk, baseSha]) => ({
      number, title, ref, sha, headMatched: false, baseSha, firstParents: [], own: aRepository(from) ? from.toLowerCase() === repo.toLowerCase() : null, draft, body: body === null ? "" : body, labels, base: base ?? "", trunk: trunk ?? "",
    }));
  for (const p of pulls) if (p.own && aCommit(p.sha)) newestCommit(p, repo, api, allowUnreadHead);
  return pulls;
}

// Check the reply before length and @tsv can turn missing fields into a root or an empty message.
const COMMIT_ROW = `if (.parents | type) == "array" and (.commit.message | type) == "string" and (.sha | type) == "string"
  and (.parents == [] or ((.parents[0] | type) == "object" and (.parents[0].sha | type) == "string"))
  then ([.commit.committer.date, (.parents | length), .parents[0].sha, .sha] | @tsv) + "\\n" + .commit.message
  else [.commit.committer.date, null, null, (.sha | strings)] | @tsv end`;

function newestCommit(p, repo, api, allowUnreadHead) {
  let sha = p.sha;
  p.stepUnread = true;
  for (let step = 0; step < MERGES_SKIPPED + 1; step++) {
    let answer;
    try { answer = api(`repos/${repo}/commits/${sha}`, COMMIT_ROW); } catch (e) {
      if (step === 0 && !allowUnreadHead) throw e;
      break; // Reports keep an unread head. A failed parent leaves the verified head intact.
    }
    const [head, ...message] = answer.split("\n");
    const [at, parents, first, actual, ...extra] = head.split("\t");
    const matched = actual === sha && !extra.length;
    if (step === 0) { p.at = at; p.headMatched = matched; }
    p.message = message.join("\n");
    if (!matched || !message.length) break;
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
  const pulls = openPulls(repo, api, { allowUnreadHead: true }), comments = new Map(), now = Date.now();
  console.log(print(laneAges(pulls, now, hours, states), pulls.length, hours, reported(pulls, states)));
  console.log(loopLines(loops(repo, api, pulls, repo.split("/")[0], comments), plain));
  const { report, unread } = waitFacts(repo, pulls, now, { comments });
  if (report) console.log(`${report}\nCheck each PR's remaining work, holds and proof. Activity and worker state alone cannot establish delivery.`);
  if (unread) console.log(unread);
}

if (started(import.meta.url)) main(process.argv.slice(2));
