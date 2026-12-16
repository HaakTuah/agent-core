// Tests of agent-tools.mjs (floor topic 15, "An agent's own tools are code with its sign-ins") on very large projects
// (#696): a path of thousands of folders, thousands of links below agents, tens of thousands of Markdown files below
// agents. Each case a made-up project in a temporary git repository, never a real one, built in one `git fast-import`,
// and run as the command runs it. The path's is held by memory (the run's heap is bounded, so the cost of its depth
// shows as a crash and not as a number of seconds); the others by time, in bounds a run on a slow machine keeps well
// within and the reading before #696's fix (a round trip to git for each file) passed twice over. The listing's folders are
// held against their definition on a small tree.
//
//   node tests/agent-tools-large-test.mjs
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";
import { SCRIPT, git, env, KIT } from "../scripts/agent-tools-scratch.mjs";
import { listing, prefetch, textOf, texts } from "../scripts/agent-tools-listing.mjs";
import { afresh } from "../scripts/agent-tools.mjs";
import { mended, unknown } from "../scripts/mend.mjs";
import { ownMendOf } from "../scripts/own-mend.mjs";

const { ok, done } = tally();
const LINKS = process.platform !== "win32";
const WORKTREE_PATH = 120;

// A project of `files` (a path to its text, or { link } for a link) as a pull request's merge checkout: the base is the
// first parent, and the change a file of its own, so nothing of what is read is new.
function big(files) {
  const dir = scratchDir("agent-tools-large-");
  git(dir, "init", "-q", "-b", "main");
  const all = new Map([[".claude/settings.json", KIT], ["checks/licences.json", JSON.stringify({ lockfiles: [] })], ["README.md", "a\n"], ...Object.entries(files)]);
  const commit = (ref, message, map, from) => {
    let s = `commit ${ref}\ncommitter t <t@example.invalid> 1700000000 +0000\ndata ${message.length}\n${message}\n${from ? `from ${from}\n` : "deleteall\n"}`;
    for (const [at, text] of map) s += typeof text === "object" ? `M 120000 inline ${at}\ndata ${text.link.length}\n${text.link}\n` : `M 100644 inline ${at}\ndata ${Buffer.byteLength(text)}\n${text}\n`;
    return s;
  };
  const head = new Map([["README.md", "b\n"]]);
  execFileSync("git", ["fast-import", "--quiet"], { cwd: dir, env, input: commit("refs/heads/main", "base", all) + commit("refs/heads/change", "change", head, "refs/heads/main"), maxBuffer: 1 << 28 });
  const merge = git(dir, "commit-tree", git(dir, "rev-parse", "change^{tree}"), "-p", "main", "-p", "change", "-m", "merge");
  // (the merge is checked out, but a path past WORKTREE_PATH characters stays in the index and the commit, unwritten as a
  // file: Windows' limit on a path is 260 and the command reads those through git, not as files, so a path of thousands
  // of folders is the same project on every system)
  git(dir, "update-ref", "--no-deref", "HEAD", merge);
  git(dir, "read-tree", merge);
  execFileSync("git", ["checkout-index", "-f", "-z", "--stdin"], { cwd: dir, env, input: [...all.keys()].filter(at => at.length <= WORKTREE_PATH).map(at => `${at}\0`).join(""), maxBuffer: 1 << 28 });
  return dir;
}
// The command's run in `dir`, with Node's heap bounded to `heap` megabytes where given: { status, out, seconds }.
function ran(dir, heap) {
  const at = Date.now(), r = spawnSync(process.execPath, [SCRIPT, "checks/licences.json"], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 28, env: { ...env, ...(heap ? { NODE_OPTIONS: `--max-old-space-size=${heap}` } : {}) } });
  return { status: r.status, out: `${r.stdout}${r.stderr}`, seconds: (Date.now() - at) / 1000 };
}
const deep = n => { const out = {}; let at = ""; for (let i = 0; i < n; i++) { at += at ? "/d" : "d"; out[`${at}/f.txt`] = "x\n"; } return out; };
const clean = r => r.status === 0 && /^ok /mu.test(r.out) && !/FAIL/u.test(r.out);

