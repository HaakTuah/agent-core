// #3193. A core record is held before submission and merge, including through a review exemption.
// Invented Git trees and workflow files only. No release data, pushes or host calls.
import fs from "node:fs";
import path from "node:path";
import { CORE, CORE_ID } from "../scripts/core-address.mjs";
import { mended } from "../scripts/mend.mjs";
import { root, scratchRepositories, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { git, env, run, fresh, tmp } = scratchRepositories("review-trial-");
const dir = fresh("core"), script = path.join(root, "scripts/security-review.mjs");
const record = "reports/release-trial.json", other = record + ".old";
const g = (...args) => git(dir, ...args);
const check = (...args) => run(dir, script, "--trial-path", ...args);
const held = result => result.status === 1 && result.out.includes("#3193") && mended(result.out);
const blocked = result => held(result) && result.out.includes("trial record held");
const ordinary = result => result.status === 0 && result.out.includes("no record change");
const put = (name, text) => fs.writeFileSync(path.join(dir, name), text);
const snapshot = (...parents) => g("commit-tree", g("write-tree"), "-m", "fixture", ...parents.flatMap(p => ["-p", p]));
const tree = (from, name, content, mode = "100644") => {
  g("read-tree", from);
  put("stub", content);
  g("update-index", "--add", "--cacheinfo", mode, g("hash-object", "-w", "stub"), name);
  return snapshot(from);
};
function trust(base) {
  g("update-ref", "refs/remotes/origin/main", base);
  g("update-ref", "HEAD", base);
}
const start = snapshot(), base = tree(start, record, "one");
const edit = tree(base, record, "two"), alternative = tree(base, other, "one");
const mixed = tree(edit, "notes", "change"), mode = tree(base, record, "one", "100755");
const link = tree(base, record, "other", "120000");
g("read-tree", base);
g("update-index", "--force-remove", record);
const removed = snapshot(base), renamed = tree(removed, other, "one");
trust(start);
g("remote", "add", "origin", "https://example.invalid/" + CORE);
ok(held(check(start, start)), "a matching name on a different host cannot supply the core reader");
g("remote", "set-url", "origin", "https://github.com/" + CORE + ".git");
ok(blocked(check(start, base)), "adding the record is held");
trust(base);
const mention = tree(base, "notes", record), index = g("write-tree");
ok(ordinary(check(base, alternative)) && ordinary(check(base, mention)),
  "an unchanged record, a copy elsewhere and a mention are ordinary");
for (const change of [edit, mixed, mode, link, removed, renamed])
  ok(blocked(check(base, change)), "holds edits, mixed work, mode, link, deletion and rename " + change.slice(0, 7));
ok(g("write-tree") === index && g("rev-parse", "HEAD") === base, "review leaves the index and checkout alone");
trust(edit);
ok(ordinary(check(edit, alternative)) && blocked(check(edit, tree(base, record, "two"))),
  "a main-only change is ordinary but a branch proposing the same edit still changes the record");
ok(held(check(base, alternative)), "stale base is held");
g("replace", mixed, alternative);
trust(base);
ok(blocked(check(base, mixed)), "replacement objects cannot change the committed comparison");
const left = snapshot(edit, alternative), right = snapshot(alternative, edit);
trust(left);
ok(held(check(left, right)), "an ambiguous fork is held");
trust(edit);
for (const args of [[], [edit], [edit, alternative, "active"], [edit, "a".repeat(41)], [edit, "<b>"], [edit, "../path"],
  [edit, "0".repeat(40)], [edit, g("rev-parse", base + "^{tree}")], [edit, snapshot()]])
  ok(held(check(...args)), "unreadable or unbound revision pair is held");
trust(base);
g("update-ref", "refs/remotes/origin/main", edit);
ok(held(check(base, alternative)) && held(check(edit, alternative)), "both the reader checkout and origin/main must match");

// The actual command, using security-review.yml's checked-out identity, paged files and pure-revert proof.
const repo = { id: CORE_ID, full_name: CORE, default_branch: "main" };
const pull = { number: 17, state: "open", draft: false, head: { sha: edit }, base: { ref: "main", sha: base, repo }, changed_files: 1 };
Object.assign(env, { ROOT: ".", REPO: CORE, SERVER: "https://github.com", DEFAULT: "main", REVIEW_BASE: base,
  PURE: edit, REVERTED: base, ADVISORY: "false" });
function review(files, pr = pull) {
  const args = [pr, [[{ body: "Release 13 active", user: { login: "author" } }]], [], [], files].map((value, i) => {
    const file = path.join(tmp, i + ".json");
    fs.writeFileSync(file, JSON.stringify(value));
    return file;
  });
  const r = run(dir, script, ...args);
  if (r.status !== 0) throw new Error(r.out);
  return JSON.parse(r.out).status;
}
const waits = (...args) => {
  const verdict = review(...args);
  return verdict?.state === "pending" && verdict.description.includes("#3193") && verdict.description.includes("Mend:");
};
const safe = { filename: other, status: "modified" }, changed = { ...safe, filename: record };
ok(review([[safe]]).state === "success" && waits([[changed]]) && waits([[{ ...safe, previous_filename: record, status: "renamed" }]]),
  "the default branch status holds both names even for an exempt change");
ok(waits([[safe], [changed]], { ...pull, changed_files: 2 }) && waits([[safe]], { ...pull, changed_files: 2 })
  && waits([[safe, safe]], { ...pull, changed_files: 2 }), "mixed, truncated or duplicate files hold");
ok(waits([[{ ...safe, status: "renamed" }]]) && waits([[null]]) && waits([[safe]], { ...pull, changed_files: -1 }),
  "missing previous name, malformed file or bad count holds");
ok(review([[{ ...safe, status: "copied", previous_filename: record }]]).state === "success"
  && waits([[{ ...changed, status: "copied", previous_filename: other }]]), "a copy changes only its destination");
ok(waits([[safe]], { ...pull, base: { ...pull.base, repo: { ...repo, id: 23 } } }),
  "a name without the core identity cannot establish scope");
const project = { ...repo, id: 23, full_name: "other/project" };
env.REPO = project.full_name;
env.ROOT = "core";
ok(review([[changed]], { ...pull, base: { ...pull.base, repo: project } }).state === "success", "a project's own path stays ordinary");
env.REPO = CORE;
env.ROOT = ".";
env.SERVER = "https://example.invalid";
ok(review([[changed]]).state === "success", "another host is outside the core decision");
done("the publishing record hold");
