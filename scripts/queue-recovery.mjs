// From the project root: node core/scripts/queue-recovery.mjs OWNER/REPO ISSUE < records.json
// Give one JSON array of already available GitHub REST issues, pulls, issue comments or
// commits for that repository (pages allowed). No fetching. Keep the input and output
// within their permitted audience. A record can locate evidence but cannot verify it.
import tty from "node:tty";
import { CURRENT, closes } from "./done-when.mjs";
import { aCommit, aRepository } from "./guards.mjs";
import { uniqueJson } from "./json-keys-read.mjs";
import { guard } from "./mend.mjs";
import { timeOf } from "./moment.mjs";
import { own } from "./own-mend.mjs";
import { inputText, MIB, ownText } from "./own-read.mjs";
import { named, parts } from "./pr-line.mjs";
import { command, LARGEST, placed } from "./queue.mjs";
import { SHOWN } from "./queue-form.mjs";
import { handedOff, namesNext } from "./stalled.mjs";
import { parseWireCounts } from "./usage.mjs";

const BYTES = 4 * MIB, MOST = 500, ISSUE = /^[1-9]\d{0,8}$/u;
const text = value => typeof value === "string" && value.length <= 65536;
function check(ok) {
  if (!ok) throw new TypeError();
}

// Bind records by repository and canonical API endpoint, never by an ID alone.
function pathOf(url, root) {
  check(typeof url === "string" && url.length <= 256 && url.toLowerCase().startsWith(root));
  return url.slice(root.length);
}

function item(row, path, root) {
  if (path.startsWith("commits/")) {
    const { sha, commit, parents } = row;
    check(aCommit(sha) && path === "commits/" + sha && text(commit?.message));
    check(Array.isArray(parents) && parents.every(p => aCommit(p?.sha) && p.sha !== sha));
    return { sha, body: commit.message, parents: parents.map(p => p.sha) };
  }
  if (path.startsWith("issues/comments/")) {
    const { id, body } = row, at = pathOf(row.issue_url, root);
    check(Number.isSafeInteger(id) && id > 0 && path === "issues/comments/" + id && text(body));
    const ref = /^issues\/([1-9]\d{0,8})$/u.exec(at);
    check(ref);
    return { id, body, n: Number(ref[1]) };
  }
  return thread(row, path, root);
}

// An unmerged pull can still carry a test merge SHA. Keep only consistent reports.
function mergeMarker({ merged, merged_at, merge_commit_sha: sha }) {
  if (merged === true && timeOf(merged_at) !== null && aCommit(sha)) return "reported merged as " + sha;
  if (merged === false && merged_at === null && (sha === null || aCommit(sha))) return "reported unmerged";
}

function thread(row, path, root) {
  const { number: n, state, body, title, comments, pull_request, head } = row;
  check(Number.isSafeInteger(n) && ISSUE.test(String(n)) && ["open", "closed"].includes(state));
  const pull = path === "pulls/" + n;
  check(path === "issues/" + n || pull);
  check(text(title) && (body === null || text(body)));
  check(comments === undefined || (Number.isSafeInteger(comments) && comments >= 0));
  if (pull_request !== undefined) check(pathOf(pull_request?.url, root) === "pulls/" + n);
  const kind = pull_request || pull ? "PR" : "issue";
  const tip = pull && aCommit(head?.sha) ? head.sha : "unknown";
  const merge = pull && state === "closed" && mergeMarker(row);
  return { n, kind, state, title, body: body ?? "", comments, tip, merge };
}

function records(raw, repo) {
  check(typeof raw === "string" && Buffer.byteLength(raw) <= BYTES && uniqueJson(raw, 24));
  const { value, invalid } = parseWireCounts(raw, new Set(["number", "id", "comments"]));
  check(Array.isArray(value) && value.length <= MOST);
  const rows = value.flat();
  check(rows.length && rows.length <= MOST);
  const root = "https://api.github.com/repos/" + repo + "/", keys = new Set();
  return rows.map(row => {
    check(!invalid?.has(row));
    const record = item(row, pathOf(row.url, root), root);
    const key = "sha" in record ? record.sha : "id" in record ? "comment:" + record.id : "#" + record.n;
    check(!keys.has(key));
    keys.add(key);
    return record;
  });
}

