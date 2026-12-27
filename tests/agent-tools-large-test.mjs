// Tests of agent-tools.mjs (floor topic 15, "An agent's own tools are code with its sign-ins") on very large projects
// (#696): a path of thousands of folders, thousands of links below agents, tens of thousands of Markdown files below
// agents. Each case a made-up project in a temporary git repository, never a real one, built in one `git fast-import`,
// and run as the command runs it. The path's is held by memory (the run's heap is bounded, so the cost of its depth
// shows as a crash), the files by observed reads and Git round trips, the Unix links by time (#2450, 16.4 s
// before the fix and 1.4 s after). The listing's folders are held against their definition on a small tree.
//
//   node tests/agent-tools-large-test.mjs
import { batched, FILES, MINUTE } from "./agent-tools-work.mjs";
import fs from "node:fs";
import path from "node:path";
import child, { execFileSync, spawnSync } from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";
import { SCRIPT, git, env, KIT, project, pr, front, write } from "../scripts/agent-tools-scratch.mjs";
import { mended } from "../scripts/mend.mjs";
import { commitReader, listing, prefetch, textOf } from "../scripts/agent-tools-listing.mjs";
import { afresh } from "../scripts/agent-tools.mjs";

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
    let s = `commit ${ref}\ncommitter t <t@example.invalid> 1700000000 +0000\ndata ${message.length}\n${message}\n${from ? `from ${from}\n` : ""}deleteall\n`;
    for (const [at, text] of map) s += typeof text === "object" ? `M 120000 inline ${at}\ndata ${text.link.length}\n${text.link}\n` : `M 100644 inline ${at}\ndata ${Buffer.byteLength(text)}\n${text}\n`;
    return s;
  };
  const head = new Map(all).set("README.md", "b\n");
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
function ran(dir, heap, timeout, variables = {}) {
  const at = Date.now(), r = spawnSync(process.execPath, [SCRIPT, "checks/licences.json"], { cwd: dir, encoding: "utf8", timeout, maxBuffer: 1 << 28, env: { ...env, ...variables, ...(heap ? { NODE_OPTIONS: `--max-old-space-size=${heap}` } : {}) } });
  return { status: r.status, out: `${r.stdout}${r.stderr}`, seconds: (Date.now() - at) / 1000 };
}
const deep = n => { const out = {}; let at = ""; for (let i = 0; i < n; i++) { at += at ? "/d" : "d"; out[`${at}/f.txt`] = "x\n"; } return out; };
const clean = r => r.status === 0 && /^ok /mu.test(r.out) && !/FAIL/u.test(r.out);

// Observe the actual Git bodies, including ones fetched but never used. A damaged
// answer must leave every path in that batch to the ordinary reader.
function batches(run, reply = out => out, mode = "--batch") {
  const exec = child.execFileSync, ids = [];
  let largest = 0;
  child.execFileSync = (file, args, options) => {
    const out = exec(file, args, options);
    if (file !== "git" || !args.includes("cat-file") || !args.includes(mode)) return out;
    ids.push(...options.input.toString().trimEnd().split("\n"));
    largest = Math.max(largest, out.length);
    return reply(out);
  };
  syncBuiltinESMExports();
  try { run(); } finally { child.execFileSync = exec; syncBuiltinESMExports(); }
  return { ids, largest };
}

