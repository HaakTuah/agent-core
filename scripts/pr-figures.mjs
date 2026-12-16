// Last line: yes. No later check compares the description's byte counts with the pull request's head.
// Done: reject a count in the forms below that disagrees with the named file's size or split mark, or, where the
// head and merge measure starts alike, with a role's start or cap or the space left for a project builder.
//
// Exact byte counts in the core's own pull request descriptions ("No description left untrue", roles/shared/how-to-work.md;
// #1968). Run by pr-form.mjs from pr-description.mjs. The head is HEAD^2 of the host's merge, so that a later change
// to the base never changes a count. Git gives the sizes of regular files as stored. The total read (read-total.mjs)
// gives each role's start in bytes, without the cost of opens, and size.mjs reads the caps, AGENTS.md's share included.
// The space left for a project builder is that mark less the start that project-start.mjs measures on the same tree.
// GitHub can require a check but has no rule comparing description text to blob sizes or the core's start caps.
// The description supplies no argument to git, no path to open and no code to run. No count is required.
//
// On one line, a sentence or list item opening with a path in backticks and "is N bytes" or "(N bytes)", or "the
// reviewer's start is N bytes of M" (any role, the cap optional), including the report "node scripts/size.mjs" gives.
// It also reads "under the split mark (N bytes of M)" after a path and "the size marks leave a project builder's
// start N bytes after it". Other wording, estimates, comparisons with another revision and live counts stay with the
// reviews. As for archive keys, leave out quotes and comments, here also code blocks. One failure gives the line, the count and its mend.
import { gitSync } from "./git-entry.mjs";
import { parseBounded } from "./guards.mjs";
import { own } from "./own-mend.mjs";
import { linesOf } from "./pr-head.mjs";
import { projectStart } from "./project-start.mjs";
import { total, tree } from "./read-total.mjs";
import { REVISION, guardProcess } from "./revision.mjs";
import { AGENTS, PROJECT, capOf } from "./size.mjs";
guardProcess();