// A row separator can follow several closing delimiters, as in [label](<url>).
const separator = /^[)>*_`~]*[ \t]*(?:[/~\u2010-\u2014\u2212\u2026-]|\.{2,3}|(?:up +to|to|through|thru|till|until)(?=[ \t]))[ \t]*/iu;

// A query can contain balanced parentheses and escaped punctuation. In angle
// brackets a closing parenthesis is ordinary text even without an opening one.
function linkBoundary(content, at, opening, stop, limit = content.length) {
  const angled = opening === "<";
  let depth = 0;
  while (at < limit) {
    const ch = content[at];
    if (/[\s<>]/u.test(ch) || ch === stop || (!angled && ch === ")" && !depth)) break;
    if (!depth && ch === opening && /[*_`~]/u.test(ch)) {
      if (separator.test(content.slice(at + 1))) break;
      while (/[*_`~]/u.test(content[at])) at++;
      continue;
    }
    if (ch === "\\" && /[()\\]/u.test(content[at + 1])) at++;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    at++;
  }
  return at;
}

// A trailing slash, query and fragment belong to the same destination.
// In particular, /#27 is not a new row entry until the link has closed.
function destination(content, at, opening, emphasis, limit) {
  const enclosed = opening === "<" || opening === "(";
  const valid = complete(content, at, emphasis);
  if (content[at] === "/" && /[?#]/u.test(content[at + 1])) at++;
  if (content[at] === "?") at = linkBoundary(content, at, opening, "#", limit);
  const fragment = /#issuecomment-([1-9]\d{0,19})/iyu;
  fragment.lastIndex = at;
  const anchor = fragment.exec(content);
  let id;
  if (anchor && complete(content, fragment.lastIndex, emphasis)) {
    id = anchor[1];
    at = fragment.lastIndex;
  }
  // A following Markdown label can start a separate link after a bare URL.
  if (enclosed || /[#/.-]/u.test(content[at])) at = linkBoundary(content, at, opening, enclosed ? null : "[", limit);
  return { end: at, valid, id };
}

// Read the whole qualifier, never the local-looking end of a path. Only a
// complete citation (even a foreign one) can introduce a row separator.
function qualifier(gap, previous, web) {
  const row = previous && separator.exec(gap);
  const token = gap.slice(row ? row[0].length : 0).split(/[^\w./&*`~\\-]/u).at(-1);
  const project = token.replace(/^[*_`~]+/u, "").toLowerCase();
  if (project && (web || !aRepository(project))) return null;
  const emphasis = /^[*`~]*_/u.test(token) || (row && previous.emphasis && !row[0].includes("_"));
  return { project, emphasis };
}

function complete(content, at, emphasis) {
  if (emphasis && content[at] === "_") {
    while (content[at] === "_") at++;
    return !/^\w/u.test(content.slice(at, at + 1));
  }
  return !/^[.-]?\w/u.test(content.slice(at, at + 2));
}

// Leave a written citation for the next iteration. Consume a bare range end
// as syntax only, so the following separator starts a fresh qualification.
function shorthand(content, at, emphasis) {
  const row = (emphasis || content[at] !== "_") && separator.exec(content.slice(at));
  if (row) {
    const next = at + row[0].length, tail = content.slice(next);
    if (/^(?:_+[^\w\s.-]|[\w.-]+\/[\w.-]+#\d|_*https:\/\/github\.com\/)/iu.test(tail)) return { end: at, valid: true };
    const bare = /^\d{1,9}(?!\d)/u.exec(tail);
    if (bare) {
      const end = next + bare[0].length;
      if (complete(content, end, emphasis)) return { end, valid: true };
    }
  }
  return { end: at, valid: complete(content, at, emphasis) };
}

// Walk simple single-line labels once, independently of the citations inside.
// An issue in the label remains a lead. Its query must stop before the closing
// bracket so the destination is still scanned, even in [url?q=1](<url>).
function labelReader(content) {
  const labels = /\[[^[\]\r\n]*\]\(<?/gu;
  let label = labels.exec(content);
  return at => {
    while (label && labels.lastIndex < at) label = labels.exec(content);
    if (!label || at <= label.index) return {};
    if (at === labels.lastIndex) {
      const start = label.index;
      label = labels.exec(content);
      return { start, next: label?.index };
    }
    return { limit: labels.lastIndex - (label[0].endsWith("<") ? 3 : 2) };
  };
}

// A labelled link can sit in prose or touch the next label. Check the
// outside of the complete link, keeping attached words and paths out.
function separated(content, from, to, { start, next }) {
  const before = start === undefined ? /\s/u : /[\s():;,"'“‘]/u;
  if (from && !before.test(content[from - 1])) return false;
  if (start !== undefined) {
    while (/[)"'”’]/u.test(content[to])) to++;
  }
  if (/[.,;:!?]/u.test(content[to])) to++;
  return to === next || to === content.length || /\s/u.test(content[to]);
}

// Only a whole web destination, including its paired delimiters. A hash in a
// path, label or redirect parameter is not a direct link to that revision.
function commitDestination({ input: content, index }, at, label) {
  const { start, limit } = label;
  const angled = content[index - 1] === "<";
  const wrapped = content[index - Number(angled) - 1] === "(";
  const from = start ?? index - Number(angled) - Number(wrapped);
  if (content[at] === "/") at++;
  if (/[?#]/u.test(content[at])) at = linkBoundary(content, at, angled ? "<" : "(", null, limit);
  const close = (angled ? ">" : "") + (wrapped ? ")" : "");
  const valid = limit === undefined && content.startsWith(close, at)
    && separated(content, from, at + close.length, label);
  return { valid, end: at };
}

function collectRevision(match, label, repo, revisions) {
  const link = commitDestination(match, match.index + match[0].length, label);
  if (link.valid && match[1].toLowerCase() === repo) revisions?.add(match[3].toLowerCase());
  return link.end;
}

// Walk disjoint gaps and queries. A numeric URL fragment cannot start a new
// citation. Keep exact comment IDs as text, even beyond safe integer range.
function* citations(content, repo, revisions) {
  const readLabel = labelReader(content);
  const start = /#\d+|https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:(?:issues|pull)\/([1-9]\d{0,8})|commit\/([a-f0-9]{40}))/giu;
  let end = 0, previous = null;
  for (let match; (match = start.exec(content));) {
    const label = readLabel(match.index);
    if (match[3]) {
      end = start.lastIndex = collectRevision(match, label, repo, revisions);
      previous = null;
      continue;
    }
    const gap = content.slice(end, match.index);
    const adjacent = end && end === match.index;
    // Keep one character of context for the closing verb's word boundary.
    const from = Math.max(0, end - 1);
    const prefix = qualifier(gap, previous, match[1]);
    const n = match[2] ?? named(match[0])[0];
    const citation = match[1]
      ? destination(content, start.lastIndex, content[match.index - 1], prefix?.emphasis, label.limit)
      : shorthand(content, start.lastIndex, prefix?.emphasis);
    // Even a rejected URL owns its tail. Never search inside it for local IDs.
    end = start.lastIndex = citation.end;
    previous = null;
    if (!prefix || !n || adjacent || !citation.valid) continue;
    previous = prefix;
    const project = match[1]?.toLowerCase() ?? (prefix.project || repo);
    // Only the gap ending in this bare reference can carry its closing words.
    if (project === repo) yield [Number(n), citation.id, match[1] || prefix.project ? "" : content.slice(from, end)];
  }
}

const closingWords = (body, target) => closes(body).includes("#" + target);

function collectCitations(row, repo, target, anchors, closing, revisions) {
  const content = row.title ? row.title + "\n" + row.body : row.body;
  const refs = new Set();
  for (const [n, id, phrase] of citations(content, repo, row.n === target ? revisions : null)) {
    refs.add(n);
    if (row.sha && n === target && !closing.has(row) && closingWords(phrase, target)) closing.add(row);
    if (id && (row.n === target || n === target)) anchors.add("#" + n + ":" + id);
  }
  return refs;
}

// One edge either way from the requested thread, including any of its older comments.
// No transitive expansion: e.g. one queue PR may mention dozens of independent issues.
function leads(rows, repo, target) {
  const threads = new Set([target]), anchors = new Set(), mentions = new Set(), closing = new Set();
  const revisions = new Set();
  for (const row of rows) {
    const refs = collectCitations(row, repo, target, anchors, closing, revisions);
    if (row.n === target) {
      for (const n of refs) if (n) threads.add(n);
    }
    if (refs.has(target)) {
      mentions.add(row);
      if (row.n) threads.add(row.n);
    }
    check(threads.size <= MOST && anchors.size <= MOST);
  }
  return { threads, anchors, mentions, closing, revisions };
}

// When a list would be cut, put exact links before mentions and neutral records.
// Break ties by identifier so reversing pages cannot hide a different lead.
function ranked(items, rank, compare) {
  if (items.length <= SHOWN) return items;
  return items.sort((a, b) => rank(a) - rank(b) || compare(a, b));
}

function show(items) {
  const extra = items.length - SHOWN;
  return items.slice(0, SHOWN).join(", ") + (extra > 0 ? " and " + extra + " more" : "");
}

// A linked ID can have 20 digits. Keep the text intact when ordering by number.
function showReferences(refs) {
  if (refs.length > SHOWN) refs.sort(new Intl.Collator("en", { numeric: true }).compare);
  return show(refs);
}

function pullMarkers(body, target) {
  const markers = [];
  if (parts(body).has(target)) markers.push("partial words");
  if (closingWords(body, target)) markers.push("closing words");
  if (handedOff(body)) markers.push("hand-off marker");
  return markers;
}

const currentMarker = note => note.body.includes(CURRENT);

function showNotes(notes, mentions, linked) {
  if (!notes.length) return "";
  const label = note => note.id + (mentions.has(note) ? " (mention)" : "") + (currentMarker(note) ? " (current text marker)" : "");
  const section = (title, matches) => {
    const ids = notes.filter(matches).map(note => note.id);
    return ids.length ? " | " + title + ": " + show(ids) : "";
  };
  const omitted = notes.slice(SHOWN), mention = note => mentions.has(note);
  return ": " + show(notes.map(label)) + section("linked", note => linked.has(note))
    + (omitted.some(mention) ? section("mentions", mention) : "")
    + (omitted.some(currentMarker) ? section("current text markers", currentMarker) : "");
}

function discussion(rows, n, target, mentions, linked, heads) {
  const head = rows.find(r => r.n === n && r.kind);
  const notes = ranked(rows.filter(r => r.n === n && r.id),
    note => linked.has(note) ? 0 : mentions.has(note) ? 1 : 2, (a, b) => a.id - b.id);
  const flags = [head ? head.kind + " " + head.state : "record not supplied"];
  if (head && mentions.has(head)) flags.push("mention");
  if (head?.kind === "PR") {
    flags.push(...pullMarkers(head.body, target));
    if (head.merge) flags.push(head.merge);
    heads.push("#" + n + " " + head.tip);
  }
  const expected = head?.comments;
  if (notes.length || expected !== 0) {
    const mismatch = expected !== undefined && expected !== notes.length;
    flags.push("comments " + notes.length + " of " + (expected ?? "unknown") + (mismatch ? " (count mismatch)" : ""));
  }
  return "#" + n + " " + flags.join(", ") + showNotes(notes, mentions, linked);
}

const nextMarker = c => namesNext(c.body) ? " (Next marker)" : "";

// Only immediate neighbours, never across a merge or a known fork. Even a single
// visible child may be unrelated: the supplied records need not include every branch.
function work(commits, mentions) {
  const children = new Map(), adjacent = new Set();
  for (const c of commits) for (const p of c.parents) children.set(p, (children.get(p) ?? 0) + 1);
  const linear = new Map(commits.filter(c => c.parents.length <= 1).map(c => [c.sha, c]));
  for (const child of linear.values()) {
    const parent = linear.get(child.parents[0]);
    if (!parent || children.get(parent.sha) !== 1) continue;
    if (mentions.has(parent)) adjacent.add(child);
    if (mentions.has(child)) adjacent.add(parent);
  }
  const candidates = commits.filter(c => mentions.has(c) || adjacent.has(c));
  return ranked(candidates, c => mentions.has(c) ? 0 : 1, (a, b) => a.sha.localeCompare(b.sha)).map(c =>
    c.sha + (mentions.has(c) ? " mention" : " adjacent") + nextMarker(c));
}

function showLinkedCommits(out, commits, revisions) {
  if (!revisions.size) return;
  const supplied = [];
  for (const { sha } of commits) if (revisions.delete(sha)) supplied.push(sha);
  if (supplied.length) out.push("Linked commits supplied: " + show(supplied.sort()) + ".");
  if (revisions.size) out.push("Linked commits not supplied: " + show([...revisions].sort()) + ".");
  out.push("Verify linked commits, relevance and delivery separately.");
}

function showOmittedPulls(out, rows, omitted, target) {
  const pulls = rows.filter(r => r.kind === "PR" && omitted.has(r.n)).sort((a, b) => a.n - b.n);
  const ids = matches => pulls.filter(matches).map(r => "#" + r.n);
  const open = ids(r => r.state === "open"), closing = ids(r => closingWords(r.body, target));
  if (open.length) out.push("Omitted PRs supplied as open: " + show(open) + ".");
  if (closing.length) out.push(`Omitted PRs with closing words for #${target}: ${show(closing)}.`);
  if (open.length || closing.length) out.push("Verify current state, intended closure and delivery at the source.");
}

function report(rows, repo, target) {
  const { threads, anchors, mentions, closing, revisions } = leads(rows, repo, target);
  const commits = rows.filter(r => r.sha), candidates = work(commits, mentions);
  const out = [`Input: ${rows.length} records (${commits.length} commits). Candidate links for #${target} only. Verify the checkout matches the supplied project.`];
  const linked = new Set(), priority = new Set();
  for (const row of rows) {
    if (row.id && anchors.delete("#" + row.n + ":" + row.id)) {
      linked.add(row);
      priority.add(row.n);
    }
  }
  const ordered = ranked([...threads], n => n === target ? 0 : priority.has(n) ? 1 : 2, (a, b) => a - b);
  const heads = [];
  for (const n of ordered.slice(0, SHOWN)) out.push(discussion(rows, n, target, mentions, linked, heads));
  if (heads.length) {
    out.push("Supplied PR heads: " + heads.join(", ") + ".");
    out.push("Verify the source repository (possibly a fork), current head, target branch, merge result and delivery separately.");
  }
  const omitted = new Set(ordered.slice(SHOWN));
  if (omitted.size) {
    out.push(omitted.size + " more threads not shown.");
    showOmittedPulls(out, rows, omitted, target);
    const markers = rows.filter(r => r.id && omitted.has(r.n) && currentMarker(r)).map(r => "#" + r.n + ":" + r.id);
    if (markers.length) out.push("Current text markers in omitted threads: " + showReferences(markers));
  }
  if (anchors.size) out.push("Linked comments not supplied: " + showReferences([...anchors]));
  showLinkedCommits(out, commits, revisions);
  out.push("Commit candidates: " + (show(candidates) || "none found in supplied messages") + ".");
  // Ordinary mentions can fill the candidate list ahead of a closing reference.
  if (closing.size) {
    const ids = [...closing].map(c => c.sha + nextMarker(c)).sort();
    out.push(`Commit closing words for #${target}: ${show(ids)}.`);
    out.push("Check scope, intended target branch, commit ancestry and resulting issue state at the source.");
  }
  out.push("Only direct #number or project links and immediate commit neighbours. Matches can be incidental. Other history unknown. Verify authority, later decisions, holds, branch contents and proof per part before closure or rebuilding.");
  return out.join("\n");
}

function localQueue() {
  const at = placed(undefined, true);
  return at.fail ? null : ownText(at.file, { bound: LARGEST });
}

export function recover(args, read, queue = localQueue) {
  const [repo, issue] = args;
  if (args.length !== 2 || !aRepository(repo) || repo.length > 140 || typeof issue !== "string" || !ISSUE.test(issue))
    return { status: 1, out: own`FAIL: invalid source. Mend: use queue-recovery.mjs OWNER/REPO ISSUE with one local issue number (1 to 9 digits)` };
  let result;
  try {
    const project = repo.toLowerCase();
    result = report(records(read(), project), project, Number(issue));
  } catch {
    return { status: 1, out: own`FAIL: unreadable or conflicting records. Mend: give one JSON array on stdin with 1 to 500 distinct GitHub REST issues, pulls, issue comments or commits from this project (4 MiB, 500 related threads and 500 comment links at most). Check missing evidence directly` };
  }
  let trace;
  try { trace = command("--trace", { read: queue }, [issue]); } catch { /* Unavailable progress file. */ }
  const location = trace?.status === 0 ? trace.out : "Queue unavailable or no readable lines. Check the project and progress file directly.";
  return { status: 0, out: location + "\n" + result };
}

export function readRecords() {
  // Opening process.stdin can make a pipe nonblocking before the synchronous read.
  return tty.isatty(0) ? "" : inputText({ bound: BYTES });
}

if (guard(import.meta.url)) {
  const result = recover(process.argv.slice(2), readRecords);
  (result.status ? console.error : console.log)(result.out);
  process.exitCode = result.status;
}
