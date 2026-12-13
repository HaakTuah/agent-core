// What an agent tool may read that the commit's own files do not show, for the agent-tools check, beside the links where
// a tool reads its files and the submodules (agent-tools-links.mjs) (#2348):
// - a link in any other folder that leads where the commit holds nothing of the project's own: out of the checkout, to a
//   whole path, past another link, into a submodule, or to what an install or a build fills (node_modules, say), since
//   a tool reads its files in each folder from the one it works in up to the root, and through such a link it works
//   among files this check never reads. One that leads to a file or folder the commit holds is read where that stands.
// - an attribute .gitattributes gives a file that makes what a checkout writes differ from what git holds (a filter, Git
//   LFS's among them, a working-tree encoding or an ident), on every file this check read (readProject() keeps each), so
//   nothing it reads differs from what a tool reads, wherever the file stands, and on each file a tool takes its
//   instructions from besides, by its name, through a link or as an import of another.
// Each fails where the pull request adds or changes it and is noted where the base held it the same way, as the links'
// problems are (agent-tools-project.mjs).
import path from "node:path";
import { gitExec } from "./git-entry.mjs";
import { listing, LISTING_MAX, textOf, prefetch } from "./agent-tools-listing.mjs";
import { whereToolsRead } from "./agent-tools-links.mjs";
import { ruleByName } from "./rule-files.mjs";
import { show } from "./agent-tools-entries.mjs";
import { own } from "./own-mend.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

