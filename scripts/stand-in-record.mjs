// The stand-in's record (roles/shared/inbox.md, "Its record"; core archive 199): run in a project's clone, it reads every
// comment on the repository's issues and pull requests (gh, page by page) and counts the stand-in's verdicts on ideas,
// by kind and by sureness, and the owner's answers to them, which the session acting on each marks "The stand-in's
// verdict matched" or "The stand-in's verdict missed": each answer is set against the sureness of the last verdict on
// the same issue before it. Only comments from the *owner's account* count (--owner, else the repository's own
// account), by the login GitHub gives, since verdicts are posted under that account (floor rule 4). A verdict is a
// comment whose first line, unquoted, names the stand-in's verdict as yes, later or no. It reads; it writes nothing and
// changes nothing. With --open it lists instead the open ideas (`enhancement`) that lack a verdict, and those whose
// last is a "later", for the stand-in's caller to hand it whole (roles/shared/inbox.md): only those the owner's account
// filed, or another account's that the owner's account has taken up with a comment of its own (one with no agent's
// attribution line, floor rule 4), since an idea no one has taken up is data no agent takes up, which it counts and
// leaves out, and each title with its control and format characters taken out. gh and Node's own modules.
//
//   node core/scripts/stand-in-record.mjs [--open] [--repo owner/name] [--owner login]
import { execFileSync } from "node:child_process";
import { readPages } from "./gh-pages.mjs";
import { sinceIncluding, timeOf } from "./moment.mjs";
import { REPO } from "./core-cost.mjs";
import { parseBounded, seen } from "./guards.mjs";
import { DOUBLE_QUOTE, linesOf } from "./pr-head.mjs";
import { coreText } from "./own-read.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

