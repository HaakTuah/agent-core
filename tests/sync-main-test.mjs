// #1456: a sync takes workflow pins from one reported local snapshot, never a mix of two commits.
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { ownFiles, READ_MOST } from "../scripts/own-files.mjs";
import { installed, notInstalled } from "../scripts/packages.mjs";
import { scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { onlyWorkflowPins } from "../scripts/workflow-pins.mjs";
import { moveCalls } from "../scripts/sync.mjs";

const { fresh, git } = scratchRepositories("sync-main-"), { ok, done } = tally();
ok(installed("yaml"), "the scoped workflow reader is installed", () => notInstalled("yaml"));
const core = fresh("core"), project = fresh("project"), folder = ".github/workflows/";
for (const dir of [core, project]) fs.mkdirSync(path.join(dir, folder), { recursive: true });
function commit(dir) {
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "workflows");
  return git(dir, "rev-parse", "HEAD");
}
function version(name) {
  fs.writeFileSync(path.join(core, folder, "task.yml"), `name: ${name}\n`);
  return commit(core);
}
const old = version("first"), current = version("changed"), reverted = version("first");
fs.writeFileSync(path.join(core, "notes"), "same workflow as the earlier pins");
const target = commit(core);
const call = (pin, job = "a") => `  ${job}:\n    uses: ${CORE}/${folder}task.yml@${pin}\n`;
const workflow = pin => `jobs:\n${call(pin)}`;
const [first, second, mixed, added, link, sub, large] = ["a", "z", "mixed", "added", "link", "sub", "large"].map(name => `${folder}${name}.yml`);
const write = (file, pin) => fs.writeFileSync(path.join(project, file), workflow(pin));
const read = file => fs.readFileSync(path.join(project, file), "utf8");
const origin = "refs/remotes/origin/main";

for (const file of [first, second]) write(file, old);
fs.writeFileSync(path.join(project, mixed), workflow(old) + call(reverted, "b"));
const earlier = commit(project);
git(project, "update-ref", origin, earlier);
for (const file of [first, second, mixed]) write(file, current);
write(added, old); // Only local main has this file. It must not fill a hole in origin/main.
const local = commit(project);
git(project, "checkout", "-qb", "sync");
write(added, current);