// One object shared between paths, links and commits, but never between repositories.
{
  const text = "# a1\n".padEnd(4096, "x");
  const files = { a: text, b: text, plain: "a", link: { link: "a" }, empty: "", utf: "é\0中\n" };
  const dirs = [big(files), big(files)];
  afresh();
  const { ids } = batches(() => {
    for (const dir of dirs) for (const rev of ["main", "HEAD"]) {
      prefetch(dir, rev, [...Object.keys(files), "a", "missing", "README.md"]);
      const read = at => textOf(dir, rev, at);
      ok(read("a") === text && read("b") === text && read("link") === "a" && read("plain") === "a"
        && read("empty") === "" && read("utf") === files.utf && read("missing") === null
        && read("README.md") === (rev === "main" ? "a\n" : "b\n"), "read the exact texts and absence at each revision");
    }
  });
  ok(ids.length === 12 && new Set(ids).size === 6, "fetch each distinct Git body once per repository", ids.length);

  const absent = big({}), id = git(dirs[0], "rev-parse", "HEAD:a");
  const tree = execFileSync("git", ["mktree", "--missing"], {
    cwd: absent, env, input: `100644 blob ${id}\ta\n`, encoding: "utf8",
  }).trim();
  const rev = git(absent, "commit-tree", tree, "-m", "a missing object");
  prefetch(absent, rev, ["a"]);
  ok(textOf(absent, rev, "a") === null, "a missing object stays unread even if another repository has its text");
  ok(commitReader(absent, rev).read("a") === null, "the comparison cannot use another repository's copy of a missing object");
}

{
  const dir = big({ a: "original", b: "next", other: "replaced", alias: "original" });
  // A path read alone uses Git's replacement. A prefetched object never does.
  git(dir, "replace", git(dir, "rev-parse", "HEAD:a"), git(dir, "rev-parse", "HEAD:other"));
  const read = at => textOf(dir, "HEAD", at);
  afresh();
  prefetch(dir, "HEAD", ["a"]);
  ok(read("a") === "original" && read("alias") === "replaced", "only a prefetched path uses the unreplaced object");
  for (const [why, damage, mode] of [
    ["truncated", out => out.subarray(0, out.indexOf("original\n") + 9)],
    ["bad end", out => { out[out.length - 1] = 0; return out; }],
    ["extra bytes", out => Buffer.concat([out, Buffer.from("extra")])],
    ["wrong id", out => { out.fill(48, 0, 40); return out; }],
    ["damaged body", out => { out[out.indexOf("original")] ^= 1; return out; }],
    ["refused", () => { throw new Error("refused"); }],
    ["truncated sizes", out => out.subarray(0, out.indexOf(10) + 1), "--batch-check"],
    ["oversize", out => Buffer.from(out.toString().replace("blob 8", "blob 65537")), "--batch-check"],
    ["non-blob", out => Buffer.from(out.toString().replace("blob", "tree")), "--batch-check"],
  ]) {
    afresh();
    const { ids } = batches(() => prefetch(dir, "HEAD", ["a", "b"]), damage, mode);
    ok(ids.length === 2 && read("a") === "replaced" && read("b") === "next",
      `batch fallback (${why}) reads the first path individually`);
    ok(commitReader(dir, "HEAD").read("a") === "original" && read("a") === "replaced",
      `a comparison after batch fallback (${why}) uses the committed text and leaves the path reader alone`);
  }
}

// A previous path read must still win when an alias fills the shared cache,
// even when the replacement itself was too long to keep.
for (const replaced of ["short", "x".repeat(65537)]) {
  const dir = big({ a: "original", b: "original", other: replaced });
  git(dir, "replace", git(dir, "rev-parse", "HEAD:a"), git(dir, "rev-parse", "HEAD:other"));
  afresh();
  const first = textOf(dir, "HEAD", "a");
  prefetch(dir, "main", ["b"]);
  prefetch(dir, "HEAD", ["a"]);
  ok(first === replaced && textOf(dir, "HEAD", "a") === replaced && textOf(dir, "main", "b") === "original",
    `a ${replaced.length}-character replacement stays specific to the path already read`);
}