// The way the text `text` of the link `at` names from the checkout's root, read as a string and nothing followed: as
// Linux reads it, a backslash part of a name, and with `win`, as Windows does, either slash a separator; as { to, via },
// `to` the path it ends at ("." the checkout's root) and `via` each path a ".." steps back out of on the way, which Linux
// reads as what stands there, a link among them; null where it leaves the checkout, is a whole path or is longer than
// Linux lets a link's text be (4095 bytes), so no text costs more than that bound to read.
const LINK_TEXT_MAX = 4095;
export function namedWay(at, text, win = false) {
  if (text === null || Buffer.byteLength(text) > LINK_TEXT_MAX || path.posix.isAbsolute(text) || path.win32.isAbsolute(text) || /^[A-Za-z]:/u.test(text)) return null;
  const here = path.posix.dirname(at).split("/").filter(n => n && n !== "."), via = [];
  for (const n of (win ? text.replace(/\\/gu, "/") : text).split("/")) {
    if (n === "" || n === ".") continue;
    if (n !== "..") { here.push(n); continue; }
    if (!here.length) return null;
    via.push(here.join("/"));
    here.pop();
  }
  return { to: here.join("/") || ".", via };
}
// Whether the way `way` ends at what the listing `l` holds of the project's own, read plainly: each folder a ".." steps
// out of and each folder on the way to where it ends a plain folder of the commit's, the root's way too, and where it
// ends the root, a folder, a file or a link (read where it stands), never a submodule or nothing; each step read only
// once those before it hold, so a way of any length costs no more than the folders the commit holds.
const heldWay = (l, way) => {
  if (!way || !way.via.every(p => l.dirs.has(p))) return false;
  if (way.to === ".") return true;
  const names = way.to.split("/");
  for (let i = 1; i < names.length; i++) if (!l.dirs.has(names.slice(0, i).join("/"))) return false;
  return l.dirs.has(way.to) || (l.ids.has(way.to) && !l.gitlinks.has(way.to));
};
// Each link of the commit `rev` that stands where no tool reads its files (those are linkProblems()'s) and leads, as
// Linux or Windows reads its text, where the commit holds nothing of the project's own, as [its problem, the link and
// its target].
export function linksOut(root, rev) {
  const l = listing(root, rev);
  prefetch(root, rev, l.links);
  return l.links.filter(at => !whereToolsRead(at)).filter(at => {
    const text = textOf(root, rev, at) ?? null;
    return ![false, true].every(win => heldWay(l, namedWay(at, text, win)));
  }).map(at => [own`${show(at)} is a link that leads where this commit holds no file or folder of the project's own (out of the checkout, a whole path, past another link, into a submodule, or to what an install or a build fills, as node_modules), so an agent tool that works through it reads files this check never reads. Mend: point it at a file or folder the project commits, with no link or submodule on the way, or replace it with what it leads to, committed in the project, in this pull request`, `${at}\0${l.ids.get(at)}`]);
}
// Whether a tool takes its instructions from the path `at`, beside the files whereToolsRead() names: a rule file by its
// name, as rule-files.mjs's ruleByName() reads one (an entry file's name in any folder, and every file in a tool's own
// folder of instructions, Kiro's, Antigravity's, Copilot's in .github and the rest). Each tool names its own, so no
// reading of a commit finds them without the core's one list of those names; what such a file imports by its own text
// is read from it (imported()).
const toolReads = at => whereToolsRead(at) || ruleByName(at);
// The attributes that make what a checkout writes differ from what git holds, beyond line ends: all git's others that
// act on a checkout (gitattributes(5), "Effects", "Checking-out and checking-in").
const CHANGERS = ["filter", "working-tree-encoding", "ident"];
// The files of the listing `l` of the commit `rev` that the path `at`, of a file or a link, leads to, as Linux or Windows
// reads a link's text, followed through further links, each way held as linksOut() reads it; a folder leads to none,
// each file below it keeping its name and a link below it read as itself.
const leadsTo = (root, rev, l) => {
  const ends = (at, seen) => {
    if (l.blobs.has(at)) return [at];
    if (!l.linked.has(at) || seen.has(at)) return [];
    seen.add(at);
    const text = textOf(root, rev, at) ?? null;
    return [...new Set([false, true].map(win => namedWay(at, text, win)).filter(way => heldWay(l, way)).map(way => way.to))].flatMap(to => ends(to, seen));
  };
  return at => ends(at, new Set());
};
// The paths a file's text `text` imports, as [the path the import is read from, the name]: Claude Code's and Gemini
// CLI's "@" and a path, and Antigravity's "@[a label](a path)", each from the file `at`'s folder, and Kiro's
// "#[[file:a path]]" from the root, with a line range after it or without. Read from every file a tool takes its
// instructions from, a code span's text and a word's trailing mark too, since reading more only holds more.
const importsOf = (at, text) => [
  ...[...text.matchAll(/(?:^|\s)@([^\s@]+)/gu)].flatMap(([, n]) => [n, bare(n)]).map(n => [at, n]),
  ...bracketed(text, "@[", (from, end, path) => {
    const stop = text[end + 1] === "(" ? path(end + 2) : -1;
    return stop > end + 2 && text[stop] === ")" ? [text.slice(end + 2, stop), stop + 1] : null;
  }).map(n => [at, n]),
  ...bracketed(text, "#[[file:", (from, end) => (end > from && text[end + 1] === "]" ? [text.slice(from, end), end + 2] : null))
    .flatMap(n => [n.trim(), n.split(":")[0].trim()]).map(n => [".", n]),
];
// The name `n` without the marks a sentence puts after a word.
const TRAILING = new Set(".,;:!?)]}\"'`>");
function bare(n) {
  let end = n.length;
  while (end > 0 && TRAILING.has(n[end - 1])) end--;
  return n.slice(0, end);
}
// A function that gives the first place at or after `from` where `stops` holds, for a `from` that never goes back, so
// each part of `text` is read once however many starts share it (tests/backtracking-test.mjs).
function scanner(text, stops) {
  let last = -1;
  return from => {
    if (from > last) for (last = from; last < text.length && !stops(text[last]); last++);
    return last;
  };
}
// Each name `after` reads in `text` where `open` starts a label that a "]" ends on its line: `after(from, end, path)` is
// given where the label starts and ends, and a scanner() to a ")" or a space, and gives the name and where the next
// `open` may start, or null. One pass: a label's end and a path's are each found once for every start before them.
function bracketed(text, open, after) {
  const label = scanner(text, c => c === "]" || c === "\n"), path = scanner(text, c => c === ")" || /\s/u.test(c)), names = [];
  for (let at = text.indexOf(open); at !== -1; ) {
    const from = at + open.length, end = label(from), found = text[end] === "]" ? after(from, end, path) : null;
    if (found) names.push(found[0]);
    at = text.indexOf(open, found ? found[1] : at + 1);
  }
  return names;
}
// What each file of `files` imports (importsOf()), and what those import in turn, each as the files of the commit it
// leads to (leadsTo()).
function imported(root, rev, l, files, to) {
  const held = new Set(files), work = [...files];
  prefetch(root, rev, work);
  while (work.length) {
    const at = work.pop();
    for (const [from, name] of importsOf(at, textOf(root, rev, at) ?? ""))
      for (const way of [namedWay(from, name), namedWay(from, name, true)])
        for (const f of way ? to(way.to) : []) if (!held.has(f)) { held.add(f); work.push(f); }
  }
  return held;
}
// Each file of the commit `rev` that this check read (`readFrom`) or a tool reads (by its name, through a link that
// stands where it reads, or as an import of one it reads) to which its .gitattributes give such an attribute, as [its
// problem, the file, its object and the attribute], read by git's own reader from the commit's attributes; one problem
// where git cannot read them.
export function attributesChanging(root, rev, readFrom = new Set(), times = null) {
  const start = times && performance.now();
  const l = listing(root, rev), to = leadsTo(root, rev, l);
  const tools = [...l.blobs, ...l.links].filter(toolReads).flatMap(to);
  const files = [...new Set([...[...l.blobs].filter(at => readFrom.has(at)), ...imported(root, rev, l, tools, to)])].sort();
  const at = times && performance.now();
  if (!files.length) return [];
  let out;
  try { out = gitExec(["--no-replace-objects", "check-attr", `--source=${rev}`, "-z", "--stdin", ...CHANGERS], { cwd: root, encoding: "utf8", input: `${files.join("\0")}\0`, stdio: ["pipe", "pipe", "ignore"], maxBuffer: LISTING_MAX }); } catch {
    return [[own`git could not read the attributes this commit's .gitattributes give the files an agent tool or this check reads, so whether a checkout writes them as git holds them is not known. Mend: run the check again with git 2.40 or later; where it fails the same way, mend what git says of .gitattributes, in this pull request`, `attributes\0${rev}`]];
  }
  const checked = times && performance.now();
  const parts = out.split("\0"), found = [];
  for (let i = 0; i + 2 < parts.length; i += 3) {
    const [at, name, value] = parts.slice(i, i + 3);
    if (value !== "unspecified" && value !== "unset") found.push([own`${show(at)}, which an agent tool or this check reads, has the attribute ${name} (${value}) from .gitattributes, so what a checkout writes there may differ from what git holds, which is all this check reads. Mend: take that attribute off the file, in this pull request`, `${at}\0${l.ids.get(at)}\0${name}\0${value}`]);
  }
  if (times) Object.assign(times, { files: files.length, collect: at - start, checkAttr: checked - at, attributes: performance.now() - start });
  return found;
}
