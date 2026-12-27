// An earlier tree can be unreadable even when Git can compare the pins (#3373).
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { gitExec } from "../scripts/git-entry.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { filesFound, listTree } from "../scripts/twice-files.mjs";
import { projectOf } from "../scripts/twice.mjs";
import { core, earlier, fetched, git, pin, project, run } from "../scripts/twice-scratch.mjs";

const { ok, done } = tally();
const objects = path.join(core, ".git/objects");
const loose = id => path.join(objects, id.slice(0, 2), id.slice(2));
const workflow = ".github/workflows/own.yml";
const retry = `Could not compare ${earlier.slice(0, 7)}`;

// All the fixture's files are text. Check the complete set and bytes, including the copy.
function contents(dir) {
  const files = new Map();
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const file = path.join(entry.parentPath, entry.name);
    const name = path.relative(dir, file).split(path.sep).join("/");
    if (entry.isFile() && !name.startsWith(".git/")) files.set(name, fs.readFileSync(file, "utf8"));
  }
  return files;
}

function unavailable(name, args, file) {
  const report = project(name + "-report"), fix = project(name + "-fix");
  const expected = contents(fix);
  fs.renameSync(file, file + ".saved");
  try {
    git(core, "diff", "--name-status", "-z", "--find-renames=100%", earlier, pin);
    for (const dir of [report, fix]) {
      const r = run(dir, ...args, ...(dir === fix ? ["--fix"] : []));
      ok(r.status === 0 && !r.stderr && r.stdout.includes(`${retry} because Git could not list its files`) && r.stdout.includes("No changes")
        && /Mend: .*full history.*try again/u.test(r.stdout) && !/Corrected,|Exact, which|ls-tree|\bat listTree/u.test(r.stdout),
      `${path.basename(dir)} explains the missing comparison and retry without offering edits`, r.status);
      ok(isDeepStrictEqual(contents(dir), expected), `${path.basename(dir)} writes nothing`);
    }
  } finally { fs.renameSync(file + ".saved", file); }
  return { fix, expected };
}

function removeJob(files) {
  files.set(workflow, files.get(workflow).replace(/  two:\n[^]*?(?=  three:)/u, ""));
}

git(core, "commit-graph", "write", "--reachable");
const { fix, expected } = unavailable("cached", fetched, loose(earlier));
const restored = run(fix, "--fix", ...fetched);
removeJob(expected);
for (const file of ["README.md", "CLAUDE.md"]) expected.set(file, expected.get(file).replace("core/old/place.md", "core/new/place.md"));
expected.delete("notes/zephyr-notes.md");
expected.delete("docs/quartz.md");
ok(restored.status === 0 && !restored.stdout.includes(retry) && isDeepStrictEqual(contents(fix), expected),
  "restoring the commit permits only the two deletions, two pointer moves and duplicate job removal");

// Without a cached comparison, a failed diff still permits the independent workflow edit.
fs.renameSync(path.join(objects, "info/commit-graph"), path.join(objects, "info/graph.saved"));
const plain = project("plain"), before = contents(plain);
fs.renameSync(loose(earlier), loose(earlier) + ".saved");
const report = run(plain, ...fetched);
ok(report.status === 0 && report.stdout.includes(retry) && isDeepStrictEqual(contents(plain), before), "a failed diff reports the gap without writing");
const partial = run(plain, "--fix", ...fetched);
removeJob(before);
ok(partial.status === 0 && partial.stdout.includes(retry) && isDeepStrictEqual(contents(plain), before), "a failed diff permits only the duplicate job removal");
fs.renameSync(loose(earlier) + ".saved", loose(earlier));

// A diff skips an unchanged subtree. The release's file comparison needs it.
git(core, "tag", "release-1", earlier);
unavailable("release", fetched.slice(0, 2), loose(git(core, "rev-parse", earlier + ":floor")));

const broken = project("broken");
fs.writeFileSync(path.join(broken, ".git/index"), "unreadable");
const failure = run(broken, "--fix", ...fetched);
ok(failure.status === 1 && !failure.stdout.includes(retry), "an unreadable project index still fails independently of the comparison");

// Stage exact modes and names without checking them out. The gitlink's name looks like a blob record.
const bare = path.join(core, ".git"), id = git(core, "rev-parse", pin + ":docs/zephyr-notes.md");
const entries = [
  `100644 ${id}\tfloor/topic.md`, `100755 ${id}\tnested/café\trun\nnow`,
  `120000 ${id}\tlink`, `160000 ${earlier}\t100644 blob ${id}\tdecoy`,
];
gitExec(["update-index", "-z", "--index-info"], { cwd: core, input: entries.join("\0") + "\0" });
const protectedPin = git(core, "commit-tree", git(core, "write-tree"), "-m", "Protected text");
const dir = project("protected"), prior = projectOf(dir, { fetched: bare, since: protectedPin });
const page = "notes/zephyr-notes.md", original = contents(dir).get(page);
ok(filesFound(prior).some(f => f.file === page && !f.goes && f.why.includes("floor")),
  "the earlier floor protects an otherwise removable current duplicate");
const kept = run(dir, "--fix", "--fetched", bare, "--since", protectedPin);
ok(kept.status === 0 && kept.stdout.includes("the job two taken out") && contents(dir).get(page) === original,
  "repair leaves that protected page in place");

// Exceed Node's default 1 MiB output buffer with paths in the index alone.
const many = Array.from({ length: 5000 }, (_, i) => `100644 ${id}\tbulk/${i}-${"x".repeat(160)}\0`);
gitExec(["update-index", "-z", "--index-info"], { cwd: core, input: many.join("") });
const index = gitExec(["ls-files", "--stage", "-z"], { cwd: core, encoding: "utf8", maxBuffer: 2 << 20 });
const blobs = index.split("\0").filter(row => row && !row.startsWith("160000 ")).map(row => ({
  id: row.split(" ")[1], file: row.slice(row.indexOf("\t") + 1),
}));
ok(Buffer.byteLength(index) > 1 << 20 && isDeepStrictEqual(listTree(bare, git(core, "write-tree")), blobs),
  "the complete recursive listing matches Git's index, including executable and link blobs but no gitlink");

// Neither a failed launch nor a guard refusal is a completed Git comparison.
function listingError(folder) {
  try { listTree(folder, earlier); } catch (e) { return e; }
}
const missing = listingError(path.join(core, "missing-repository"));
ok(missing?.code === "ENOENT", "the process error survives when Git cannot start");
const blocked = project("blocked");
git(blocked, "config", "example.disallowed", "fixture");
const warn = console.error, said = [];
let refusal;
try {
  console.error = message => said.push(message);
  refusal = listingError(path.join(blocked, ".git"));
} finally { console.error = warn; }
ok(refusal?.refused && refusal.message.includes("example.disallowed") && said.some(s => s.includes(refusal.message)),
  "the Git guard refusal and its original advice survive");
done("earlier-copy comparisons");
