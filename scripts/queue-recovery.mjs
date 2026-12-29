// From the project root: node core/scripts/queue-recovery.mjs OWNER/REPO ISSUE < records.json
// Give one JSON array of already available GitHub REST issues, pulls, issue comments or
// commits for that repository (pages allowed). No fetching. Keep the input and output
// within their permitted audience. A record can locate evidence but cannot verify it.
import tty from "node:tty";
import { CURRENT, closes } from "./done-when.mjs";
import { aCommit, aRepository } from "./guards.mjs";
import { uniqueJson } from "./json-keys-read.mjs";
import { guard } from "./mend.mjs";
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

function thread({ number: n, state, body, title, comments, pull_request }, path, root) {
  check(Number.isSafeInteger(n) && ISSUE.test(String(n)) && ["open", "closed"].includes(state));
  check(path === "issues/" + n || path === "pulls/" + n);
  check(text(title) && (body === null || text(body)));
  check(comments === undefined || (Number.isSafeInteger(comments) && comments >= 0));
  if (pull_request !== undefined) check(pathOf(pull_request?.url, root) === "pulls/" + n);
  const kind = pull_request || path.startsWith("pulls/") ? "PR" : "issue";
  return { n, kind, state, title, body: body ?? "", comments };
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

// A slash between citations separates a shared row. Split before testing the
// project so the digits in #12/owner/name#13 cannot become part of the owner.
const citation = /(?:[\w.-]+\/[\w.-]+|_*)#\d{1,9}(?!\d)_*/u;
const sharedRow = new RegExp(String.raw`(?<![\w./&-])${citation.source}(?:/${citation.source})+`, "gu");

function localNumbers(content, repo) {
  const separate = content.replace(sharedRow, row => row.replace(/(#\d+_*)\//gu, "$1 "));
  // A foreign name ending in "-" or "." can otherwise leave an apparent bare number.
  const local = separate.replace(/(?<![\w./-])([\w./-]+\/[\w.-]+)#(?=\d)/gu, (_, project) => {
    // Markdown can put emphasis underscores before the owner. Keep the repository name intact.
    const name = project.toLowerCase();
    return name === repo || name.replace(/^_+/u, "") === repo ? "#" : " ";
  });
  const bare = local.replace(/(?<![\w./&-])_+(?=#\d{1,9}_*(?!\w))/gu, "");
  return new Set(named(bare));
}

// Advance past the query in one pass. A closing parenthesis outside a balanced
// pair ends a parenthesized destination. In an angle autolink it is query text.
function* links(content) {
  const link = /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:issues|pull)\/([1-9]\d{0,8})\b/giu;
  const fragment = /#issuecomment-([1-9]\d{0,19})\b/iyu;
  for (let match; (match = link.exec(content));) {
    const angled = content[match.index - 1] === "<";
    let depth = 0;
    if (content[link.lastIndex] === "?") {
      while (link.lastIndex < content.length) {
        const ch = content[link.lastIndex];
        if (/[#\s<>]/u.test(ch) || (!angled && ch === ")" && !depth)) break;
        if (ch === "(") depth++;
        if (ch === ")") depth--;
        link.lastIndex++;
      }
    }
    fragment.lastIndex = link.lastIndex;
    yield [match[1], match[2], fragment.exec(content)?.[1]];
  }
}

// One edge either way from the requested thread, including any of its older comments.
// No transitive expansion: e.g. one queue PR may mention dozens of independent issues.
function leads(rows, repo, target) {
  const threads = new Set([target]), anchors = new Set(), mentions = new Set();
  for (const row of rows) {
    const content = row.title ? row.title + "\n" + row.body : row.body;
    const refs = localNumbers(content, repo);
    for (const [project, n, id] of links(content)) {
      if (project.toLowerCase() !== repo) continue;
      refs.add(Number(n));
      if (id && (row.n === target || Number(n) === target)) anchors.add("#" + n + ":" + id);
    }
    if (row.n === target) {
      for (const n of refs) if (n) threads.add(n);
    }
    if (refs.has(target)) {
      mentions.add(row);
      if (row.n) threads.add(row.n);
    }
    check(threads.size <= MOST && anchors.size <= MOST);
  }
  return { threads, anchors, mentions };
}

// When a list would be cut, put exact links before mentions and neutral records.
// Break ties by number so reversing pages cannot hide a different lead.
function ranked(items, rank, number) {
  if (items.length <= SHOWN) return items;
  return items.sort((a, b) => rank(a) - rank(b) || number(a) - number(b));
}

function show(items) {
  const extra = items.length - SHOWN;
  return items.slice(0, SHOWN).join(", ") + (extra > 0 ? " and " + extra + " more" : "");
}

function pullMarkers(body, target) {
  const markers = [];
  if (parts(body).has(target)) markers.push("partial words");
  if (closes(body).includes("#" + target)) markers.push("closing words");
  if (handedOff(body)) markers.push("hand-off marker");
  return markers;
}

function showNotes(notes, mentions, linked) {
  if (!notes.length) return "";
  const label = note => note.id + (mentions.has(note) ? " (mention)" : "") + (note.body.includes(CURRENT) ? " (current text marker)" : "");
  const exact = notes.filter(note => linked.has(note)).map(note => note.id);
  return ": " + show(notes.map(label)) + (exact.length ? " | linked: " + show(exact) : "");
}

function discussion(rows, n, target, mentions, linked) {
  const head = rows.find(r => r.n === n && r.kind);
  const notes = ranked(rows.filter(r => r.n === n && r.id),
    note => linked.has(note) ? 0 : mentions.has(note) ? 1 : 2, note => note.id);
  const flags = [head ? head.kind + " " + head.state : "record not supplied"];
  if (head && mentions.has(head)) flags.push("mention");
  if (head?.kind === "PR") flags.push(...pullMarkers(head.body, target));
  const expected = head?.comments;
  if (notes.length || expected !== 0) {
    const mismatch = expected !== undefined && expected !== notes.length;
    flags.push("comments " + notes.length + " of " + (expected ?? "unknown") + (mismatch ? " (count mismatch)" : ""));
  }
  return "#" + n + " " + flags.join(", ") + showNotes(notes, mentions, linked);
}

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
  return commits.filter(c => mentions.has(c) || adjacent.has(c)).map(c =>
    c.sha + (mentions.has(c) ? " mention" : " adjacent") + (namesNext(c.body) ? " (Next marker)" : ""));
}

function report(rows, repo, target) {
  const { threads, anchors, mentions } = leads(rows, repo, target);
  const commits = rows.filter(r => r.sha), candidates = work(commits, mentions);
  const out = [`Input: ${rows.length} records (${commits.length} commits). Candidate links for #${target} only. Verify the checkout matches the supplied project.`];
  const linked = new Set(), priority = new Set();
  for (const row of rows) {
    if (row.id && anchors.delete("#" + row.n + ":" + row.id)) {
      linked.add(row);
      priority.add(row.n);
    }
  }
  const ordered = ranked([...threads], n => n === target ? 0 : priority.has(n) ? 1 : 2, n => n);
  for (const n of ordered.slice(0, SHOWN)) out.push(discussion(rows, n, target, mentions, linked));
  if (threads.size > SHOWN) out.push((threads.size - SHOWN) + " more threads not shown.");
  if (anchors.size) out.push("Linked comments not supplied: " + show([...anchors]));
  out.push("Commit candidates: " + (show(candidates) || "none found in supplied messages") + ".");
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
    return { status: 1, out: own`FAIL: unreadable or conflicting records. Mend: give one JSON array on stdin with 1 to 500 distinct GitHub REST issues, pulls, issue comments or commits from this project (4 MiB, 500 links at most). Check missing evidence directly` };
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