// The inventory must compare the same committed entries on both sides of
// the cache boundary. The checkout is read normally in every case.
for (const bytes of [65536, 65537]) {
  const at = ".claude/agents/rev.md", text = front("hooks");
  const before = text + "é".repeat(100) + "x".repeat(bytes - Buffer.byteLength(text) - 200);
  const other = text.replace("bash scripts/format.sh", "echo sample");
  for (const changed of [false, true]) {
    const dir = pr(project({ [at]: before, sample: other }), { [at]: changed ? other : before, "README.md": "ok\n" });
    git(dir, "replace", git(dir, "rev-parse", "HEAD^1:" + at), git(dir, "rev-parse", "main:sample"));
    const r = ran(dir, 200, MINUTE);
    ok(changed ? r.status === 1 && /FAIL: the hook[^\n]*rev\.md/u.test(r.out) && mended(r.out)
      : clean(r) && /as the base held it[^\n]*rev\.md/u.test(r.out),
      `at ${bytes} bytes the inventory ${changed ? "refuses a new entry" : "recognizes a standing entry"}`);
  }
}

// A listed file that Git cannot supply must not look like an absent one.
// Intercept the worker's reply inside the command, after the real Git read.
{
  const dir = pr(project({ "CLAUDE.md": "@notes.md\n@missing.md\n".padEnd(65537, "x"), "notes.md": "# notes\n" }), { "README.md": "change\n" });
  ok(clean(ran(dir, 200, MINUTE)), "a readable file with an absent import passes");
  const refused = ran(dir, 200, MINUTE, { GIT_OBJECTS_TEXT_MAX: "65536" });
  ok(refused.status === 1 && /FAIL: [^\n]*CLAUDE\.md/u.test(refused.out) && mended(refused.out),
    "the worker's size limit refuses an incomplete comparison", refused.out);
  for (const [why, change] of [
    ["failed", "result.message = { failed: true }"],
    ["truncated", "reply.body = reply.body.subarray(1)"],
    ["corrupt", "reply.body[0] ^= 1"],
  ]) {
    const probe = `
      import threads from "node:worker_threads";
      import { syncBuiltinESMExports } from "node:module";
      const receive = threads.receiveMessageOnPort;
      threads.receiveMessageOnPort = port => {
        const result = receive(port), reply = result?.message;
        if (reply?.body?.length === 65537) { ${change}; }
        return result;
      };
      syncBuiltinESMExports();
    `;
    const r = spawnSync(process.execPath, ["--import", "data:text/javascript," + encodeURIComponent(probe), SCRIPT, "checks/licences.json"],
      { cwd: dir, encoding: "utf8", env, timeout: MINUTE });
    ok(r.status === 1 && /FAIL: [^\n]*CLAUDE\.md[^\n]*Mend: /u.test(r.stderr) && mended(r.stderr) && !/^ok /mu.test(r.stdout),
      `a ${why} reply for a listed file refuses the comparison with a mend`, r.stderr);
  }
}

// Count actual process starts on cache misses, including the worker's own.
{
  const dir = project(), trace = path.join(scratchDir("agent-tools-"), "git.jsonl"), expected = new Map();
  for (let i = 0; i < 64; i++) {
    const body = Buffer.from(`# a${i}\n`.padEnd(65537, "x"));
    body[body.length - 1] = 255;
    for (const name of ["one", "two"]) {
      const file = `.claude/agents/${name}/a${i}.md`;
      write(dir, file, body);
      expected.set(file, body.toString("utf8"));
    }
  }
  git(dir, "add", ".claude");
  git(dir, "commit", "-q", "-m", "legacy text");
  pr(dir, { "README.md": "change\n" });
  const r = ran(dir, 200, MINUTE, { GIT_TRACE2_EVENT: trace });
  const starts = fs.readFileSync(trace, "utf8").trim().split("\n").map(line => JSON.parse(line)).filter(e => e.event === "start");
  const readers = starts.filter(e => e.argv.includes("cat-file")).length;
  ok(clean(r) && readers > 0 && readers < 16 && starts.length < 100,
    `128 oversized files with non-UTF-8 bytes share readers (${readers} cat-file, ${starts.length} Git starts)`, r.out.slice(0, 300));
  afresh();
  const { read } = commitReader(dir, "HEAD");
  ok([...expected].every(([file, text]) => read(file) === text), "each alias decodes the original Git bytes");
}