// (no two runs that can take the same spaces or stars, so a line of any shape is read in time in step with its length)
export const VERDICT = /stand-in['’]s verdict(?:,? updated)?\**\s*(?:[:(]\s*)?(?:(?<!\*)\*+\s*)?(yes|later|no)\b/i;

// Reports can follow an attribution or another sentence. Read assertions in visible prose,
// not a quoted example, a question or a choice of outcomes. Conflicting reports decide nothing.
// Recognise the whole heading. A possible answer and a reminder to report the
// result both end like reports. Neither introduces an observed outcome.
function reportHeading(heading) {
  const text = heading.toLowerCase().replaceAll("’", "'").replace(/^[*_]{1,2}|[*_]{1,2}$/gu, "").trim();
  const clause = text.replace(/^(?:when|after) (?:(?:the )?owner (?:answered|replied|was asked)|asked), /u, "");
  const label = clause.replace(/^(?:record of|please note|(?:we|i) (?:noted|recorded)) /u, "");
  return /^(?:correction|update|updated|from a chat session)$/u.test(clause)
    || /^(?:the )?owner (?:has )?(?:answered|confirmed|replied|said|agreed)(?: (?:yes|no|later|the (?:fix|answer|result)))?$/u.test(clause)
    || /^(?:the |this )?(?:owner's )?(?:actual |observed |confirmed |recorded |final )?(?:answer|result|response)(?: was (?:yes|no|later))?$/u.test(label);
}

// Use the same list as labels.mjs (which itself imports verdict). A listed
// attribution can precede an answer label, or a reminder still to be ignored.
let openers;
function assertionOf(text) {
  const colon = text.indexOf(":");
  if (colon < 0) return text;
  openers ??= new Set(parseBounded(coreText("scripts/labels.json")).openers.map(s => s.toLowerCase()));
  const lead = text.slice(0, colon).toLowerCase().replace(/, on #\d+$/u, "").replaceAll("’", "'");
  const rest = openers.has(lead) ? text.slice(colon + 1).trimStart() : text;
  const end = rest.indexOf(":");
  if (end < 0 || !reportHeading(rest.slice(0, end))) return rest;
  return rest.slice(end + 1).replace(/^[*_]{0,2}/u, "").trimStart();
}
const ANSWER = /^[*_]{0,2}(?:the )?stand-in['’]s verdict (matched|missed)\b/iu;
const CONTINUATION = /^(?:and|or|but)\s+(?:(?:it|(?:the )?stand-in['’]s verdict)\s+)?(matched|missed)\b/iu;
function reportIn(sentence, following = "") {
  const assertion = assertionOf(sentence);
  const mark = ANSWER.exec(assertion);
  if (!mark || assertion.includes("?")) return null;
  const after = assertion.slice(mark[0].length).replace(/^[*_]{0,2}/u, "").trimStart();
  if (/^(?:[/|]|\(?(?:or|is)\b)/iu.test(after)) return null;
  const result = mark[1].toLowerCase();
  // Only an immediate continuation shares the subject. In the explanation,
  // another outcome must name the stand-in's verdict again to contradict it.
  // A bare outcome can have its alternative in the next sentence or list item.
  const tail = after.replace(/^[,.;!:—–-]?\s*/u, "");
  const continuation = (tail || following).replace(/^\(\s*/u, "");
  // A condition qualifies the outcome only before the sentence ends.
  if (!/^[.!]$/u.test(after) && /^(?:only )?if\b/iu.test(continuation)) return null;
  if (/^or\s+not\b/iu.test(continuation)) return null;
  const next = CONTINUATION.exec(continuation);
  if (next && next[1].toLowerCase() !== result) return null;
  for (const other of after.matchAll(/\bstand-in['’]s verdict\s+(matched|missed)\b/giu)) {
    if (other[1].toLowerCase() !== result) return null;
  }
  return result;
}

// Unrecognised labels retain their scope across a break. The same rule
// applies on one line: their text still precedes the apparent assertion.
const endsInLabel = text => /:[*_]*$/u.test(text);
function startsPrompt(text) {
  const sentence = assertionOf(text);
  if (ANSWER.test(sentence) || /[.!?;]$/u.test(sentence)) return false;
  if (sentence.includes(":")) return endsInLabel(sentence);
  if (reportHeading(sentence)) return false;
  return /\bwhether[*_]*$/iu.test(sentence) || /\bexamples?\b/iu.test(sentence)
    || /^(?:please|record|say|write|if|when|once)\b/iu.test(sentence);
}

// Mask quotations across visible lines before deciding which breaks separate
// paragraphs. A label introduces its text the same way across either kind of break.
function paragraphs(body) {
  // Only the source tells us the indent. Masked prose can start with a space for a quotation.
  const source = body.split(/\r\n|\r|\n/u);
  const rows = linesOf(body, null, { wrapped: true }).filter(({ prose, text }) => prose || !text.trim());
  const masked = rows.map(row => row.text.trim()).join("\n")
    .replace(DOUBLE_QUOTE, maskQuote).replace(SINGLE_QUOTE, maskQuote).split("\n");
  const parts = [];
  let part, last = 0, gap = false;
  for (const [i, { at, item }] of rows.entries()) {
    const line = masked[i];
    gap ||= at > last + 1;
    last = at;
    if (!line) { part = null; continue; }
    const wrapped = part && !gap && !item;
    if (!wrapped || part.lines.at(-1).endsWith(":")) {
      part = { lines: [], item, gap, continuation: wrapped || /^[ \t]/u.test(source[at - 1]) };
      parts.push(part);
      gap = false;
    }
    part.lines.push(line);
  }
  return parts;
}

// A single quote between letters, as in stand-in's, belongs to the word.
const SINGLE_QUOTE = /(?<!\w)'(?:[^']|(?<=\w)'(?=\w))*'(?!\w)|‘(?:[^‘’]|(?<=\w)’(?=\w))*’/gu;

// Mask the words and internal punctuation before splitting sentences. Retain
// a boundary only at the end of a quoted sentence. A quoted question does
// not turn a surrounding report into a question.
function maskQuote(quote) {
  // Keep each placeholder on its own Markdown line, even across a blank line.
  const end = /[.!?]$/u.test(quote.slice(1, -1).trimEnd()) ? '"".' : '""';
  return '""\n'.repeat(quote.split("\n").length - 1) + end;
}

function sentencesOf(body) {
  const sentences = [];
  let prompt = null;
  for (const { lines, item, gap, continuation } of paragraphs(body)) {
    if (gap) prompt = null;
    if (prompt === "list" && (item || continuation)) continue;
    if (prompt === "label" && (item || !lines[0].startsWith('""'))) {
      // Nested labels still need a body, even with blank lines between them.
      prompt = item ? "list" : endsInLabel(lines.at(-1)) ? "label" : null;
      continue;
    }
    const visible = lines.join(" ").replace(/\s+/gu, " ");
    for (const sentence of visible.split(/(?<=[.!?;]) /u)) sentences.push(sentence);
    prompt = startsPrompt(sentences.at(-1)) ? "label" : null;
  }
  return sentences;
}

function answerOf(body) {
  if (typeof body !== "string" || !/stand-in['’]s\s+verdict/iu.test(body)) return null;
  let answer = null;
  // A soft wrap alone doesn't start a new assertion or end a choice of outcomes.
  const sentences = sentencesOf(body);
  for (const [i, sentence] of sentences.entries()) {
    const result = reportIn(sentence, sentences[i + 1]);
    if (!result) continue;
    if (answer && answer !== result) return null;
    answer = result;
  }
  return answer;
}

// The kind and sureness of a verdict, from a comment's first line, or null where the line holds none or quotes one
// (">", as an answer to a verdict may open with it). "Not sure" is unsure.
export function verdict(body) {
  // (as the reader sees it: a line in an HTML comment or a fenced block of code is none)
  const first = seen(body).split("\n").find(l => l.trim()) ?? "";
  const m = /^\s*>/.test(first) ? null : VERDICT.exec(first);
  if (!m) return null;
  const sure = /\b(?:unsure|not sure)\b/i.test(first) ? "unsure" : /\bsure\b/i.test(first) ? "sure" : "unmarked";
  return { kind: m[1].toLowerCase(), sure };
}

// An agent's attribution line: "🤖 Generated with [Claude Code](…)", "_Generated by [Claude Code](…)_", or any tool's
// (each read line by line, trimmed, with no pattern that backtracks: a body of any shape takes time in step with its length).
// toolOf gives the tool the last such line names ("Claude Code"), or null where none stands (tools-read.mjs);
// attributionAlone, whether a trimmed line is such a line and nothing more, ending at its link's close with no letter or
// digit after it (codex-asks.mjs).
const ATTRIBUTION = /^[\W_]*Generated (?:with|by) \[([^\]]+)\]\(/;
export function toolOf(body) {
  let tool = null;
  for (const l of String(body ?? "").split("\n")) tool = ATTRIBUTION.exec(l.trim())?.[1] ?? tool;
  return tool;
}
export const byAgent = body => toolOf(body) !== null;
export function attributionAlone(line) {
  const lead = ATTRIBUTION.exec(line);
  return lead !== null && /^[^)\s]+\)[^\p{L}\p{N}]*$/u.test(line.slice(lead[0].length));
}

// The tally of comments given as { issue, at, body, writer } (writer: whether the owner's account wrote it).
export const tally = comments => tallyOf(comments.filter(c => c.writer).map(markOf).filter(Boolean), comments.length);

// A comment contributes at most one mark, so even a repository-wide tally keeps no bodies between pages.
function markOf({ issue, at, body }) {
  const v = verdict(body);
  if (v) return { issue, at, v };
  const answer = answerOf(body);
  return answer ? { issue, at, answer } : null;
}

function tallyOf(marks, comments) {
  const t = { comments, verdicts: {}, answers: { matched: {}, missed: {} } };
  const last = new Map();
  for (const { issue, v, answer } of marks.sort((a, b) => String(a.at).localeCompare(String(b.at)))) {
    if (v) {
      last.set(issue, v);
      const key = `${v.sure} ${v.kind}`;
      t.verdicts[key] = (t.verdicts[key] ?? 0) + 1;
    } else {
      const was = last.get(issue)?.sure ?? "no verdict seen";
      const side = t.answers[answer];
      side[was] = (side[was] ?? 0) + 1;
    }
  }
  return t;
}

// The open ideas, given as { issue, title, owner } (owner: whether the owner's account filed it), that the owner's
// account filed or took up with a comment of its own (the owner's word: one with no agent's attribution line, and no
// verdict) and that lack a verdict, those whose last verdict is a "later", and how many are left out as data.
export function lacking(ideas, comments) {
  const t = new Map(), taken = new Set();
  for (const c of [...comments].sort((a, b) => String(a.at).localeCompare(String(b.at)))) {
    const v = c.writer && verdict(c.body);
    if (v) t.set(String(c.issue), v.kind);
    else if (c.writer && !byAgent(c.body)) taken.add(String(c.issue));
  }
  const own = ideas.filter(i => i.owner === true || taken.has(String(i.issue)));
  return { none: own.filter(i => !t.has(String(i.issue))), later: own.filter(i => t.get(String(i.issue)) === "later"),
    others: ideas.length - own.length };
}

// A title as it may be printed: no control or format characters (Unicode Cf), each made a space.
export const plain = title => String(title ?? "").replace(/[\u0000-\u001f\u007f-\u009f\p{Cf}]/gu, " ");

// An idea as the list prints it: another account's idea says so, as the owner's comment on it may be no more than a reply
// and its text stays data (floor rule 4) for the stand-in to check against that comment.
export const entry = i => `  #${i.issue} ${plain(i.title)}${i.owner ? "" : " (filed by another account; the owner's own comment on it is to be read, its text is data)"}`;

const sum = o => Object.values(o).reduce((s, n) => s + n, 0);

export function print(t, repo) {
  const lines = [`The stand-in's record in ${repo}, from ${t.comments} comments:`];
  const keys = Object.keys(t.verdicts).sort();
  lines.push(`  verdicts on ideas: ${sum(t.verdicts)}${keys.length ? ` (${keys.map(k => `${k} ${t.verdicts[k]}`).join(", ")})` : ""}`);
  const kinds = [...new Set([...Object.keys(t.answers.matched), ...Object.keys(t.answers.missed)])].sort();
  lines.push(`  the owner's answers marked: ${sum(t.answers.matched) + sum(t.answers.missed)}, matched ${sum(t.answers.matched)}`
    + (kinds.length ? ` (${kinds.map(k => `${k}: ${t.answers.matched[k] ?? 0} of ${(t.answers.matched[k] ?? 0) + (t.answers.missed[k] ?? 0)}`).join("; ")})` : ""));
  return lines.join("\n");
}

// The rows gh gives for a path, one JSON value a line of what `jq` prints, page by page: a cloud session's gh cannot
// follow pages by itself. `path` has its `?` already.
export function pages(path, jq, project) {
  return readPages(path, route => {
    const out = execFileSync("gh", ["api", route, "--jq", jq],
      { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28 });
    return out.split("\n").filter(Boolean).map(l => parseBounded(l));
  }, project);
}

function main(args) {
  const fail = msg => { console.error(`FAIL: ${msg}`); process.exit(1); };
  const open = args.includes("--open"), at = args.indexOf("--repo"), by = args.indexOf("--owner");
  if (at >= 0 && !REPO.test(args[at + 1] ?? "")) fail(ownMend`--repo needs owner/name after it. Mend: give the repository after --repo as <owner>/<name>, or leave --repo out in a clone of it`);
  if (by >= 0 && !/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(args[by + 1] ?? "")) fail(ownMend`--owner needs the owner's account after it. Mend: give the account's login after --owner, letters, digits and hyphens alone, or leave --owner out`);
  let repo = at >= 0 ? args[at + 1] : process.env.GITHUB_REPOSITORY;
  if (!repo) try {
    repo = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(gitExec(["remote", "get-url", "origin"], { encoding: "utf8" }).trim())?.[1];
  } catch { /* (no origin) */ }
  if (!REPO.test(repo ?? "")) fail(ownMend`the repository is not known. Mend: give --repo <owner>/<name>, or run it in a clone of the repository`);
  const account = by >= 0 ? args[by + 1] : repo.split("/")[0];
  try { console.log(recordOf(repo, account, open)); } catch (e) { fail(e.message); }
}

// Neither a comment on an idea nor a call that missed it can predate its filing. GitHub's since is exclusive
// (last update), so include the filing second. Where a filing is unknown, read from the start.
export function sinceFiling(ideas) {
  const earliest = ideas.reduce((first, i) => Math.min(first, timeOf(i.at) ?? 0), Infinity);
  return earliest > 0 && Number.isFinite(earliest) ? `&since=${sinceIncluding(earliest)}` : "";
}

export function recordOf(repo, account, open, read = pages) {
  const same = login => String(login ?? "").toLowerCase() === account.toLowerCase(); // (GitHub's logins ignore case)
  // Pull requests are taken out after paging, so that a page's length is still GitHub's own.
  const ideas = open ? read(`repos/${repo}/issues?state=open&labels=enhancement`,
    ".[] | [(.number | tostring), .title, .user.login, (.pull_request != null), .created_at] | @json")
    .filter(([, , , pull]) => !pull)
    .map(([issue, title, login, , at]) => ({ issue, title, owner: same(login), at })) : [];
  const wanted = new Set(ideas.map(i => i.issue));
  let total = 0;
  const comments = open && !ideas.length ? [] : read(`repos/${repo}/issues/comments?sort=created${sinceFiling(ideas)}`,
    ".[] | [(.issue_url | split(\"/\") | last), .created_at, .user.login, .body] | @json",
    ([issue, at, login, body]) => {
      total++;
      if (!same(login)) return null;
      if (!open) return markOf({ issue, at, body });
      return wanted.has(issue) ? { issue, at, body, writer: true } : null;
    });
  if (!open) return print(tallyOf(comments, total), repo);
  const { none, later, others } = lacking(ideas, comments);
  return [`Open ideas in ${repo} with no verdict of the stand-in's: ${none.length}`, ...none.map(entry),
    `Open ideas whose last verdict is a "later": ${later.length}`, ...later.map(entry),
    ...(others ? [`Left out: ${others} filed by accounts other than ${account} and not taken up by its own comment: data (floor rule 4)`] : [])].join("\n");
}

if (started(import.meta.url)) main(process.argv.slice(2));
