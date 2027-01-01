// #3193. A core record is held before submission and merge, including through a review exemption.
// Invented Git trees and workflow files only. No release data, pushes or host calls.
import fs from "node:fs";
import path from "node:path";
import { CORE, CORE_ID, OWNER } from "../scripts/core-address.mjs";
import { mended } from "../scripts/mend.mjs";
import { trialStatus } from "../scripts/review-trial.mjs";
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
// The same proposal can leave main's record intact or restore its earlier value.
tree(edit, other, "one");
const kept = snapshot(edit, alternative), both = snapshot(base);
g("read-tree", alternative);
const lost = snapshot(edit, alternative);
const merge = (...args) => run(dir, script, "--trial-merge", ...args);
ok(check(edit, alternative).out.includes("--trial-merge"), "proposal clearance alone leaves the merge to check");
ok(ordinary(merge(edit, alternative, kept)), "the exact merge retaining main's edit is ordinary");
ok(blocked(merge(edit, alternative, lost)), "the same proposal restoring an earlier record is held at merge");
ok(held(merge(edit, alternative)) && held(merge(edit, alternative, alternative))
  && held(merge(edit, mention, kept)), "missing result, divergent head alone or a different pair holds");
ok(held(merge(edit, alternative, "a".repeat(41))) && held(merge(edit, alternative, kept, base)),
  "a malformed or extra result holds");
g("read-tree", edit);
ok(blocked(merge(edit, removed, snapshot(edit, removed))), "an unchanged result cannot clear a proposed deletion");
ok(held(check(base, alternative)), "stale base is held");
ok(held(merge(base, alternative, kept)), "stale main cannot supply a merge check");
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
function review(files, pr = pull, evidence) {
  const comments = evidence?.comments ?? [[{ body: "Release 13 active", user: { login: "author" } }]];
  const args = [pr, comments, [], evidence?.commits ?? [], files].map((value, i) => {
    const file = path.join(tmp, i + ".json");
    fs.writeFileSync(file, JSON.stringify(value));
    return file;
  });
  if (evidence) {
    const code = run(dir, path.join(root, "scripts/code-review-wait.mjs"), args[0], args[1], args[3], args[4]);
    if (code.status !== 0 || !JSON.parse(code.out).done) throw new Error(code.out);
    fs.writeFileSync(env.CODE, code.out);
  }
  const r = run(dir, script, ...args);
  if (r.status !== 0) throw new Error(r.out);
  return JSON.parse(r.out).status;
}
const waits = (...args) => {
  const verdict = review(...args);
  return verdict?.state === "pending" && verdict.description.includes("#3193") && verdict.description.includes("Mend:");
};
const safe = { filename: other, status: "modified" }, changed = { ...safe, filename: record };
const scope = (...files) => trialStatus({ ...pull, changed_files: files.length }, [files], env);
ok(scope(safe) === null && scope(safe, changed)?.includes("trial record held")
  && scope({ ...safe, status: "renamed", previous_filename: record })?.includes("trial record held"),
  "one changed record among ordinary paths or as a former name is enough");
ok(scope(safe, safe)?.includes("unknown") && scope({ ...safe, status: "renamed" })?.includes("unknown"),
  "duplicates and missing rename sources leave the scope unknown");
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

delete env.PURE;
delete env.REVERTED;
put("SECURITY.md", "**the rule files:** `AGENTS.md`;");
Object.assign(env, { SERVER: "https://github.com", EVENTS: path.join(tmp, "events.json"), CODE: path.join(tmp, "code.json") });
fs.writeFileSync(env.EVENTS, "[]");
function reviewed(sha, files) {
  const pr = { ...pull, head: { sha }, base: { ...pull.base, repo: { ...repo, owner: { login: OWNER } } },
    created_at: "2026-12-15T10:00:00Z", changed_files: files.length, commits: 1 };
  const at = "2026-12-15T12:00:00Z";
  const body = [`Code review: ${sha}`, `Base: ${base}`, "Reader: one", "Writers: builder", "Effects: none",
    "Reason: An ordinary copy.", `Checks: Read \`${other}\` in the proposed tree.`, "Stance: regular.", "No findings.", "Score: 9 of 10."].join("\n");
  const comments = [[{ id: 1, user: { login: OWNER, type: "User" }, author_association: "OWNER", body, created_at: at, updated_at: at }]];
  return review([files], pr, { comments, commits: [[{ sha, parents: [{ sha: base }] }]] });
}
ok(reviewed(alternative, [safe]).state === "success", "ordinary combined review clears without an exemption");
const heldReview = reviewed(both, [safe, changed]);
ok(heldReview.state === "pending" && heldReview.description.includes("#3193 trial record held"),
  "the record holds otherwise successful combined review");
done("the publishing record hold");