const here = process.cwd(), log = console.log;
process.chdir(project);
try {
  const run = (own = ownFiles(project), write = true) => moveCalls(target, path.join(core, ".git"), own, undefined, write);
  const own = ownFiles(project), messages = [];
  // Simulate another process advancing the tracking ref between the two reads.
  console.log = message => messages.push(message);
  try {
    run({ ...own, listed: [first, mixed, added, second], read(file, ends) {
      if (file === second) git(project, "update-ref", origin, local);
      return own.read(file, ends);
    } });
  } finally { console.log = log; }
  ok(messages.length === 1 && messages[0].includes(origin) && messages[0].includes(earlier) && messages[0].includes("freshness"),
    "the report identifies the one local ref and commit and warns about freshness", messages);
  ok([first, second].every(file => read(file) === workflow(old)), "an older origin/main wins for both calls even as the ref advances");
  ok(read(mixed) === workflow(target), "multiple pins for one name use the branch pin");
  ok(read(added) === workflow(target), "a workflow absent from the selected commit uses the branch pin");
  run();
  ok([first, second].every(file => read(file) === workflow(target)), "the next sync reads the newer origin/main");

  git(project, "update-ref", "-d", origin);
  write(first, old);
  git(project, "symbolic-ref", origin, "refs/heads/unavailable");
  const unresolved = run();
  ok(unresolved.unread.includes(first) && !unresolved.moved.length && read(first) === workflow(old),
    "an unresolved preferred source never falls back to a readable main");
  git(project, "symbolic-ref", "--delete", origin);
  write(first, old);
  const control = run(ownFiles(project), false);
  ok(!control.unread.length && control.moved.length === 1 && control.moved[0].startsWith("a.yml:") && read(first) === workflow(old),
    "the scoped reader detects a required move from local main without writing it", JSON.stringify(control));
  run();
  ok(read(first) === workflow(target), "local main supplies the pins when origin/main is absent");
  git(project, "branch", "-D", "main");
  write(first, old);
  git(project, "symbolic-ref", "refs/heads/main", "refs/heads/unavailable");
  ok(run().unread.includes(first), "an unresolved local main never falls back to branch pins");
  git(project, "symbolic-ref", "--delete", "refs/heads/main");
  run();
  ok(read(first) === workflow(old), "with neither ref the branch supplies the pins");

  // #1443: the repository address varies in case, the path and pin syntax do not.
  const lower = CORE.toLowerCase(), upper = CORE.toUpperCase();
  const varied = pin => workflow(pin).replace(CORE, lower) + call(pin, "b").replace(CORE, `"${upper}`).replace(pin, `${pin}"`);
  fs.writeFileSync(path.join(project, first), varied(current));
  const altered = commit(project);
  const changed = run();
  ok(changed.moved.length === 2 && !changed.unread.length && read(first) === varied(target),
    "ordinary sync reports both calls and edits only their pins, preserving address case", JSON.stringify(changed));
  fs.writeFileSync(path.join(project, first), varied(target));
  const preview = run(ownFiles(project), false);
  ok(preview.unread.includes(first) && !preview.moved.length && read(first) === varied(target),
    "the scoped upgrade still requires exact addresses even when the pins need no move", JSON.stringify(preview));
  git(project, "update-ref", origin, altered);
  write(first, old);
  run();
  ok(read(first) === workflow(target), "a differently cased address on main supplies its pin for a repeat sync");
  git(project, "update-ref", "-d", origin);
  const other = workflow(current).replace(CORE, `other-${lower}`)
    + call(current, "b").replace(CORE, upper).replace(".github", ".GITHUB")
    + call(current, "c").replace(CORE, lower).replace(current, current + "a")
    + call(current, "d").replace(CORE, lower).replace(current, "F".repeat(40));
  fs.writeFileSync(path.join(project, first), other);
  ok(!run().moved.length && read(first) === other, "another owner, a different path and malformed pins stay untouched");

  // One real caller. Preserve the surrounding YAML byte for byte, including
  // descriptive text, comments, a local job's steps and CRLF endings.
  const value = pin => `${lower}/${folder}task.yml@${pin}`;
  const example = pin => `\ufeffname: "sample 📝"\n# ${value(current)}
jobs:
  one: {uses: '${value(pin)}'}
  local:
    runs-on: ubuntu-latest
    steps:
      - name: ${value(current)}
        run: |
          echo "${value(current)}"
`.replaceAll("\n", "\r\n");
  const put = text => fs.writeFileSync(path.join(project, first), text);
  put(example(current));
  ok(run().moved.length === 1 && read(first) === example(target),
    "only the genuine job caller changes, including in a flow mapping");
  ok(onlyWorkflowPins(example(current), example(target), target)
    && !onlyWorkflowPins(example(current), example(target).replace("sample", "new"), target)
    && !onlyWorkflowPins(example(current), example(old), target),
  "the pin comparison accepts the same move and requires the exact surrounding text and target");
  put(example(old));
  git(project, "update-ref", origin, commit(project));
  write(first, current);
  run();
  ok(read(first) === workflow(old), "descriptive text on main cannot supply a competing starting pin");
  git(project, "update-ref", "-d", origin);

  const escaped = JSON.stringify(value(current)).replaceAll("/", "\\/");
  for (const [what, scalar] of [
    ["longer reference", JSON.stringify(value(current) + ",other")],
    ["escaped spelling", escaped],
    ["shared scalar", `&shared ${value(current)}`],
    ["ambiguous mapping", `${value(current)}\n    uses: ${value(old)}`],
  ]) {
    const text = workflow(current) + `  b:\n    uses: ${scalar}\n`;
    put(text);
    const result = run();
    ok(result.unread.join() === first && !result.moved.length && read(first) === text,
      `${what}: name the unresolved file and leave every byte alone`, JSON.stringify(result));
  }
  put(`jobs:\n  a:\n    uses: ${escaped}\n`);
  git(project, "update-ref", origin, commit(project));
  write(first, current);
  ok(run().unread.join() === first && read(first) === workflow(current), "unresolved main calls cannot fall back to the checkout");
  git(project, "update-ref", "-d", origin);

  fs.writeFileSync(path.join(core, folder, "security-review.yml"), "name: review\n");
  const review = commit(core);
  const pair = (pin, linked) => `jobs:\n  proof:\n    uses: ${upper}/${folder}queue-only.yml@${pin}\n`
    + `  other:\n    ${linked ? "uses" : "name"}: ${lower}/${folder}security-review.yml@${pin}\n`;
  for (const linked of [false, true]) {
    put(pair(current, linked));
    const result = moveCalls(review, path.join(core, ".git"), { ...ownFiles(project), listed: [first] });
    ok(result.moved.length === (linked ? 2 : 0) && !result.unread.length && read(first) === pair(linked ? review : current, linked),
      linked ? "a genuine pair moves together" : "a job name does not link a standalone proof to another workflow");
  }

  // Populate the tree directly so this works without OS permission to make symlinks.
  write(first, target);
  git(project, "add", first);
  for (const file of [link, sub, large]) write(file, current);
  const blob = git(project, "rev-parse", `${earlier}:${first}`);
  git(project, "update-ref", origin, blob);
  const invalid = run();
  ok(invalid.unread.includes(first) && invalid.moved.length === 0, "an invalid main is not treated as a missing ref");
  git(project, "update-index", "--add", "--cacheinfo", `120000,${blob},${link}`);
  git(project, "update-index", "--add", "--cacheinfo", `160000,${earlier},${sub}`);
  const big = path.join(core, "big");
  fs.writeFileSync(big, workflow(old));
  fs.truncateSync(big, READ_MOST + 1);
  git(project, "update-index", "--add", "--cacheinfo", `100644,${git(project, "hash-object", "-w", big)},${large}`);
  const tree = git(project, "write-tree");
  git(project, "update-ref", origin, git(project, "commit-tree", tree, "-m", "non-regular and oversized workflows"));
  for (const writes of [true, false]) {
    const { unread, moved } = run(ownFiles(project), writes);
    ok(unread.length === 3 && [link, sub, large].every(f => unread.includes(f) && read(f) === workflow(current)) && !moved.length,
      `${writes ? "ordinary" : "scoped"} sync leaves a symlink, gitlink and oversized main blob unread`, JSON.stringify({ unread, moved }));
  }
} finally { process.chdir(here); }
done("sync workflow pins on main");
