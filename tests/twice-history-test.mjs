// An earlier tree can be unreadable even when Git can compare the pins (#3373).
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { tally } from "../scripts/scratch-core.mjs";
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
      ok(r.status === 0 && !r.stderr && r.stdout.includes(retry) && r.stdout.includes("No changes")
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
done("earlier-copy comparisons");
