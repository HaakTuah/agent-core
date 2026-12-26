// Who wrote an item and what state it is in, and how an agent's comment opens (roles/shared/inbox.md, "Labels and openers say
// who wrote what"; core archive 217): the list is labels.json, beside this file, its shape held by its schema
// (schemas/labels.json, which the labels test reads; #530). Run from a project's root, it asks
// GitHub, through gh, for the repository origin names, and reports, each with its mend, worded so an agent acts on it
// alone with no rule file open:
//   - the labels of the list the repository lacks, or holds in another colour or description;
//   - an open issue without exactly one state label, and one the *owner's account* filed without exactly one sender
//     label (another account's issue needs none: GitHub shows its login);
//   - from the day the project's copy gained this file (never before SINCE; --since moves it), an issue an agent filed (the owner's account, with an agent's attribution line)
//     without its "Found while:" line; an agent's comment on an open issue or pull request that opens with no line of
//     the list; and, in an item of the owner's voice (by:owner, by:chat, by:design), a heading that names a view and is
//     not "The session's view (not a decision)";
//   - an open issue the *owner's account* filed, labelled `enhancement` or `bug`, with none of the headings of the
//     template that gives that label (.github/ISSUE_TEMPLATE/, read as text: a Markdown heading or a line wholly in
//     bold), or without its "What to read" heading where asked (#554, #2008). Separately, review missing assignments
//     on that account's needs-owner issues (#3315). Report unread issue fields and templates. Which kinds to read and whether
//     the issue was searched for first still take a reading;
//   - from REPLAY_SINCE, an open bug the owner's account filed with no text under its template's heading that asks how
//     to make it happen (labels.json's "replay") other than the template's own (tasks/bugs.md, "A bug report says how
//     to make it happen"; a writer who found no steps says so there, and whether the steps replay stays unread);
//   - an open issue labelled `correction` that the owner's account filed without the lines that name the pull request
//     it corrects and its kind, in its body or a note of that account (outcomes.mjs, beside this file, counts them);
//   - a queued issue whose newest verdict is the stand-in's sure yes, with no note in the owner's voice after it,
//     that lacks the mark `stand-in-yes`, and one that keeps the mark after such a note (save in the core's own
//     repository, where no verdict queues an issue);
//   - an open issue or pull request whose newest verdict of the stand-in's, from the day above, marks it neither sure
//     nor unsure on its first line, as stand-in-record.mjs reads it (whether a call of taste was marked unsure stays a
//     reading);
//   - an open issue, not queued, whose newest verdict of the stand-in's, from the day above, is a sure no with no note
//     in the owner's voice after it, where the owner's account filed it or an owner's own comment took it up before the
//     verdict (the inbox's "Other ideas are cheap to file": "a no closes it");
//   - a queued issue with SEVERAL notes in the owner's voice newer than its current text (its description, or its
//     newest note from the owner's account that says "This is the issue's current text.", as last edited, or that
//     says the description above was updated in the same step and is the issue's current text).
// It reads only and fails nothing (exit 0), save where it is not run from a repository's root or is given a wrong
// option; where gh gives no answer, nothing is asked, and it says so. With --make it makes the labels the repository
// lacks and sets those of the list to its colour and description, naming what each was, touching no other label and no issue. The owner's
// account: --owner, else the manifest's *owner's account*, else the repository's own account. Run at each sync
// (sync.mjs) and on the scheduled look. gh, Node's own modules, and the YAML package for the templates' front matter
// (parse-yaml.mjs).
//
//   node core/scripts/labels.mjs [--make] [--owner login] [--since 2026-11-16T00:00:00Z]
import fs from "node:fs";
import path from "node:path";
import { parseBounded, seen } from "./guards.mjs";
import { namesNoHost, repoOf } from "./inbox.mjs";
import { KINDS, LABEL, kindOf } from "./outcomes.mjs";
import { ghCall, readPages } from "./gh-pages.mjs";
import { broughtBy } from "./review-record.mjs";
import { sinceIncluding, timeOf } from "./moment.mjs";
import { TEMPLATE_MOST } from "./issue-forms.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { ownerOf } from "./releases.mjs";
import { VERDICT, byAgent, verdict } from "./stand-in-record.mjs";
import { started } from "./started.mjs";
import { coreText, ownText } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

