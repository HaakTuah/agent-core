// The owner's yes in a pull request that changes the floor or the review guidelines (floor rule 3, "The owner's yes in
// the PR"; kinds/teams.md, "The higher right gives the floor's yeses"; #549), read by the description check
// (pr-description.mjs, beside this file): such a pull request quotes, under its heading "The owner's word", in lines
// that open with ">", words found word for word in the text of an issue it names ("Fixes #n", "Part of #n" and the like),
// in the issue's description or a comment written by an account the host gives its higher right (on GitHub, the role
// `maintain` or `admin`, of an account whose type is User: tasks/github-calls.md). A quoted line passes where it is found so: whitespace counts as one blank, the issue's own
// ">" marks are read through, and "[…]" (floor rule 11's details left out) splits a line into pieces each found in
// one text. It never guesses: it reads text and the host's answer on each account's right. What it does not read:
// whether the quote covers the change (the design check's). A quote is relayed word for word from the issue: where the
// owner's words are corrected, a session the owner works with corrects them in its record there, never the pull
// request's builder, so nothing here reads a spelling as near enough (#775). A text that was edited counts only where every account the
// host names among its editors has the higher right too, since one who may only write can edit another's text.
// It reads only the core's own repository: in a project the floor and the core's review guidelines stand in the
// copy, which a sync alone changes (floor rule 8), so a sync is never asked. gh, git and Node's own modules.
// Last line: yes
// Done: when the description check asks for the owner's quote, report a failure unless at least one
// quoted line matches eligible text from a named issue. Reviewers judge whether it covers the change.
import { spawnSync } from "node:child_process";
import { under } from "./milestones.mjs";
import { FLOOR, pathIn } from "./reading.mjs";
import { parseBounded } from "./guards.mjs";
import { guardProcess } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

export const WORD = "The owner's word";
// The paths that ask for the yes, relative to the core's root.
export const asks = p => p.startsWith("floor/") || p === "roles/shared/review-guidelines.md";
// The roles the host gives that count as the higher right.
export const HIGHER = new Set(["admin", "maintain"]);
// The most issues and comment pages read for one pull request, so a description cannot make a run long.
export const MOST_ISSUES = 3, MOST_PAGES = 3;

const flat = text => String(text ?? "").normalize("NFC").replace(/\s+/gu, " ").trim();
// An issue's text as quotes are read in it: each line's ">" marks taken off, blanks as one.
export const readable = text => flat(String(text ?? "").split(/\r\n|\r|\n/u).map(l => l.replace(/^\s{0,3}(?:>\s?)+/u, "")).join("\n"));

// Where the core lies on the base (the merge's first parent, HEAD^1), as the base's manifest says, so that a pull request
// cannot steer it by the manifest it brings, and as coreAt (reading.mjs) finds it: of the manifest's path and the root,
// the first under which the base holds roles/ and the floor ("" for the core's own repository); null where neither does
// or git cannot say.
export function coreAtBase(dir, git = args => gitSync(args, { cwd: dir, encoding: "utf8", maxBuffer: 1 << 24 })) {
  const tree = git(["ls-tree", "--name-only", "HEAD^1", "--", "core-manifest.md"]);
  if (tree.status !== 0) return null;
  let prefixes = [""];
  if (tree.stdout.trim() !== "") {
    const manifest = git(["show", "HEAD^1:core-manifest.md"]);
    if (manifest.status !== 0) return null;
    prefixes = [pathIn(manifest.stdout), ""];
  }
  for (const prefix of prefixes) {
    const held = git(["ls-tree", "--name-only", "HEAD^1", "--", `${prefix}roles`, `${prefix}${FLOOR}`]);
    if (held.status !== 0) return null;
    if (held.stdout.split("\n").filter(Boolean).length === 2) return prefix;
  }
  return null;
}

// The paths of the change that ask for the yes: none where the change is not the core's own (`prefix` "" is the core's
// root; a project's copy stands under another).
export const asking = (paths, prefix) => (prefix === "" ? (paths ?? []).filter(asks) : []);

