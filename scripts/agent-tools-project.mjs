// A project's agent tools as one commit holds them: what is configured there, the tool files it reads, and each problem
// a link, a letter case, a submodule or an attribute makes of them (agent-tools-links.mjs, agent-tools-unseen.mjs).
import fs from "node:fs";
import path from "node:path";
import { commitReader, listing, notFile, shownNotBlob, libraryHolds, prefetch, LISTING_MAX } from "./agent-tools-listing.mjs";
import { configured } from "./agent-tools-configured.mjs";
import { commitProblems, SERVER_FILE } from "./agent-tools-links.mjs";
import { libraryUnread } from "./agent-tools-library.mjs";
import { linksOut, attributesChanging } from "./agent-tools-unseen.mjs";
import { fold } from "./agent-tools-entries.mjs";
import { ignoredAt, ignoredDone } from "./git-objects.mjs";
import { gitSync } from "./git-entry.mjs";
import { ownText } from "./own-read.mjs";
import { own as ownMend } from "./own-mend.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

// The project at `root`, at its working tree or at a commit `rev`: configured()'s answer. Nothing is read through a
// link, at a commit (where git lists nothing below one) or in the working tree: each link where a tool reads its files
// is a problem of its own (linkProblems()), so what it leads to is never read, and the head and the base read alike.
export function readProject(root, rev = null, linkedOnMain = () => false, alias = f => f, base = null) {
  // Temporary timings for #2684, only in the 20,000-file test.
  const times = process.argv.includes("--phase-times") ? { checks: 0, viaLink: 0, ownText: 0 } : null;
  const start = times && performance.now();
  const commit = rev ? commitRead(root, rev, alias) : null;
  // (in the working tree, a path with a link anywhere on its way is read as holding nothing: a link of the file system's,
  // or one git's HEAD holds, which a checkout with core.symlinks off writes as a plain file of the link's text)
  const linkedAtHead = rev ? null : listing(root, "HEAD").linked;
  const viaLink = f => f.split("/").some((_, i, parts) => { const p = parts.slice(0, i + 1); if (linkedAtHead.has(p.join("/"))) return true; try { return fs.lstatSync(path.join(root, ...p)).isSymbolicLink(); } catch { return false; } });
  // (in the working tree, a file git ignores is a person's or a machine's own, as a .claude/settings.local.json mostly
  // is, and no file of the project's: floor rule 18)
  // (each path a text was read from is kept, so the attributes of every file this check reads are read too: what it
  // reads is what a checkout writes, wherever the file stands; agent-tools-unseen.mjs)
  const readFrom = new Set();
  const kept = (at, text) => { if (text !== null) readFrom.add(at); return text; };
  // (what git ignores of the Markdown files of agents and commands, asked together; any other path, one at a time)
  const ignored = ignoredReader(root, rev, times);
  const prepared = times && performance.now();
  const read = rev ? f => kept(alias(f), commit.read(f))
    : f => {
      const at = times && performance.now();
      const through = viaLink(f);
      const checked = times && performance.now();
      if (times) { times.checks++; times.viaLink += checked - at; }
      if (through) return null;
      const text = ownText(path.join(root, f), { root });
      if (times) times.ownText += performance.now() - checked;
      return kept(f, text === null || ignored(f) ? null : text);
    };
  // (the names in a folder of the project, at the commit or in the working tree, where what git ignores is left out, as
  // read() leaves it, so a folder walked whole reads as the commit's does)
  const names = dir => {
    if (rev) return commit.names(dir);
    if (dir !== "." && viaLink(dir)) return [];
    try { return fs.readdirSync(path.join(root, dir)).filter(n => !ignoredAt(root, dir === "." ? n : `${dir}/${n}`)); } catch { return []; }
  };
  const skills = folder => names(folder).filter(n => read(`${folder}/${n}/SKILL.md`) !== null);
  // (whether the project holds a path as a link: git's mode 120000 at a commit, a link in the working tree)
  // (or on main, as `linkedOnMain` says: the base, which a hook fetches from until the pull request merges)
  // (anything but a plain file: a link, a folder or a submodule, in the commit's listing; in the working tree, the
  // commit it stands on too, where a submodule shows as an empty folder)
  const own = at => notFile(listing(root, rev ?? "HEAD"), at) || shownNotBlob(root, rev ?? "HEAD", at) || (!rev && (() => { try { const st = fs.lstatSync(path.join(root, at)); return st.isSymbolicLink() || st.isDirectory(); } catch { return false; } })());
  const linked = at => own(at) || linkedOnMain(at);
  const commitRev = rev ?? "HEAD";
  // (with `alias`, each path read from another, as mendedIds() reads a link's files in its place: its Markdown files too)
  // (the file a library's commit holds at a path, at this commit's pin and at the base's, which a hook reads until the pull
  // request merges: anything but a plain file at either is the answer, else what this commit's pin reads as)
  const inLibrary = (library, rest) => { const held = [commitRev, ...(base ? [base] : [])].map(r => libraryHolds(root, r, library, rest)); return held.includes("link") ? "link" : held.includes("other") ? "other" : held[0]; };
  // (the working tree read, git's process of what it ignores is stopped: what it read is as of now, and it holds the folder)
  let project;
  try { project = configured(read, skills, names, linked, () => [...agentMarkdown(root, commitRev), ...(alias.markdown ?? [])], inLibrary, () => serverFiles(root, commitRev, alias)); } finally { if (!rev) ignoredDone(root); }
  const configuredAt = times && performance.now();
  // (read at the commit, the working tree's at HEAD, the pull request's head: a file not committed, ignored or not, is
  // no file of the project's, and the base is read the same way)
  // (and what a tool may read that the commit's files do not show: agent-tools-unseen.mjs; the library that carries the
  // core held to the base, where one is read against: agent-tools-library.mjs)
  for (const [problem, text] of [...commitProblems(root, commitRev, base), ...linksOut(root, commitRev), ...attributesChanging(root, commitRev, readFrom, times)]) { project.problems.push(problem); project.texts.set(problem, text); project.baselined.add(problem); }
  libraryUnread(root, commitRev, base).forEach(note => project.notRead.add(note));
  if (!rev && listing(root, "HEAD").failed) project.problems.push(ownMend`the commit HEAD cannot be listed by git (an error, or names past ${LISTING_MAX} bytes), so this check cannot read the tools' files there. Mend: run the check again; where it fails the same way, take out of this pull request what makes its tree too large to list`);
  if (times) {
    const end = performance.now();
    Object.assign(times, { setup: prepared - start, configured: configuredAt - prepared, read: readFrom.size, total: end - start });
    console.error("phase2684", rev ? "base" : "worktree", ...Object.entries(times).map(([k, v]) => k + "=" + Math.round(v)));
  }
  return project;
}
// The reader of a commit's files, its Markdown files of agents and commands, which are most of what is read there, asked
// of git together first.
function commitRead(root, rev, alias) {
  prefetch(root, rev, agentMarkdown(root, rev));
  return commitReader(root, rev, alias);
}
// Whether git ignores a file of the working tree (none at a commit, which has no such file): what ignoredTogether()
// answered for the Markdown files of agents and commands, else asked of git alone.
function ignoredReader(root, rev, times) {
  if (rev) return null;
  const files = agentMarkdown(root, "HEAD");
  const at = times && performance.now();
  const known = ignoredTogether(root, files, times);
  if (times) { times.ignore = performance.now() - at; times.known = known.size; }
  return f => (known.has(f) ? known.get(f) : ignoredAt(root, f));
}
// Whether git ignores each of `files` in the working tree, as a Map, in one process of `git check-ignore`, with the arguments
// and the reading of its answer that git-objects.mjs's ignoredAt() uses for one path (#696: a process's answer for each of
// tens of thousands of files is most of what reading them costs). A name that holds a line's end is left out; where git
// refuses any path, as one beyond a link, or does not answer to the end, nothing is known and each is asked alone.
function ignoredTogether(root, files, times) {
  const known = new Map(), plain = files.filter(f => !/[\r\n]/u.test(f));
  if (plain.length < 2) return known;
  // (a file the index holds is no ignored file whatever .gitignore says, which git's own answer for one is too, so only the
  // rest is asked: git's check of each path costs most of what the whole costs)
  let tracked;
  try { tracked = new Set(gitSync(["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).stdout?.split("\0")); } catch (e) { if (e.refused) throw e; tracked = new Set(); }
  for (const f of plain) if (tracked.has(f)) known.set(f, false);
  const asked = plain.filter(f => !known.has(f));
  if (times) { times.tracked = known.size; times.asked = asked.length; }
  if (!asked.length) return known;
  let done;
  try { done = gitSync(["check-ignore", "--stdin", "-z", "-v", "-n"], { cwd: root, input: `${asked.join("\0")}\0`, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["pipe", "pipe", "ignore"] }); } catch (e) { if (e.refused) throw e; return known; }
  const fields = done.stdout?.split("\0") ?? [];
  if (done.error || (done.status !== 0 && done.status !== 1) || fields.length !== 4 * asked.length + 1) return known;
  // (each answer names its path: one that names another is left to be asked alone)
  asked.forEach((f, i) => { if (fields[4 * i + 3] === f) known.set(f, fields[4 * i + 2] !== "" && !fields[4 * i + 2].startsWith("!")); });
  return known;
}
// Each .mcp.json and .github/mcp.json the commit `rev` holds, in any folder, as Copilot reads them, and with `alias` those
// a link's files put in its place (#2250).
const serverFiles = (root, rev, alias) => [...new Set([...listing(root, rev).blobs].filter(at => SERVER_FILE.test(at)).concat(alias.servers ?? []))].sort();
// Claude Code's folders of agents and commands, and each Markdown file the commit `rev` holds below one, in whatever case
// the folder stands, which Claude Code reads.
const AGENT_DIRS = [".claude/agents", ".claude/commands"];
export const agentFile = at => { const parts = at.split("/"); return parts.length > 2 && AGENT_DIRS.includes(fold(parts.slice(0, 2).join("/"))) && /\.md$/iu.test(at); };
function agentMarkdown(root, rev) {
  return [...listing(root, rev).blobs].filter(agentFile).sort();
}