// Exactly fill the cache with distinct texts, then cross it. Check work as
// well as the CLI's heap: a batch held outside the JS heap also costs memory.
{
  const file = i => `.claude/agents/a${i}.md`;
  const body = (i, size) => `# a${i}\n`.padEnd(size, "x");
  const limit = 65536, paths = Array.from({ length: 1024 }, (_, i) => file(i));
  const files = Object.fromEntries(paths.map((at, i) => [at, body(i, limit)]));
  files[file("large")] = body(1024, limit + 1);
  files[file("alias")] = files[file("large")];
  files[file("last")] = body(1025, limit - 1);
  const dir = pr(project(files), { "README.md": "next\n" });
  const r = ran(dir, 200, MINUTE);
  ok(clean(r), "large agent files fit a 200 MB heap and finish within the resource limit", r.out.slice(0, 300));
  afresh();
  const { ids, largest } = batches(() => {
    for (const rev of ["HEAD^1", "HEAD"]) {
      prefetch(dir, rev, [file("large"), ...paths, file("alias"), file("last")]);
      ok(Object.keys(files).every(at => textOf(dir, rev, at) === files[at]), "read all texts at and across both cache limits");
    }
  });
  const wanted = new Set(paths.map(at => listing(dir, "HEAD").ids.get(at)));
  ok(ids.length === paths.length && new Set(ids).size === paths.length && ids.every(id => wanted.has(id))
    && largest <= 8 * 1024 * 1024, "bound each reply and fetch only the bodies that fit, once", `${ids.length} bodies, ${largest} bytes`);
  afresh();
  git(dir, "replace", git(dir, "rev-parse", "HEAD:" + file("large")), git(dir, "rev-parse", "HEAD:README.md"));
  const readLarge = () => textOf(dir, "HEAD", file("large"));
  prefetch(dir, "HEAD", [file("large")]);
  const first = readLarge();
  prefetch(dir, "HEAD", paths);
  prefetch(dir, "HEAD", [file("large"), file("alias")]);
  ok(first === "next\n" && readLarge() === first && textOf(dir, "HEAD", file("alias")) === first,
    "both paths of an oversized object stay on the path reader across subsequent batches");
  const { read } = commitReader(dir, "HEAD");
  ok(read(file("large")) === files[file("large")] && read(file("alias")) === files[file("alias")] && readLarge() === first,
    "the comparison reads both committed paths even after the cache fills");
  afresh();
}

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
  for (let i = 0; i < FILES; i++) files[`.claude/agents/g${i % 50}/a${i}.md`] = `# a${i}\n`;
  const cwd = big(files), probe = new URL("./agent-tools-work.mjs?observe", import.meta.url);
  const start = Date.now();
  const r = spawnSync(process.execPath, ["--import", probe.href, SCRIPT, "checks/licences.json"],
    { cwd, encoding: "utf8", env, timeout: MINUTE, killSignal: "SIGKILL" });
  const ms = Date.now() - start;
  const counts = /^(\d+) (\d+) (\d+) (\d+)\n$/u.exec(r.stderr);
  const [headings, blobs, calls, requests] = counts?.slice(1).map(Number) ?? [];
  const work = counts ? `${headings} headings read, ${blobs} in Git, ${calls} calls, ${requests} worker requests` : "missing work counts";
  ok(!r.error && r.status === 0 && r.stdout === "ok   every tool the project configures for its agents is listed\n"
    && batched(ms, headings, blobs, calls, requests),
    `20,000 Markdown files below agents (${ms} ms, ${work})`,
    `Need all headings, batched Git and completion under a minute. Status ${r.status} ${r.error?.code ?? ""}: ${r.stdout?.slice(0, 300)} ${r.stderr?.slice(0, 300)}`);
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
done("large agent tool projects");