const N = String.raw`(\d{1,3}(?:,\d{3})+|\d+)`;
const FILE = new RegExp("^`([\\w./-]+)`(?: is (?:now )?|: | \\()" + N + " bytes?\\b", "iu");
// Read the whole claim. A free prefix, parenthesis or trailing clause can name another revision.
// In #2433 the quoted rule title in the citation becomes a bar in linesOf.
const splitLead = /^(?:the change fits|\*\*the choice stands in a file of its own from the start\*\* \(`roles\/shared\/how-to-work\.md`, \|\)), which keeps /iu;
const SPLIT = new RegExp("^`([\\w./-]+)` (under|past) the split mark \\(" + N + " bytes? of " + N + "(?:; the (?:rest stays|refusals' words stand in the choice's file))?\\)", "iu");
const START = new RegExp("^the ([a-z][a-z-]*)['’]s start (?:is (?:now )?(?:at )?|at )" + N + "(?: bytes?(?: of " + N + ")?| of " + N + " bytes?)", "iu");
const ROOM = new RegExp("^the size marks leave a project builder['’]s start " + N + " bytes? after it", "iu");
const number = text => Number(text.replaceAll(",", ""));
const end = /^(?: here| at this head| on this branch(?:, (?:the newest main|`main`'s newest commit) merged in)?)?\.?$/iu;
const report = "`node scripts/size.mjs`", given = report + " gives ";
const keep = span => span === report || /^`[\w./-]+`$/u.test(span);

// A whole subject names its own start, or follows "what every role reads at its start:" (#2383).
function startOf(sentence) {
  const words = sentence.startsWith(given) ? sentence.slice(given.length) : sentence;
  const line = words.replace(/^(?:the new item fits )?what every role reads at its start: the ([a-z-]+['’]s) is /iu, "the $1 start is ");
  const m = START.exec(line);
  if (!m || !end.test(line.slice(m[0].length))) return null;
  const cap = m[3] ?? m[4];
  return { role: m[1].toLowerCase(), bytes: number(m[2]), cap: cap ? number(cap) : null };
}

// Keep only the subjects of a count in code marks. A file path names only itself, never another path with a common
// leaf name. A further qualification ("bytes more", "bytes on main") is no claim about the head.
function claims(body) {
  const out = [];
  for (const { at, text, prose } of linesOf(body, keep)) {
    if (!prose.trim()) continue;
    const line = text.trim().replace(/^(?:[-*+]|\d+[.)]) +/u, "");
    for (const sentence of line.split(/(?<=\.) +/u)) {
      const file = FILE.exec(sentence);
      if (file && end.test(sentence.slice(file[0].length).replace(/^\)/u, ""))) out.push({ at, file: file[1], bytes: number(file[2]) });
      const room = ROOM.exec(sentence);
      if (room && end.test(sentence.slice(room[0].length))) out.push({ at, role: PROJECT.what, left: number(room[1]) });
      const comparison = sentence.replace(splitLead, ""), split = SPLIT.exec(comparison);
      if (split && end.test(comparison.slice(split[0].length))) out.push({ at, file: split[1], under: split[2].toLowerCase() === "under", bytes: number(split[3]), cap: number(split[4]) });
      const start = startOf(sentence);
      if (start) out.push({ at, ...start });
    }
  }
  return out;
}

// These files define how size.mjs and the total read count starts, including how a project's skills are named and
// described. Only the merge checkout's readers run. When the head held other definitions, leave the start figures to
// review and say so. A failed comparison is no evidence either way.
const MEASURE = ["size", "read-total", "reading", "file-size", "project-start", "kit-skills"].map(name => `scripts/${name}.mjs`);
function sameMeasure(rev, git) {
  const r = git(["diff", "--quiet", rev, "HEAD", "--", ...MEASURE], { encoding: "utf8" });
  if (r.error || (r.status !== 0 && r.status !== 1)) return null;
  return r.status === 0;
}

// The snapshot readers also work on older trees where a role, skill or hook can be absent. Give them the
// directories from the recursive listing. A failed read of a listed file cannot count as an absent input.
function startsAt(t, files) {
  const markdown = [...files.keys()].filter(file => file.endsWith(".md")).sort();
  const list = folder => markdown.filter(file => file.startsWith(folder + "/") && file.lastIndexOf("/") === folder.length);
  let missing = false;
  const checked = get => file => {
    if (!files.has(file)) return null;
    const value = get(file);
    if (value == null) missing = true;
    return value;
  };
  const read = checked(t.read), starts = total({ read, list, size: checked(t.size) }, []);
  if (missing) return null;
  const project = projectStart(read, list);
  return { starts, project: missing ? null : project };
}

// A single recursive listing supplies sizes and directory membership. A regular blob without a size
// (for instance, Git reports BAD for a missing object) invalidates the listing.
function listedFiles(rev, git) {
  const r = git(["ls-tree", "-rlz", rev], { encoding: "utf8", maxBuffer: 1 << 22 });
  if (r.status !== 0 || r.error || !r.stdout?.endsWith("\0")) return null;
  const files = new Map();
  for (const entry of r.stdout.split("\0")) {
    const m = /^100(?:644|755) blob [a-f0-9]+ +(\d+)\t([^]+)$/u.exec(entry);
    if (m) files.set(m[2], Number(m[1]));
    else if (entry.startsWith("100")) return null;
  }
  return files.size ? files : null;
}

// One listing regardless of the number of names. No request for a role, no reading of the rule files. A test uses
// HEAD in a checkout without a merge. A missing checkout or an incomplete answer gives no evidence.
export function counts(starts, rev = "HEAD^2", git = gitSync, snapshot = tree) {
  if (!REVISION.test(rev)) return null;
  const files = listedFiles(rev, git);
  if (!files) return null;
  const same = !starts || sameMeasure(rev, git);
  if (same === null) return null;
  const roles = new Map(), t = snapshot(rev);
  if (starts && same) {
    const measured = startsAt(t, files);
    if (!measured) return null;
    // size.mjs matches the head. Its own cap calculation can reuse the listing for AGENTS.md's share.
    const { starts: read, project } = measured;
    for (const role of read.roles) roles.set(role, { bytes: read.readers.get(`the role ${role}, at its start`).bytes, cap: capOf(role, files.has(AGENTS.file)) });
    if (project) roles.set(PROJECT.what, { bytes: project.total, cap: PROJECT.mark });
  }
  return { files, roles, changed: !same, split: parseBounded(t.read(".github/sizes.json") ?? "{}")?.split };
}

const unread = own`the description gives byte counts and the pull request's head could not be read. Mend: check out the merge with both parents and run the description check again, with a listing within 4 MB and the head's files within the limits of scripts/read-total.mjs`;
const unreadFigures = count => ({ count, mend: unread, unread: true });

// The file's byte length or the role's start. Read a mark or a cap only where claimed. A project start's space is
// the difference, not the number of bytes read.
function matches(c, bytes, cap) {
  if (c.left != null) return cap - bytes === c.left;
  if (c.bytes !== bytes || (c.cap != null && c.cap !== cap)) return false;
  return c.under == null || (c.under ? bytes < cap : bytes > cap);
}

function mismatch(c, bytes, cap) {
  const room = c.left != null, limited = room || c.cap != null;
  if (limited && !Number.isSafeInteger(cap)) return { mend: unread, unread: true };
  if (matches(c, bytes, cap)) return null;
  const what = c.file ?? (room ? PROJECT.what : `the ${c.role}'s start`);
  const command = c.file ? "git ls-tree -rl HEAD" : "node scripts/size.mjs";
  return { mend: own`line ${c.at} of the description gives a wrong count for ${what}: the head has ${bytes} byte${bytes === 1 ? "" : "s"}${limited ? ` of ${cap}` : ""}. Mend: check the head with ${command} and bring the description to it in one edit` };
}

// A name the head does not hold can be a file or role of another repository. It counts as no check.
export function figures(body, read = counts) {
  const asked = claims(body);
  let count = 0;
  if (!asked.length) return { count, mend: null };
  let got;
  try { got = read(asked.some(c => c.role)); } catch { got = null; }
  if (!got) return unreadFigures(count);
  for (const c of asked) {
    const role = got.roles.get(c.role), bytes = c.file ? got.files.get(c.file) : role?.bytes;
    // The project builder is a known subject. A missing template can prevent its measurement (size.mjs).
    if (bytes === undefined) {
      if (c.left != null && !got.changed) return unreadFigures(count);
      continue;
    }
    count++;
    const fault = mismatch(c, bytes, c.file ? got.split : role.cap);
    if (fault) return { count, ...fault };
  }
  const note = got.changed ? "The head and merge differ in the files that measure starts. Check the start figures in review on the pull request's head." : "";
  return { count, mend: null, note };
}
