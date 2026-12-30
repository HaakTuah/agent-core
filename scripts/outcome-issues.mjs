// Issue evidence for the outcomes. A repeated listing need only agree on the facts a measure uses.
import { isDeepStrictEqual } from "node:util";
import { timeOf } from "./moment.mjs";
import { LABEL, corrections, labelled, same } from "./outcomes.mjs";

const id = n => Number.isSafeInteger(n) && n > 0;
const agreed = values => values.every(v => v === values[0]) ? values[0] : null;
const completed = i => i.state === "closed" && i.state_reason === "completed";
export const identicalVersions = rows => rows.every(row => isDeepStrictEqual(rows[0], row));

// Queue membership comes from events, independently of bug status and filing date.
function duration(rows, result) {
  if (!rows.some(completed)) return;
  const first = rows[0], dates = rows.filter(completed).map(i => timeOf(i.closed_at)), end = agreed(dates);
  const done = rows.every(completed) && end !== null;
  if (done) result.done.push(first);
  else result.unread.queued.push(dates);
  const bug = agreed(rows.map(i => labelled(i, "bug")));
  if (bug === false) return;
  const start = agreed(rows.map(i => timeOf(i.created_at)));
  if (bug && done && start !== null && start <= end) result.bugs.push({ at: first.created_at, closed: first.closed_at });
  else result.unread.live.push(dates);
}

export function issueFacts(issues) {
  const groups = Map.groupBy(issues.filter(i => !i?.pull_request), i => i?.number);
  const result = { groups, byIssue: new Map(), done: [], bugs: [], threads: [], unread: { live: [], queued: [] } };
  for (const [number, rows] of groups) {
    if (!id(number)) continue;
    result.byIssue.set(number, agreed(rows.map(i => labelled(i, "bug", LABEL))));
    duration(rows, result);
    if (rows.some(i => labelled(i, LABEL) && i.comments !== 0)) result.threads.push(number);
  }
  return result;
}

// PR discussions and issues share comment IDs. Keep only the thread number for each
// ID, including those seen on a page before the budget interrupted a longer read.
// Pruning also compares the verified owner notes with later repository listings.
export function noteIndex(onVerified = undefined) {
  const threads = new Map(), shared = new Set();
  function add(issue, number) {
    if (!id(number)) return;
    if (threads.has(number) && threads.get(number) !== issue) shared.add(number);
    threads.set(number, issue);
  }
  return { add, shared, issueOf: number => threads.get(number), onVerified };
}

// Withhold disputed copies before selecting authors or inferring links.
export function noteListings(comments, index = noteIndex()) {
  const byIssue = Map.groupBy(comments, c => c.issue);
  for (const c of comments) index.add(c.issue, c.id);
  return issue => {
    const rows = byIssue.get(issue) ?? [], notes = rows.filter(c => !index.shared.has(c.id));
    return { versions: Map.groupBy(notes, c => c.id), conflict: notes.length !== rows.length };
  };
}

// The listing counts every author, but only the owner's declarations can supply evidence.
function threadNotes({ versions, conflict }, owner) {
  const notes = [], anonymous = [];
  let invalid = conflict, unread = false, count = 0;
  for (const [number, rows] of versions) {
    if (id(number)) count++;
    else if (number !== undefined) invalid = true;
    if (rows.some(c => typeof c.login !== "string" || !c.login.trim())) { unread = true; continue; }
    if (!rows.some(c => same(c.login, owner))) continue;
    const note = rows[0];
    if (!id(number) || !identicalVersions(rows)) {
      invalid = true;
      if (number === undefined && rows.length === 1) anonymous.push(note);
    } else if (timeOf(note.at) === null || typeof note.body !== "string") unread = true;
    else notes.push(note);
  }
  return { notes, anonymous, invalid, unread, count };
}

// A thread read in full may supply an inferred link. In the rest, keep explicit links and kinds.
function thread(issue, comments, owner, missed) {
  const { notes, anonymous, invalid, unread, count } = threadNotes(comments, owner);
  const login = issue.user?.login;
  const readable = typeof login === "string" && login.trim() && timeOf(issue.created_at) !== null
    && (issue.body === null || issue.body === undefined || typeof issue.body === "string");
  if (!readable) issue = { ...issue, user: null, body: "" };
  const incomplete = !readable || invalid || unread || missed || (issue.comments !== undefined && issue.comments !== count);
  const found = corrections([issue], notes, owner, !incomplete);
  // Older callers also inspect unnumbered notes in the listing. Never use these in measures.
  const raw = anonymous.length ? corrections([issue], [...notes, ...anonymous], owner, false) : found;
  return { found, raw, invalid, incomplete, notes };
}

export function reconcile(groups, comments, owner, missed = new Set(), index) {
  const notesOf = noteListings(comments, index);
  const records = [], observed = [], raw = [], filings = [];
  let invalidOrConflicting = 0, incomplete = false;
  for (const [number, rows] of groups) {
    const membership = agreed(rows.map(i => i && labelled(i, LABEL)));
    if (membership === false) continue;
    if (!membership || !id(number) || !identicalVersions(rows)) {
      incomplete = true;
      if (rows.some(i => i && labelled(i, LABEL))) invalidOrConflicting++;
      continue;
    }
    const got = thread(rows[0], notesOf(number), owner, missed.has(number));
    if (got.incomplete) incomplete = true;
    else {
      filings.push(rows[0]);
      index?.onVerified?.(rows[0], got.notes);
    }
    if (got.invalid) invalidOrConflicting++;
    else records.push(...got.found);
    observed.push(...got.found);
    raw.push(...got.raw);
  }
  return { raw, filings, evidence: { records, observed, incomplete, invalidOrConflicting } };
}