// The issues a description names as its own: "Fixes #n", "Closes #n", "Resolves #n" (each form of the word) and "Part
// of #n", at most MOST_ISSUES, each once.
export function issuesOf(body) {
  const found = [...String(body ?? "").matchAll(/\b(?:fix(?:e[sd])?|close[sd]?|resolve[sd]?|part of)\s+#(\d{1,7})\b/giu)].map(m => Number(m[1]));
  return [...new Set(found)].slice(0, MOST_ISSUES);
}

// The lines quoted under the heading WORD: each line that opens with ">", its marks taken off, blanks as one.
export function quoted(body) {
  const part = under(body, WORD);
  if (part === null) return [];
  return part.split("\n").filter(l => /^\s{0,3}>/u.test(l)).map(l => flat(l.replace(/^\s{0,3}(?:>\s?)+/u, ""))).filter(Boolean);
}

// The fewest words one piece of a quoted line holds, so that a letter or two, or common words strung by "[…]", found in
// any text is no yes. Words are counted as Unicode segments words, so a script written without blanks counts too.
export const WORDS = 3;
const segments = new Intl.Segmenter("und", { granularity: "word" });
const words = piece => [...segments.segment(piece)].filter(s => s.isWordLike).length;
// Each text segmented once and kept, the last few, since every quoted line is looked for in the same texts.
const SEGMENTED = new Map(), KEPT = 16;
const segmented = text => {
  if (!SEGMENTED.has(text)) {
    if (SEGMENTED.size >= KEPT) SEGMENTED.delete(SEGMENTED.keys().next().value);
    // Keep numbers whole even where the segmenter breaks around a mark. Record every
    // interior offset once, so repeated matches never need to scan back over marks.
    const inside = new Uint8Array(text.length);
    for (const match of text.matchAll(/\p{N}(?:\p{M}|[.:]?\p{N})+/gu))
      inside.fill(1, match.index + 1, match.index + match[0].length);
    SEGMENTED.set(text, { inside, parts: segments.segment(text) });
  }
  return SEGMENTED.get(text);
};
// Keep the segmenter's boundaries for scripts without blanks. Neither those nor a punctuation
// exception can split a number.
const bound = (text, at, exception) => {
  const { inside, parts } = segmented(text);
  return !inside[at] && (at === text.length || parts.containing(at)?.index === at || exception(text, at));
};
// Node 26 can miss a supplementary letter when the character class is followed directly by $.
const RUN = "[\\p{L}\\p{N}\\p{M}]";
const RUN_BEFORE = new RegExp(`(?<=${RUN})$`, "u"), RUN_AFTER = new RegExp(`^${RUN}`, "u");
// Where the segmenter joins a word to a "_" (emphasis: _a quote_), or to a "." or ":" with no blank after it (said:a
// quote), a boundary all the same: an unescaped "_" with no letter, digit, mark or "_" on its far side, or, at the
// piece's start only, a "." or ":" after a word, never between digits (even marked). Read by code points.
const markStart = (text, at) => {
  const m = text[at - 1], far = text.slice(0, at - 1);
  if (m === "_") {
    let i = far.length;
    while (far[i - 1] === "\\") i--;
    return (far.length - i) % 2 === 0 && !far.endsWith("_") && !RUN_BEFORE.test(far);
  }
  return (m === "." || m === ":") && RUN_BEFORE.test(far);
};
const markEnd = (text, at) => text[at] === "_" && text[at + 1] !== "_" && !RUN_AFTER.test(text.slice(at + 1));
// Whether a word runs on across an edge through an apostrophe or hyphen that joins it (owner's, well-known), where the
// segmenter may set a boundary: a joiner just outside the piece with a letter, digit or mark past it, or a joiner at the
// piece's edge with one just outside. Read by code points.
const JOIN = "['’\\-\u2010\u2011]";
const JOINED_BEFORE = new RegExp(`${RUN}${JOIN}$`, "u"), JOIN_START = new RegExp(`^${JOIN}`, "u");
const JOINED_AFTER = new RegExp(`^${JOIN}${RUN}`, "u"), JOIN_END = new RegExp(`${JOIN}$`, "u");
const runsOn = (text, piece, at, end) => {
  const before = text.slice(Math.max(0, at - 3), at), after = text.slice(end, end + 3);
  return JOINED_BEFORE.test(before) || (JOIN_START.test(piece) && RUN_BEFORE.test(before)) ||
    JOINED_AFTER.test(after) || (JOIN_END.test(piece) && RUN_AFTER.test(after));
};
// Where `piece` stands in `text` as whole words, from `from` on: the end of its first such place, or -1.
const wholeAt = (text, piece, from) => {
  for (let at = text.indexOf(piece, from); at !== -1; at = text.indexOf(piece, at + 1)) {
    const end = at + piece.length;
    if (!runsOn(text, piece, at, end) && bound(text, at, markStart) && bound(text, end, markEnd)) return end;
  }
  return -1;
};
// Whether a quoted line stands word for word in one of `texts` (each already readable()): its pieces between "[…]"
// marks in that one text, in their order, each as whole words after the one before, one of them holding WORDS words.
export function found(line, texts) {
  const pieces = String(line).split(/\[(?:…|\.\.\.)\]/u).map(flat).filter(Boolean);
  if (!pieces.some(p => words(p) >= WORDS)) return false;
  return texts.some(t => { let from = 0; return pieces.every(p => (from = wholeAt(t, p, from)) !== -1); });
}

// A new statement must fit as well as the existing comments. With one slot left,
// a statement already posted can still count, so its SHA is still worth checking.
function designAdvice(proofChanged, limit) {
  const issue = "each named issue", both = "each named issue and the full commit SHA of any design check";
  const bound = `${MOST_PAGES * 100} comments`;
  if (proofChanged) return { references: issue, reason: ". This pull request changes the approval proof, so the check cannot count a reviewer's design statement" };
  if (limit === "edits") return { references: issue, reason: ". The pull request description or a comment has more than 100 edits, so the check cannot verify the latest design statement" };
  if (limit === "comments") return { references: issue, reason: `. At ${bound} or more, the check cannot verify the latest design statement` };
  if (limit === "lastSlot") return { references: both, reason: `. Another review would bring this pull request to ${bound}, so the check could no longer verify the latest design statement` };
  return { references: both, reason: "" };
}

// The mend for a pull request, or null where nothing is asked or the yes is found. `paths`: the paths the change asks
// for (asking()); `body`: its description; `texts`: of the issues it names, the texts written by an account with the
// higher right, each readable(); `read`: whether all of it could be read, every account's right among it (false: where
// no quote is found in what was read, it fails, a bound having left the rest unread);
// `refused`: what the host did not answer, of this reader's and the design check's (countedOf, meaning-kept.mjs's
// statedWhole), which fails where no quote is found, so a read that comes back less than whole shows. Returns { mend } or
// { note }. A mend based on an incomplete approval read is unverified.
export function yesOf({ paths, body, texts, read = true, refused = [], proofChanged = false, reviewLimit = "" }) {
  if (!paths.length) return { note: "the owner's yes is not asked here: the change touches neither the floor nor the review guidelines" };
  const lines = quoted(body), issues = issuesOf(body), named = `${paths.slice(0, 3).join(", ")}${paths.length > 3 ? ", …" : ""}`;
  const quote = `quote under a heading "## ${WORD}", in lines that open with ">", the owner's words word for word from the issue's text (its description or a comment) written by an account the host gives maintain or admin, whole words in their order, one piece of ${WORDS} or more, details floor rule 11 keeps out written "[…]"; correct nothing in the quote: only a session the owner works with corrects the owner's words, in its record on the issue (AGENTS.md, "Whose words an issue holds"), so where the issue holds them uncorrected, quote them as they stand there, and never write that record yourself`;
  const { reason, references } = designAdvice(proofChanged, reviewLimit);
  const how = reason || refused.length
    ? `${quote}${reason}`
    : `${quote}; or, where the change only keeps the meaning (a path, a spelling, text moved unchanged, a name), ask an independent reviewer to give the design judgment ("Design:" in the combined code review or a separate "Design check:" in paired mode) naming the head, stating it on a line "Meaning unchanged: <the paths>" (meaning-kept.mjs). If you have permission and GitHub Actions offers the option, rerun the description job for this revision without editing a correct description. Keep the pull request unmerged until the check passes`;
  if (issues.length && lines.some(l => found(l, texts))) return { note: `the owner's yes is quoted, found word for word on ${issues.map(n => `#${n}`).join(", ")}` };
  const unanswered = `The host did not answer this run's reads of ${[...new Set(refused)].join(", ")}, so what they read could not be read whole`;
  const retry = "Check the run's read access and run the check again. If those reads still fail, file and fix the description check bug. Never pass it by hand";
  if (refused.length && issues.length) return { unverified: true, mend: own`this pull request changes ${named}, which asks the owner's yes (floor rule 3)${reason}. ${unanswered}. Mend: verify ${references} in this repository. ${retry}` };
  if (!issues.length) {
    const missing = refused.length ? `. ${unanswered}. Verify ${references} in this repository. ${retry}` : "";
    return { unverified: refused.length > 0, mend: own`this pull request changes ${named}, which asks the owner's yes (floor rule 3), and names no issue. Mend: name the issue that holds the owner's yes ("Fixes #n" or "Part of #n"), and ${how + missing}` };
  }
  if (!lines.length) return { mend: own`this pull request changes ${named}, which asks the owner's yes (floor rule 3), and quotes nothing under "${WORD}". Mend: ${how}; where the issue holds no yes for this change, file one asking the owner and leave this pull request unmerged meanwhile` };
  if (!read) return { unverified: true, mend: own`this pull request changes ${named}, which asks the owner's yes (floor rule 3), and no line it quotes under "${WORD}" stands word for word in what one run reads of ${issues.map(n => `#${n}`).join(", ")}: each issue's description and its first ${MOST_PAGES * 100} comments, each text with at most 100 edits. Mend: quote the owner's yes from a text among those. If the decision is recorded only beyond those limits, any new record must come from a session the owner works with (AGENTS.md, "Whose words an issue holds"), never this pull request's builder. Before using a named issue's description or a comment, verify that the result will stay within both limits and the author and all editors have maintain or admin rights. Keep the pull request unmerged without verifiable evidence${reason}` };
  return { mend: own`this pull request changes ${named}, which asks the owner's yes (floor rule 3), and no line it quotes under "${WORD}" stands word for word in the text of ${issues.map(n => `#${n}`).join(", ")} from an account with the higher right. Mend: ${how}; where the issue holds no yes for this change, file one asking the owner and leave this pull request unmerged meanwhile` };
}

// The query of GraphQL that gives, for each of `ids` (the host's node ids of issues, pull requests and comments, at most
// BATCH, which the host refuses past), whether it was edited and by whom: the host gives every editor, the first 100 of
// them, read through EDITED.
// The interface of GitHub's GraphQL schema that gives an issue's, a pull request's and a comment's edits (also read by
// issue-terms.mjs, beside this file): a type the schema does not hold refuses the whole query, so nothing is read.
export const EDITED = "Comment";
export const editsQuery = ids => `query { nodes(ids: [${ids.map(id => JSON.stringify(id)).join(", ")}]) { id ... on ${EDITED} { lastEditedAt userContentEdits(first: 100) { totalCount nodes { editor { login } } } } } }`;
const NODE = /^[A-Za-z0-9_=-]{1,100}$/u, BATCH = 100;
export const ghCall = (route, query) => { const r = spawnSync("gh", query === undefined ? ["api", route] : ["api", "graphql", "-f", `query=${query}`], { encoding: "utf8", maxBuffer: 1 << 24 }); return r.status === 0 ? parseBounded(r.stdout) : null; };

// The texts of the issues `issues` of `repo`, through gh: { notes: [{ login, body, id }], read }, read false where the
// comments ran past MOST_PAGES; what the host did not give, an issue or a page of its comments, is added to `refused`.
function notesOf(repo, issues, gh, refused) {
  const notes = [];
  let read = true, lastSlot = false;
  for (const n of issues) {
    const issue = gh(`repos/${repo}/issues/${n}`);
    if (!issue) { refused.push("an issue's text"); continue; }
    notes.push({ login: String(issue.user?.login ?? ""), body: issue.body, id: issue.node_id, comment: false });
    for (let page = 1; page <= MOST_PAGES; page++) {
      const one = gh(`repos/${repo}/issues/${n}/comments?per_page=100&page=${page}`);
      if (!Array.isArray(one)) { refused.push("a page of an issue's comments"); break; }
      notes.push(...one.map(c => ({ login: String(c.user?.login ?? ""), body: c.body, id: c.node_id, comment: true })));
      // (a last page still full: comments past it were not read)
      if (one.length === 100 && page === MOST_PAGES) read = false;
      if (one.length === 99 && page === MOST_PAGES) lastSlot = true;
      if (one.length < 100) break;
    }
  }
  return { notes, read, lastSlot };
}

// The host's answer on the edits of each of `ids`, in batches of BATCH: a Map of id to its node, those it gives; a
// batch it does not answer is added to `refused`.
function editsOf(ids, gh, refused) {
  const by = new Map();
  for (let at = 0; at < ids.length; at += BATCH) {
    const nodes = gh("graphql", editsQuery(ids.slice(at, at + BATCH)))?.data?.nodes;
    if (!Array.isArray(nodes)) refused.push("the texts' edits (GraphQL)");
    for (const node of Array.isArray(nodes) ? nodes : []) if (typeof node?.id === "string") by.set(node.id, node);
  }
  return by;
}

// Whether a text by an account of the higher right counts, from its node (editsOf): "yes" where it was never edited or
// every editor has the higher right too (`higher`), "no" where one has not, "past" where its editors run past the host's
// first hundred, "unread" where the host does not say.
function counts(node, higher) {
  if (node === undefined) return "unread";
  if (node.lastEditedAt === null) return "yes";
  const edits = node.userContentEdits;
  if (Array.isArray(edits?.nodes) && edits.nodes.length === 100 && edits.totalCount > 100) return "past";
  if (!Array.isArray(edits?.nodes) || edits.nodes.length === 0 || edits.totalCount !== edits.nodes.length) return "unread";
  return edits.nodes.every(edit => higher(String(edit?.editor?.login ?? ""))) ? "yes" : "no";
}

// Of the issues `issues` of `repo` (a pull request is one), the texts written by an account the host gives the higher
// right, and edited, where at all, by such accounts alone, through gh (a REST route, or "graphql" with its query):
// { notes: [{ body, comment, edited }], read }, in the host's order (the issue's description, then its comments, oldest first;
// `comment` false for the description), read false where an issue, a page of its comments, an account's right or a
// text's editors could not be read, or the comments or a text's editors ran past what is read (the texts read so far are
// kept); `refused`, of those, what the host did not answer (a bound is none), so the run can fail where it reads less
// than whole for want of an answer, never pass it unseen. For design advice, `reviewLimit` distinguishes
// exhausted comment or edit history from a last slot that another statement would fill.
export function countedOf(repo, issues, gh = ghCall) {
  const rights = new Map(), refused = [];
  // (a login of no account's form, a bot's among them, is no owner; one the host does not answer on is unread)
  const higher = login => {
    if (!/^[A-Za-z0-9-]{1,39}$/u.test(login)) return false;
    if (!rights.has(login)) { const got = gh(`repos/${repo}/collaborators/${login}/permission`); rights.set(login, got?.role_name ? got : null); }
    const right = rights.get(login);
    if (right === null) refused.push("an account's right");
    return HIGHER.has(String(right?.role_name)) && right?.user?.type === "User";
  };
  try {
    const got = notesOf(repo, issues, gh, refused), kept = got.notes.filter(note => higher(note.login));
    // (a kept text whose id is of no node's form, or whose editors the host does not give, is unread)
    const by = editsOf(kept.map(note => note.id).filter(id => typeof id === "string" && NODE.test(id)), gh, refused);
    const verdicts = kept.map(note => ({ note, verdict: counts(by.get(note.id), higher) }));
    const past = verdicts.some(({ verdict }) => verdict === "past");
    const reviewLimit = !got.read ? "comments" : past ? "edits" : got.lastSlot ? "lastSlot" : "";
    if (verdicts.some(({ verdict }) => verdict === "unread")) refused.push("a text's editors");
    const notes = verdicts.filter(({ verdict }) => verdict === "yes").map(({ note }) => ({ body: String(note.body ?? ""), comment: note.comment, edited: by.get(note.id).lastEditedAt !== null }));
    return { notes, read: got.read && !past && refused.length === 0, refused: [...new Set(refused)], reviewLimit };
  } catch { return { notes: [], read: false, refused: ["an answer of the host's"] }; }
}

// The texts of countedOf, each readable(), for the quotes: { texts, read, refused }, so a quote found among those read
// passes.
export function textsOf(repo, issues, gh = ghCall) {
  const { notes, read, refused } = countedOf(repo, issues, gh);
  return { texts: notes.map(note => readable(note.body)), read, refused };
}