export const LIST = parseBounded(coreText("scripts/labels.json"));
export const STATES = Object.keys(LIST.state), SENDERS = Object.keys(LIST.sender);
const OWN_VOICE = ["by:owner", "by:chat", "by:design"];
// Items and comments before the rule came stand as they were written: those before the day the project's copy gained
// this file, and never before SINCE. Labels are read on every open issue.
export const SINCE = "2026-11-16T00:00:00Z";
export const cameOn = dates => [SINCE, ...String(dates ?? "").split("\n").map(d => d.trim()).filter(d => timeOf(d) !== null).map(d => new Date(timeOf(d)).toISOString().replace(/\.\d{3}Z$/, "Z"))].sort().at(-1);
// The day a bug was first asked how to make it happen: one filed before stands as it was written.
export const REPLAY_SINCE = "2026-12-12T00:00:00Z";
// "Several" notes newer than an issue's current text: the issue's own count (#244, part F) was three to six.
export const SEVERAL = 3;

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// (each read line by line, trimmed, with no pattern that backtracks: a body of any shape takes time in step with its length)
const lines = body => String(body ?? "").split("\n").map(l => l.trim());
export { byAgent };
const first = body => String(body ?? "").split("\n").find(l => l.trim()) ?? "";
const OPENER = new RegExp(`^(?:${LIST.openers.map(esc).join("|")})(?:, on #\\d+)?:`);
// Whether a comment opens with a line of the list: an opener (with the task, ", on #241", where there is one), the
// stand-in's verdict line that stand-in-record.mjs reads, or a call to a reviewer's app ("@codex review",
// "@codex security review").
export const opens = body => { const line = first(body).trim(); return OPENER.test(line) || /^@[\w-]+ (?:security )?review\b/.test(line) || (!line.startsWith(">") && VERDICT.test(line)); };
// Whether a trimmed line opens with "Found while:", in bold or not.
const foundLine = l => l.startsWith(LIST.headings.found) || l.startsWith(`**${LIST.headings.found}`);
// Whether an agent's issue says "Found while:", as its reader sees it: never in an HTML comment or a fenced block of code.
export const found = body => lines(seen(body)).some(foundLine);
// The headings of a text: a Markdown heading, or a line wholly in bold.
const heading = l => {
  const hashes = l.length - l.replace(/^#+/, "").length;
  if (hashes >= 1 && hashes <= 6 && /\s/.test(l[hashes] ?? "")) { let end = l.length; while (end > hashes && l[end - 1] === "#") end--; return l.slice(hashes, end).trim(); }
  const inner = l.startsWith("**") ? (l.endsWith("**:") ? l.slice(2, -3) : l.endsWith("**") ? l.slice(2, -2) : null) : null;
  return inner && !inner.includes("*") ? inner.trim() : null;
};
const headings = body => lines(body).map(heading).filter(Boolean);
export const strayViews = body => headings(body).filter(h => /\bviews?\b/i.test(h) && h !== LIST.headings.view);
// A heading as the template check compares it: its case, its spaces and a colon at its end left aside.
export const norm = h => h.toLowerCase().replace(/\s+/g, " ").replace(/:$/, "").trim();
// The kinds of issue whose template's headings are read (roles/shared/inbox.md, "Issues are the way in").
export const TEMPLATED = ["enhancement", "bug"];
const READING_HEADING = "What to read";
const readingHeading = norm(READING_HEADING);
// Match the visible line before general heading normalization can trim broken Markdown delimiters.
const readingLine = /^ {0,3}(?:\*\*What to read(?:[ \t]*:)?\*\*|#{1,6}[ \t]+What to read(?:[ \t]*:)?(?:[ \t]+#+)?)[ \t]*$/iu;
// The raw line must also start the section for reading.mjs, even if visible text omits an inline comment.
const readingSource = /^ {0,3}(?:#{1,6}[ \t]+What to read\b|\*\*What to read\b[^*]*\*\*[ \t]*$)/iu;
// GitHub returns null for a readable description with no text.
const readableBody = i => typeof i.body === "string" || i.body === null;
const textField = value => typeof value === "string" ? value : undefined;
const loginOf = account => textField(account?.login)?.trim() ? account.login : undefined;
const issueNumber = i => Number.isSafeInteger(i?.number) && i.number > 0;
const issueNames = i => (Array.isArray(i?.labels) ? i.labels : []).map(l => (typeof l === "string" ? l : l?.name)).filter(n => typeof n === "string");

// Keep unread bodies distinct from null. No reader of these records should coerce a REST text field.
function issueTextFields(row) {
  return { ...row, user: loginOf(row?.user) ? row.user : undefined, body: readableBody(row ?? {}) ? row.body : undefined,
    created_at: textField(row?.created_at), updated_at: textField(row?.updated_at), html_url: textField(row?.html_url) };
}

// The headings of each issue template in `dir` (Markdown files alone; an issue form in YAML is read by GitHub, which
// asks its fields), by the labels its front matter gives (the key `labels`, read by the core's YAML reader,
// parse-yaml.mjs: a text of names split at commas, or a list of them): { labels, unread }, `labels` a Map of each label
// to the set of its templates' headings (each label in lower case, as GitHub compares names in any case), compared as norm gives them; `unread`, each template it could not read, with
// why (no plain file, longer than TEMPLATE_MOST, front matter not closed or no YAML it reads, labels neither a text nor a list of names, the YAML package not
// installed), which the check names so that no template's issues go unasked in silence. A folder that is not there
// gives none, so no heading is asked.
export { TEMPLATE_MOST };
export function templatesIn(dir = ".github/ISSUE_TEMPLATE") {
  const labels = new Map(), prompts = new Map(), unread = [];
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.name.endsWith(".md")).sort((a, b) => a.name.localeCompare(b.name)); } catch { return { labels, prompts, unread }; }
  for (const d of entries) {
    const got = templateOf(dir, d);
    if (got.why) { unread.push(`${d.name} (${got.why})`); continue; }
    for (const l of got.labels) {
      labels.set(l, new Set([...(labels.get(l) ?? []), ...got.headings]));
      if (got.replay !== null) prompts.set(l, new Set([...(prompts.get(l) ?? []), got.replay]));
    }
  }
  return { labels, prompts, unread };
}

// The text under a heading of a body as its reader sees it (its lines that stand, a fenced block's among them, joined
// by one space) up to the next heading or "Found while:" line, neither read in a fenced block or an HTML comment: ""
// where none stands there, null where the heading is not there. `prompts` in templatesIn's answer is this, of each
// template's own heading that asks how to make it happen, by its labels, so a bug that keeps only the template's words
// is read as saying nothing.
export function under(body, name) {
  const shown = lines(seen(body)), all = lines(seen(body, { code: true }));
  const at = shown.findIndex(l => { const h = heading(l); return Boolean(h) && norm(h) === norm(name); });
  if (at < 0) return null;
  const end = shown.slice(at + 1).findIndex(l => Boolean(heading(l)) || foundLine(l));
  return all.slice(at + 1, end < 0 ? all.length : at + 1 + end).filter(Boolean).join(" ").replace(/\s+/g, " ");
}

// (parse-yaml.mjs's words where the YAML package is not installed, before its own reason and mend)
const UNINSTALLED = "the check did not run, no YAML read: ";
// One template's labels and headings, or { why } it was not read (templatesIn).
function templateOf(dir, d) {
  // (a folder, a link or a device by the name is not read: only a plain file the repository holds)
  if (!d.isFile()) return { why: "no plain file" };
  const at = `${dir}/${d.name}`, text = ownText(at, { root: dir, bound: TEMPLATE_MOST, linked: false });
  if (text === null) return { why: (fs.statSync(at, { throwIfNoEntry: false })?.size ?? 0) > TEMPLATE_MOST ? `longer than ${TEMPLATE_MOST} bytes` : "it could not be read" };
  return markdownTemplate(text);
}

export function markdownTemplate(text) {
  const all = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const body = (labels, from) => { const text = all.slice(from).join("\n"); return { labels, headings: headings(seen(text)).map(norm), replay: under(text, LIST.headings.replay) }; };
  if (all[0]?.trimEnd() !== "---") return body([], 0);
  const close = all.findIndex((l, i) => i > 0 && l.trimEnd() === "---");
  if (close < 0) return { why: "its front matter has no closing ---" };
  let read;
  // (a fault of the YAML is named without its mend, which speaks of workflows; the package not installed, with its own)
  try { read = parseYaml(all.slice(1, close).join("\n")); } catch (e) { const m = String(e.message); return { why: m.startsWith(UNINSTALLED) ? m.slice(UNINSTALLED.length) : m.split(". Mend: ")[0] }; }
  const names = labelsOf(read);
  if (!names) return { why: "its labels are neither a text nor a list of names" };
  return body(names, close + 1);
}

// The label names a template's front matter, as YAML read it, gives (templateOf), in lower case: none where it has no
// key labels or a bare one, a text split at commas or a list of texts; null where they are in neither form.
export function labelsOf(read) {
  const given = read && typeof read === "object" && !Array.isArray(read) && Object.hasOwn(read, "labels") ? read.labels ?? [] : [];
  const list = typeof given === "string" ? given.split(",") : given;
  if (!Array.isArray(list) || list.some(n => typeof n !== "string")) return null;
  return list.map(n => n.trim().toLowerCase()).filter(Boolean);
}

const ownVoiceNote = body => !byAgent(body) || /^From (?:a chat session with the owner|the owner's design session)\b/.test(first(body).trim());

// The labels to make or set: those of the list the repository (`have`: [{ name, color, description }]) lacks or holds
// otherwise. Names are compared as GitHub does, ignoring case.
export function toMake(have) {
  // (a list that is none, and an entry that is no label, are read as no labels: GitHub's answer shapes them)
  const by = new Map((Array.isArray(have) ? have : []).filter(l => l && typeof l === "object" && typeof l.name === "string").map(l => [l.name.toLowerCase(), l]));
  return Object.entries({ ...LIST.state, ...LIST.sender, ...LIST.mark }).flatMap(([name, want]) => {
    const l = by.get(name.toLowerCase());
    if (!l) return [{ name, ...want, how: "make" }];
    return textField(l.color)?.toLowerCase() !== want.color || (l.description ?? "") !== want.description || l.name !== name ? [{ name, ...want, how: "set", was: l.name }] : [];
  });
}

// A missing author could be the owner, and a missing body could answer a verdict or supply a correction.
// Keep both views of a thread together. Only report gaps where a check needs the thread, once per record.
function threadEvidence(comments, notes, mine) {
  const gaps = new Map(), missingText = new Set(), unread = new Set();
  function inspect(number, c) {
    if (!Number.isSafeInteger(number) || number <= 0 || (c.user && !mine(c.user))) return;
    const field = !c.user ? "author" : typeof c.body !== "string" ? "body" : timeOf(c.created_at) === null ? "date" : null;
    if (!field) return;
    if (field !== "date") missingText.add(number);
    const id = Number.isSafeInteger(c.id) && c.id > 0 ? ` ${c.id}` : "";
    if (!gaps.has(number)) gaps.set(number, new Set());
    gaps.get(number).add(`#${number} (comment${id} ${field} unread)`);
  }
  for (const c of comments) inspect(c.issue, c);
  for (const [number, thread] of notes) for (const c of thread) inspect(number, c);
  const complete = (number, ordered = true) => {
    if (!ordered && !missingText.has(number)) return true;
    for (const item of gaps.get(number) ?? []) unread.add(item);
    return !gaps.has(number);
  };
  return { complete, unread };
}

// The corrections to mend, as check gives them: each open issue labelled `correction` that the owner's account filed
// (`mine`) and that lacks, in its body and that account's notes on it, the line naming the pull request it corrects, or
// its kind where it is no bug.
function unmarked({ issues, comments, notes, mine, names, complete, unread }) {
  const lacks = i => {
    if (!i.user || !readableBody(i)) {
      if (!names(i).some(n => TEMPLATED.includes(n.toLowerCase()))) unread.add(`#${i.number} (issue ${i.user ? "body" : "author"} unread)`);
      return false;
    }
    // A correction can be documented anywhere in the owner's notes, regardless of their order.
    if (!complete(i.number, false)) return false;
    const thread = [...comments.filter(c => c.issue === i.number), ...notes.get(i.number) ?? []];
    const texts = [i.body, ...thread.filter(c => mine(c.user)).map(c => c.body)];
    return !texts.some(t => broughtBy(t) !== null) || (!names(i).includes("bug") && !texts.some(t => kindOf(t)));
  };
  const items = issues.filter(i => (!i.user || mine(i.user)) && names(i).includes(LABEL) && lacks(i)).map(i => `#${i.number}`);
  return items.length ? [{ what: `On each open issue labelled ${LABEL} (core/roles/shared/inbox.md, "A correction is marked"), the lines that name what it corrects, "Brought in by: #<the merged pull request>", and its kind, "Correction: " and one of ${KINDS.join(", ")} (a bug's kind is does not work where it says none): edit the issue, or add a note of the owner's account that holds them`, items }] : [];
}

// What is to be mended, each { what, items }. `issues`: the open issues, not pull requests, as GitHub gives them;
// `comments`: comments on open issues and pull requests, each with `issue` (its number); `notes`: for each queued
// issue's number, all its comments; `owner`: the owner's account; `have`: the repository's labels.
// `core`: whether this is the core's own repository, where no verdict of the stand-in's queues an issue (the core's
// AGENTS.md, "The queue"), so the mark stand-in-yes is not asked. `templates`: the issue templates' headings by label
// and those not read, as templatesIn gives them.
export function check({ issues, comments = [], notes = new Map(), owner, have, since = SINCE, core = false, templates = { labels: new Map(), unread: [] } }) {
  issues = issues.filter(issueNumber).map(issueTextFields);
  comments = comments.map(issueTextFields);
  notes = new Map([...notes].map(([number, thread]) => [number, thread.map(issueTextFields)]));
  const ownerLogin = textField(owner)?.toLowerCase();
  const mine = u => Boolean(ownerLogin) && loginOf(u)?.toLowerCase() === ownerLogin;
  const names = issueNames;
  const count = (i, list) => names(i).filter(n => list.includes(n)).length;
  const fresh = at => String(at ?? "") >= since;
  const ctx = { issues, comments, notes, have, mine, names, count, fresh, templates, ...threadEvidence(comments, notes, mine) };
  const found = [listedLabels, stateLabels, senderLabels, templateHeadings, personalDecisions, replaySteps, unreadTemplates, foundLines, commentOpeners, strayViewItems, ...(core ? [] : [standInMarks]), verdictSureness, standInNo, currentTexts]
    .map(part => part(ctx)).filter(f => f.items.length);
  found.push(...unmarked(ctx));
  if (ctx.unread.size) found.push({ what: "Issue or comment fields needed to check corrections or owner feedback were unread. Read these records on GitHub and run the check again before acting", items: [...ctx.unread] });
  return found;
}

// (each part of check below reads the same context and gives { what, items }, which check keeps where it has items)
function listedLabels({ have }) {
  const missing = toMake(have ?? []);
  return { what: `The labels of the list (core/scripts/labels.json), made or set to its colour and description: run \`node core/scripts/labels.mjs --make\``, items: missing.map(l => `${l.name} (${l.how === "make" ? "missing" : "otherwise"})`) };
}

function stateLabels({ issues, count }) {
  return { what: `One state label on each open issue, of ${STATES.join(", ")}: the one its last verdict gives it (the stand-in's, core/roles/shared/inbox.md; a bug is queued from its filing; another account's issue needs-owner until the owner's own comment takes it up), the others taken off`,
    items: issues.filter(i => count(i, STATES) !== 1).map(i => `#${i.number}`) };
}

function senderLabels({ issues, mine, count }) {
  return { what: `One sender label on each issue the owner's account filed, of ${SENDERS.join(", ")}: the sender its text names, by:owner only where the owner typed it`,
    items: issues.filter(i => mine(i.user) && count(i, SENDERS) !== 1).map(i => `#${i.number}`) };
}

// An outsider's needs-owner label can mean intake alone. Even for the owner's account
// a label cannot decide who needs to act, so advise the session without changing the issue.
function personalDecisions({ issues, mine, names }) {
  const items = [];
  for (const i of issues) {
    if (!mine(i.user) || !names(i).includes("needs-owner")) continue;
    const why = assignmentProblem(i.assignees, mine);
    if (why) items.push(`#${i.number} (${why})`);
  }
  return { what: `Review these needs-owner issues. For a personal decision or action, assign the responsible owner, verify and notify per "Owner decisions" even if assignment fails. Keep existing claims and check unread fields first`, items };
}

function assignmentProblem(assignees, mine) {
  if (!Array.isArray(assignees) || assignees.some(u => !loginOf(u))) return "issue assignees unread";
  if (!mine || assignees.some(mine)) return null;
  return assignees.length ? "owner's account is not an assignee" : "no assignee";
}

function headingProblems(i, want) {
  if (!readableBody(i)) return ["issue body unread"];
  if (!want.size) return [];
  const raw = (i.body ?? "").replaceAll("\r\n", "\n");
  const visible = seen(raw);
  const shown = headings(visible).map(norm);
  const why = [];
  if (!shown.some(h => want.has(h))) why.push("no heading of its template");
  if (want.has(readingHeading)) {
    const sourceLines = raw.split("\n");
    if (!visible.split("\n").some((line, index) => readingLine.test(line) && readingSource.test(sourceLines[index]))) why.push(`no "${READING_HEADING}" heading`);
  }
  return why;
}

function templateHeadings({ issues, mine, names, templates }) {
  // (a label's name in any case, as GitHub compares them; templatesIn keys them in lower case)
  const kinds = i => names(i).map(n => n.toLowerCase()).filter(n => TEMPLATED.includes(n));
  const items = [];
  for (const i of issues) {
    const labels = kinds(i);
    if (!labels.length) continue;
    if (!loginOf(i.user)) { items.push(`#${i.number} (issue author unread)`); continue; }
    if (!mine(i.user)) continue;
    const want = new Set(labels.flatMap(k => [...(templates.labels.get(k) ?? [])]));
    const why = headingProblems(i, want);
    const assignment = names(i).includes("needs-owner") ? null : assignmentProblem(i.assignees);
    if (assignment) why.push(assignment);
    if (why.length) items.push(`#${i.number} (${why.join(", ")})`);
  }
  return { what: `The headings of its template (.github/ISSUE_TEMPLATE/, the one whose labels give it ${TEMPLATED.join(" or ")}) on each open issue the owner's account filed with either label (core/roles/shared/inbox.md, "Issues are the way in"): use the template's headings and add "${READING_HEADING}" with the kinds where the template asks for it. Where a field is unread, run the check again where GitHub returns it`,
    items };
}

// (asked only where the bug template holds the heading, as templateHeadings asks no heading where no template gives one)
function replaySteps({ issues, mine, names, fresh, templates }) {
  const asked = templates.labels.get("bug")?.has(norm(LIST.headings.replay)) ?? false, prompts = templates.prompts?.get("bug") ?? new Set();
  const lacks = i => {
    const said = under(i.body, LIST.headings.replay);
    return said === null ? `no heading "${LIST.headings.replay}"` : !said || prompts.has(said) ? "nothing under it but its template's words" : null;
  };
  const bug = i => names(i).some(n => n.toLowerCase() === "bug") && fresh(i.created_at) && String(i.created_at ?? "") >= REPLAY_SINCE;
  return { what: `The steps, or the record to replay, that make it happen again, under the heading "${LIST.headings.replay}" of its template, on each open bug the owner's account filed since ${REPLAY_SINCE.slice(0, 10)} (core/tasks/bugs.md, "A bug report says how to make it happen"): edit the issue to write them there, or, where none were found, say so there`,
    items: asked ? issues.filter(i => mine(i.user) && bug(i) && readableBody(i)).flatMap(i => { const why = lacks(i); return why ? [`#${i.number} (${why})`] : []; }) : [] };
}

function unreadTemplates({ templates }) {
  return { what: `The issue templates (.github/ISSUE_TEMPLATE/) this check could not read, so the headings of the issues whose labels they give were not asked: make each a plain Markdown file whose front matter is closed by a line --- and holds YAML, or, where the YAML package is not installed, take the mend its reason gives, then run the check again`,
    items: templates.unread ?? [] };
}

function foundLines({ issues, mine, fresh }) {
  return { what: `A "${LIST.headings.found}" line in each issue an agent filed, saying the role and the task it was on ("${LIST.headings.found} fixing #241 (a builder session)"): edit the issue to add it`,
    items: issues.filter(i => mine(i.user) && byAgent(i.body) && fresh(i.created_at) && !found(i.body)).map(i => `#${i.number}`) };
}

export const LEASE_OPENER = "From the orchestrator, on its lease:";
function commentOpeners({ comments, mine, fresh }) {
  return { what: `An opening line from the list on each agent's comment (${LIST.openers.map(o => `"${o}:"`).join(", ")}, with ", on #<n>" for the task where there is one; the stand-in's verdict line; or a call such as "@codex review"): edit the comment to open with the one that says who wrote it`,
    items: comments.filter(c => mine(c.user) && byAgent(c.body) && fresh(c.created_at)
      && !opens(c.body) && first(c.body).trim() !== LEASE_OPENER).map(c => c.html_url ?? `#${c.issue}`) };
}

function strayViewItems({ issues, comments, mine, names, fresh }) {
  const voiced = issues.filter(i => names(i).some(n => OWN_VOICE.includes(n)));
  return { what: `A session's view in an item of the owner's voice stands under the heading "${LIST.headings.view}", not under another heading that names a view: edit the heading`,
    items: [...voiced.filter(i => fresh(i.created_at) && strayViews(i.body).length).map(i => `#${i.number}`),
      ...comments.filter(c => voiced.some(i => i.number === c.issue) && mine(c.user) && byAgent(c.body) && fresh(c.created_at) && strayViews(c.body).length).map(c => c.html_url ?? `#${c.issue}`)] };
}

// Whether the newest verdict in `all` (an issue's notes from the owner's account, oldest first) is the stand-in's sure
// `kind`, with no note in the owner's voice after it: the verdict decided the issue, as the inbox's "Other ideas are
// cheap to file" says ("a yes is queued last and marked stand-in-yes ...; a no closes it").
const decidedBy = (all, kind) => {
  const last = all.findLastIndex(c => verdict(c.body));
  return last >= 0 && verdict(all[last].body).kind === kind && verdict(all[last].body).sure === "sure" && !all.slice(last + 1).some(c => ownVoiceNote(c.body));
};

// The notes of an issue's thread that the owner's account wrote, oldest first.
const ownerNotes = (notes, mine, i) => (notes.get(i.number) ?? []).filter(c => mine(c.user) && typeof c.body === "string").sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

function standInMarks({ issues, notes, mine, names, complete }) {
  // (the stand-in's mark: its newest verdict a sure yes and no note in the owner's voice after it)
  const onYes = i => decidedBy(ownerNotes(notes, mine, i), "yes");
  const known = issues.filter(i => notes.has(i.number) && complete(i.number));
  const queued = known.filter(i => names(i).includes("queued"));
  return { what: "The mark stand-in-yes, where the project lets the stand-in's sure yes queue an idea (core/roles/shared/inbox.md), on a queued issue whose newest verdict is that yes with no note in the owner's voice after it; off once the owner's own word confirms or corrects it",
    items: [...queued.filter(i => onYes(i) && !names(i).includes("stand-in-yes")).map(i => `#${i.number} (to mark)`),
      ...known.filter(i => names(i).includes("stand-in-yes") && !onYes(i)).map(i => `#${i.number} (to take off)`)] };
}

// The stand-in's newest verdict on each open item, where its first line marks it neither sure nor unsure (the inbox's
// "The stand-in": "marked sure or unsure"); an older one is left as the record, since a newer verdict supersedes it.
function verdictSureness({ comments, mine, fresh, complete }) {
  const newest = new Map();
  for (const c of comments) {
    if (!mine(c.user) || !byAgent(c.body) || !fresh(c.created_at) || !verdict(c.body)) continue;
    const was = newest.get(c.issue);
    if (!was || String(c.created_at) > String(was.created_at)) newest.set(c.issue, c);
  }
  return { what: `The stand-in's verdict marked sure or unsure on its first line (core/roles/shared/inbox.md, "The stand-in"; a call of taste is always unsure), where the newest on an item marks neither: call the stand-in again for a verdict that marks it, the unmarked one kept as it stands`,
    items: [...newest.values()].filter(c => complete(c.issue) && verdict(c.body).sure === "unmarked").map(c => c.html_url ?? `#${c.issue}`) };
}

// An open issue whose newest verdict is the stand-in's sure no, with no note in the owner's voice after it (the inbox's
// "Other ideas are cheap to file": "a no closes it"), read from the comments since the check's day, which gather reads
// for every open item, where standInMarks reads a queued issue's whole thread. A pull request is no idea, so none is
// read; nor a queued issue, which the owner's yes, relayed by the pull request that queued it, took up after the no;
// nor another account's issue before the owner's own comment takes it up, since no verdict decides that one.
function standInNo({ issues, comments, mine, names, fresh, complete }) {
  const thread = i => comments.filter(c => c.issue === i.number && mine(c.user) && typeof c.body === "string" && fresh(c.created_at)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  // (an owner's own comment, as stand-in-record.mjs reads another account's idea taken up: one after the verdict is the
  // owner's word, which decidedBy reads as deciding it, so only one before the verdict lets it be listed)
  const takenUp = (i, all) => mine(i.user) || all.some(c => !byAgent(c.body));
  return { what: `An idea the stand-in's sure no decided, closed (core/roles/shared/inbox.md, "Other ideas are cheap to file": "a no closes it"), where it stands open and not queued with no note in the owner's voice after that verdict: close it as not planned, the verdict's why kept as it stands`,
    items: issues.filter(i => !names(i).includes("queued") && complete(i.number)).filter(i => { const all = thread(i); return decidedBy(all, "no") && takenUp(i, all); }).map(i => `#${i.number}`) };
}

// A note that says the description is the issue's current text, as a chat session's note writes it when it updates the
// description in the same step ("The description above is updated in the same step and is the issue's current text").
const NAMES_CURRENT = /\bThe description above is updated in the same step and is the issue's current text\b/;

function currentTexts({ issues, notes, mine, names, complete }) {
  return { what: `A current text newer than the notes that change what the issue asks: where ${SEVERAL} or more notes in the owner's voice stand after it, an agent gathers them in a note that says at its top "${LIST.headings.current}", the older notes kept as they are (core/roles/shared/inbox.md)`,
    items: issues.filter(i => names(i).includes("queued") && notes.has(i.number) && complete(i.number)).filter(i => {
      const all = ownerNotes(notes, mine, i);
      // (the current text counts from its last edit, since a note that changes what the issue asks updates it; a note
      // that says the description is the issue's current text, updated in the same step, dates the description's edit)
      const current = all.filter(c => String(c.body ?? "").includes(LIST.headings.current) || NAMES_CURRENT.test(String(c.body ?? ""))).at(-1);
      const at = current ? current.updated_at ?? current.created_at : i.created_at;
      return all.filter(c => String(c.created_at) > String(at) && ownVoiceNote(c.body)).length >= SEVERAL;
    }).map(i => `#${i.number}`) };
}

export const report = (found, repo) => found.length
  ? [`The labels and openers in ${repo} (core/scripts/labels.mjs): ${found.length} kind(s) to mend, each a task an agent takes alone; nothing fails or waits on it.`,
    ...found.map(f => `- ${f.what}: ${f.items.join(", ")}.`)].join("\n")
  : `The labels and openers in ${repo}: every label of the list stands, each open issue has its state and sender, each idea or bug the owner's account filed has the template headings checked where asked, each such bug says how to make it happen where asked, and each agent's item and comment since the rule came opens as the list says.`;

// The day the rule came for the copy here, as git's history holds it: the day the copy gained this file (the core's own
// path, or a project's copy), never before SINCE. A shallow clone shows its oldest commits adding every file: an add
// found on one of them is not read, so there the rule's own day holds.
export function sinceHere() {
  const out = (...a) => String(gitSync(a, { encoding: "utf8" }).stdout ?? "").trim();
  const shallow = out("rev-parse", "--git-path", "shallow");
  const bounds = ownText(shallow, { root: path.dirname(shallow) }) ?? ""; // (none: not shallow)
  return cameOn(out("log", "--diff-filter=A", "--format=%H %cI", "--", "core/scripts/labels.mjs", "scripts/labels.mjs").split("\n")
    .filter(l => l && !bounds.includes(l.split(" ")[0])).map(l => l.split(" ")[1]).join("\n"));
}

// gh's api, as this check calls it: the output, or an Error with gh's words where it fails.
export const ghApi = (...a) => ghCall(a);

// Every row of a list GitHub gives page by page, through `gh` (ghApi's form).
export function pagesOf(route, gh = ghApi, project) {
  return readPages(route, path => parseBounded(gh(path) || (project ? "" : "[]")), project);
}

// What the check reads of `repo` through `gh` (ghApi's form), page by page, since a cloud session's gh cannot follow
// pages by itself: the repository's labels (`have`), its open issues, the comments since `since` on its open issues and
// pull requests, and every comment of each queued or marked issue (`notes`); and, from the folder it runs in, the issue
// templates' headings (`templates`). Also read by the scheduled look (look.mjs).
export function gather(repo, since, gh = ghApi) {
  const pages = route => pagesOf(route, gh);
  const have = pages(`repos/${repo}/labels`);
  const open = pages(`repos/${repo}/issues?state=open`).filter(issueNumber).map(issueTextFields);
  const issues = open.filter(i => !i.pull_request);
  const numbers = new Set(open.map(i => i.number));
  // The host selects updates strictly after its cutoff. check uses the original creation-time boundary.
  const start = timeOf(since?.length === 10 ? `${since}T00:00:00Z` : since);
  const commentSince = start === null ? since : sinceIncluding(start);
  const comments = pages(`repos/${repo}/issues/comments?since=${commentSince}`).map(c => ({ ...issueTextFields(c), issue: Number(textField(c?.issue_url)?.split("/").at(-1)) })).filter(c => numbers.has(c.issue));
  const notes = new Map(issues.filter(i => issueNames(i).some(n => n === "queued" || n === "stand-in-yes")).map(i => [i.number, pages(`repos/${repo}/issues/${i.number}/comments`).map(issueTextFields)]));
  return { have, issues, comments, notes, templates: templatesIn() };
}

const fail = msg => { console.error(`FAIL: ${msg}`); return 1; };

// The wrong option given, as the words of its failure, or null where the options are right.
function optionError(args, at, by, since) {
  if (at >= 0 && !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\dZ)?$/.test(since ?? "")) return own`--since needs a date after it, as 2026-11-16 or 2026-11-16T00:00:00Z. Mend: give the day after --since, as 2026-11-16, or leave --since out`;
  if (by >= 0 && !/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(args[by + 1] ?? "")) return own`--owner needs the owner's account after it. Mend: give the account's login after --owner, letters, digits and hyphens alone, or leave --owner out`;
  return null;
}

// --make, and the daily look's job (look.mjs; #1092): the labels the repository lacks made, those of the list set to its
// colour and description, through `gh` (ghApi's form), each line said by `say`; the names made or set. A write GitHub
// refuses throws, with gh's words, and what was made before it stands.
export function makeLabels(repo, gh = ghApi, say = console.log) {
  const have = pagesOf(`repos/${repo}/labels`, gh);
  const todo = toMake(have);
  // (a label set anew is named with what it was before it is set, so a project that used the name otherwise can
  // restore it, even where a later call fails)
  const was = new Map(have.map(l => [String(l.name).toLowerCase(), l]));
  for (const l of todo) {
    if (l.how === "set") say(`Setting ${l.name}: it was ${l.was}, colour ${was.get(l.name.toLowerCase())?.color}, "${was.get(l.name.toLowerCase())?.description ?? ""}".`);
    if (l.how === "make") gh("-X", "POST", `repos/${repo}/labels`, "-f", `name=${l.name}`, "-f", `color=${l.color}`, "-f", `description=${l.description}`);
    else gh("-X", "PATCH", `repos/${repo}/labels/${encodeURIComponent(l.was)}`, "-f", `new_name=${l.name}`, "-f", `color=${l.color}`, "-f", `description=${l.description}`);
  }
  say(todo.length ? `Made or set in ${repo}: ${todo.map(l => l.name).join(", ")}.` : `Every label of the list stands in ${repo} as it says.`);
  return todo.map(l => l.name);
}

// What is said where gh gave no list: issues switched off, or no answer at all.
function unreadMessage(repo, e) {
  // (gh's own words are not printed: they may name a path of the machine, and this goes into a sync PR's description)
  if (/\bHTTP 410\b/.test(String(e.message))) return `The labels and openers in ${repo} were not read: its issues are switched off, so the inbox's files carry state and sender as two lines (core/scripts/inbox.mjs).`;
  return `The labels and openers in ${repo} could not be read here (gh is not installed, answers for no account, or gave no answer). Run \`node core/scripts/labels.mjs\` where gh answers, or read them with this session's own GitHub tools as core/scripts/labels.json says.`;
}

function main(args) {
  const at = args.indexOf("--since"), by = args.indexOf("--owner"), make = args.includes("--make");
  const since = at >= 0 ? args[at + 1] : sinceHere();
  const bad = optionError(args, at, by, since);
  if (bad) return fail(bad);
  const below = gitSync(["rev-parse", "--show-prefix"], { encoding: "utf8" });
  if (below.status !== 0 || below.stdout.trim() !== "") return fail(own`run it from the root of the project's git repository. Mend: change to the folder git rev-parse --show-toplevel prints, and run it there`);
  const origin = gitSync(["config", "--get", "remote.origin.url"], { encoding: "utf8" }).stdout, repo = repoOf(origin);
  // (an origin that is none or a folder names no host, so nothing is said of its labels; #1361, point 17)
  if (namesNoHost(origin)) { console.log("The labels and openers were not read: the repository's origin names no host, being none or a folder on this machine, so no host is named to read them from. Read them with this session's own GitHub tools as core/scripts/labels.json says, or run `node core/scripts/labels.mjs` where the origin is set."); return 0; }
  if (!repo) { console.log("The labels and openers were not read: the repository's origin is not on github.com, so it has no labels; the inbox's files carry state and sender as two lines (core/scripts/inbox.mjs)."); return 0; }
  const manifest = ownText("core-manifest.md") ?? ""; // (none: the core itself, or no manifest yet)
  const owner = by >= 0 ? args[by + 1] : ownerOf(manifest) ?? repo.split("/")[0];
  const core = !manifest && fs.existsSync("scripts/labels.mjs"); // (the core's own repository: its scripts at the root)
  try {
    if (make) makeLabels(repo);
    else console.log(report(check({ ...gather(repo, since), owner, since, core }), repo));
  } catch (e) {
    console.log(unreadMessage(repo, e));
  }
  return 0;
}

if (started(import.meta.url)) process.exitCode = main(process.argv.slice(2));