// ---- a path of many folders: the memory of reading it does not grow with the cube of its depth ----
// (the heap is held to 200 MB; a path of 1,500 folders, a file on each, needed more than 1.5 GB before the fix, the
// folders being built once for each entry on their way, and are now built once each)
for (const [n, what] of [[300, "a path 300 folders deep, a file on each"], [1500, "a path 1,500 folders deep, a file on each"]]) {
  const r = ran(big(deep(n)), 200);
  ok(clean(r), `${what}, is read in a heap of 200 MB`, `status ${r.status}: ${r.out.slice(0, 300)}`);
}

// ---- the listing's folders are the ones on the way to an entry, as before ----
{
  const dir = big({ "a/b/c.txt": "x\n", "a/d.txt": "x\n", "e/f/g/h.txt": "x\n", "e/f/i.txt": "x\n", "top.txt": "x\n", "a/b/l": { link: "c.txt" } });
  afresh();
  const l = listing(dir, "HEAD"), ways = [...l.ids.keys()].flatMap(at => at.split("/").slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join("/"))), want = new Set(ways);
  ok(l.dirs.size === want.size && [...want].every(d => l.dirs.has(d)) && l.dirs.has("e/f/g") && !l.dirs.has("top.txt") && !l.dirs.has("a/b/c.txt"), "the folders a listing holds are those on the way to an entry, a link's too, each once", [...l.dirs].join(" "));
  ok([...l.children.get("e/f")].sort().join() === "g,i.txt" && l.children.get(".").has("top.txt") && l.children.get("a/b").has("l"), "and each folder's names are its entries and its folders", JSON.stringify([...l.children]));
}

// ---- thousands of Markdown files below agents ----
{
  const files = {};
  for (let i = 0; i < 20000; i++) files[`.claude/agents/g${i % 50}/a${i}.md`] = `# a${i}\n`;
  const r = ran(big(files));
  ok(clean(r) && r.seconds < 12, `20,000 Markdown files below agents are read in seconds (${r.seconds.toFixed(1)} s)`, `status ${r.status}: ${r.out.slice(0, 300)}`);
}
// (#2460: one batch of bodies alone is larger than the heap, and larger than the whole cache)
{
  const files = {};
  for (let i = 0; i < 4096; i++) files[`.claude/agents/g${i % 50}/a${i}.md`] = `# a${i}\n`.padEnd(24 * 1024, "x");
  const r = ran(big(files), 80);
  ok(clean(r) && r.seconds < 12, `4,096 distinct 24 KiB agent files are read in an 80 MiB heap in seconds (${r.seconds.toFixed(1)} s)`, `status ${r.status}: ${r.out.slice(0, 300)}`);
}
{
  const full = "a".repeat(65536), files = { a: full, b: full, c: full + "x", d: "é\n\0z", e: "" };
  const dir = big(files);
  afresh();
  for (const rev of ["HEAD", "main"]) {
    prefetch(dir, rev, Object.keys(files));
    ok(Object.entries(files).every(([name, text]) => textOf(dir, rev, name) === text), `the batch at ${rev} reads a repeated blob, one beyond the cache limit, UTF-8 with a NUL and an empty file exactly`);
  }
  ok(texts.size === 3, "the cache counts each blob within its limit once across paths and commits", texts.size);
  afresh();
  git(dir, "replace", git(dir, "rev-parse", "HEAD:a"), git(dir, "rev-parse", "HEAD:d"));
  const single = textOf(dir, "HEAD", "a");
  prefetch(dir, "main", ["b", "README.md"]);
  prefetch(dir, "HEAD", ["README.md"]);
  ok(single === files.d && textOf(dir, "main", "b") === full, "a path read with git's replacement never supplies a batch's unreplaced object");
  ok(textOf(dir, "HEAD", "a") === files.d, "reading the shared blob leaves the first path's replacement intact");
  ok(textOf(dir, "main", "b") === full, "rereading the replaced path leaves the shared blob intact");
  ok(textOf(dir, "main", "README.md") === "a\n" && textOf(dir, "HEAD", "README.md") === "b\n", "the same path with changed contents is read separately");
}
{
  const large = "a".repeat(65537), other = "z".repeat(65537), alternate = "alternate";
  const dir = big({ a: large, b: large, alternate, single: "s", alias: "s", other });
  afresh();
  const id = name => git(dir, "rev-parse", `HEAD:${name}`);
  git(dir, "replace", id("a"), id("alternate"));
  git(dir, "replace", id("single"), id("other"));
  for (const rev of ["HEAD", "main"]) {
    prefetch(dir, rev, ["a", "b"]);
    const first = textOf(dir, rev, "a");
    prefetch(dir, rev, ["README.md"]);
    const readme = textOf(dir, rev, "README.md");
    const second = textOf(dir, rev, "a"), shared = textOf(dir, rev, "b");
    prefetch(dir, rev, ["a"]);
    ok(first === large && second === large && shared === large && textOf(dir, rev, "a") === large && readme === (rev === "HEAD" ? "b\n" : "a\n"),
      `at ${rev} an unretained blob survives another batch, a second path and a new prefetch without reading its replacement`);
  }
  prefetch(dir, "HEAD", ["alternate"]);
  ok(textOf(dir, "HEAD", "alternate") === alternate, "the replacement itself can be read in a separate batch");
  const saved = process.env.GIT_OBJECT_DIRECTORY;
  let failure, output;
  try {
    process.env.GIT_OBJECT_DIRECTORY = scratchDir("empty-objects-");
    textOf(dir, "HEAD", "a");
  } catch (e) { failure = e.message; output = unknown(SCRIPT, e); }
  finally { if (saved === undefined) delete process.env.GIT_OBJECT_DIRECTORY; else process.env.GIT_OBJECT_DIRECTORY = saved; }
  ok(failure?.includes(id("a")) && failure.includes("Mend:"), "a lost original object stops the reread with the blob and its mend", failure);
  ok(mended(output) && output === failure && !output.includes("\n") && ownMendOf(output)?.startsWith("restore "),
    "the command reports the failed reread in one line with its own restoration advice", output);
  afresh();
  prefetch(dir, "HEAD", ["alias"]);
  const first = textOf(dir, "HEAD", "single");
  prefetch(dir, "HEAD", ["single"]);
  ok(first === other && textOf(dir, "HEAD", "alias") === "s" && textOf(dir, "HEAD", "single") === first,
    "an unplanned path keeps its own unretained replacement when another path plans and reads the original");
}
// (what git ignores of them is still left unread where it is asked together with the rest, and a file the project tracks
// is read, whatever a .gitignore names)
{
  const hook = "---\nname: x\nhooks:\n  Stop:\n    - hooks:\n        - type: command\n          command: bash scripts/x.sh\n---\n";
  const held = () => {
    const dir = big({ ".gitignore": ".claude/agents/held.md\n", ".claude/agents/one.md": "# one\n", ".claude/agents/two.md": "# two\n" });
    git(dir, "checkout", "-q", "-B", "next");
    fs.writeFileSync(path.join(dir, ".claude/agents/held.md"), hook);
    git(dir, "add", "-f", ".claude/agents/held.md");
    git(dir, "commit", "-q", "-m", "a file the .gitignore names, with a hook");
    git(dir, "checkout", "-q", "main");
    git(dir, "merge", "-q", "--no-ff", "-m", "merge", "next");
    return dir;
  };
  const tracked = ran(held());
  ok(tracked.status === 1 && /FAIL: the hook[^\n]*held\.md/u.test(tracked.out), "a file the project tracks is read, among others below agents, whatever the .gitignore names", tracked.out.slice(0, 400));
  const dir = held();
  git(dir, "rm", "-q", "--cached", ".claude/agents/held.md");
  const ignored = ran(dir);
  ok(clean(ignored), "and one git ignores, no longer tracked, is left unread", ignored.out.slice(0, 400));
}

// ---- thousands of links below agents, to one folder of thousands of files ----
if (LINKS) {
  const files = {};
  for (let i = 0; i < 9000; i++) { files[`docs/f${i}.txt`] = `${i}\n`; files[`.claude/agents/l${i}`] = { link: "../../docs" }; }
  const r = ran(big(files));
  ok(r.status === 0 && /^ok /mu.test(r.out) && r.seconds < 8, `9,000 links below agents, to a folder of 9,000 files, are read in seconds (${r.seconds.toFixed(1)} s), each noted as the base held it`, `status ${r.status}: ${r.out.slice(-300)}`);
}
done();
