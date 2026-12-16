// #2760: temporary worktrees belong to one run. A sibling can be offline with work staged, and a lock can
// prevent cleanup even after the checks pass. Exercise Git's registrations and the files behind them together.
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { ok, done, tmp, env, git, write, repo, description, run, trees } from "../scripts/before-ready-scratch.mjs";
import { copyOf, takeAway } from "../scripts/mutate.mjs";
import { checkRun, Unprepared } from "../scripts/replay-run.mjs";

// Keep a worktree left for recovery inside this test's own temporary folder.
for (const name of ["TMPDIR", "TEMP", "TMP"]) env[name] = process.env[name] = tmp;
const root = repo("project"), text = description("change");
write(root, ".github/workflows/size.yml", "jobs:\n  size:\n    steps: []\n");
const step = command => write(root, ".github/workflows/own-description.yml", `jobs:\n  own-description:\n    steps:\n      - run: ${command}\n`);
const commit = what => { git(root, "add", "-A"); git(root, "commit", "-qm", what); };
step("echo checked");
commit("base");
git(root, "checkout", "-qb", "change");
write(root, "change", "head");
commit("change");
const ready = () => run(root, text, "--base", "main");
const list = () => git(root, "-c", "core.quotePath=false", "worktree", "list", "--porcelain");

// Moving the sibling aside makes it prunable. On return, even its index must still be usable.
function offline(name, act) {
  const other = path.join(tmp, name), away = other + "-away";
  git(root, "worktree", "add", "-qb", name, other);
  write(other, "work", "staged");
  git(other, "add", "work");
  write(other, "work", "unfinished");
  const before = list();
  fs.renameSync(other, away);
  act();
  fs.renameSync(away, other);
  ok(list() === before && git(other, "show", ":work") === "staged" && fs.readFileSync(path.join(other, "work"), "utf8") === "unfinished",
    `${name}: only the run's temporary registrations go and the other index and edits survive`, list());
}
offline("passed", () => ok(ready().status === 0, "the clean merge passes"));
git(root, "config", "gc.worktreePruneExpire", "now");
offline("fetched", () => {
  const origin = repo("local");
  git(origin, "fetch", "-q", root, "main");
  git(origin, "update-ref", "refs/heads/main", "FETCH_HEAD");
  git(root, "remote", "add", "origin", origin);
  const result = run(root, text);
  git(root, "remote", "remove", "origin");
  ok(result.status === 0 && !result.out.includes("could not be fetched") && git(root, "config", "gc.worktreePruneExpire").trim() === "now",
    "the default fetch and merge preserve the project's expiry setting", result.out);
});
offline("replayed", () => ok(checkRun(root, "HEAD", "node -e 0")[0].conclusion === "success" &&
  checkRun(root, "HEAD", "exit 1")[0].conclusion === "failure", "a replay keeps the command's result"));
offline("copies", () => {
  const scratch = path.join(tmp, "copies-tmp"), copies = ["a", "b"].map(name => path.join(scratch, name));
  for (const tree of copies) git(root, "worktree", "add", "-q", "--detach", tree);
  takeAway(copies, scratch, [], root);
  ok(!fs.existsSync(scratch), "the copies and their scratch folder go");
});
// Copying an edit can fail after checkout, before a mutation worker starts.
{
  const scratch = path.join(tmp, "interrupted"), copies = [], cwd = process.cwd(), before = list();
  const fault = new Error("copy interrupted");
  const copy = mock.method(fs, "copyFileSync", () => { throw fault; });
  let problem;
  try {
    process.chdir(root);
    write(root, "change", "local edit");
    copyOf(path.join(scratch, "tree"), copies);
  } catch (e) { problem = e; } finally {
    copy.mock.restore();
    process.chdir(cwd);
    ok(copies.length === 1 && copies[0] === path.join(scratch, "tree"), "the checkout belongs to the run before the edit is copied");
    takeAway(copies, scratch, [], root);
  }
  ok(problem === fault && !fs.existsSync(scratch) && list() === before, "an interrupted copy leaves no registration");
  write(root, "change", "head");
}
step("kill -TERM $$");
commit("interrupt the step");
offline("stopped", () => ok(ready().status === 1, "an interrupted step fails"));
git(root, "checkout", "-q", "main");
write(root, "change", "base");
commit("conflict");
git(root, "checkout", "-q", "change");
offline("conflict", () => {
  const result = ready();
  ok(result.status === 1 && result.out.includes("does not merge"), "the original merge failure is reported", result.out);
});

// A locked worktree cannot be removed. Never turn that into success or erase its files behind Git's back.
step("git worktree lock .");
commit("lock the merge");
const locked = run(root, text, "--base", "HEAD");
ok(locked.status === 1 && /FAIL .*worktree.*Mend: /u.test(locked.out) && !locked.out.includes("checks pass on the merge"),
  "a refused removal fails readiness and tells the builder how to recover", locked.out);
const scratch = path.join(tmp, "partial"), held = path.join(scratch, "held"), free = path.join(scratch, "free");
for (const tree of [held, free]) git(root, "worktree", "add", "-q", "--detach", tree);
git(root, "worktree", "lock", held);
const before = trees(root);
const errors = mock.method(console, "error", () => {});
let status;
const remaining = [held, free];
try { status = takeAway(remaining, scratch, [], root); } finally { errors.mock.restore(); }
ok(errors.mock.calls.length === 1 && errors.mock.calls[0].arguments[0].includes(held), "the refusal names the affected copy alone");
ok(status === 1 && remaining.length === 1 && remaining[0] === held && fs.existsSync(path.join(held, "change")) && !fs.existsSync(free) && trees(root) === before - 1,
  "one refusal leaves the locked copy intact while the next copy is removed");
if (fs.existsSync(held)) git(root, "worktree", "unlock", held);
ok(takeAway(remaining, scratch, [], root) === 0 && !fs.existsSync(scratch), "the refused removal can be retried after the lock is resolved");
let problem;
try { checkRun(root, "HEAD", "git worktree lock ."); } catch (e) { problem = e; }
ok(problem instanceof Unprepared && problem.message.includes("worktree"), "cleanup failure counts as an unread replay, never a failed or passing check");
const retained = list().split("\n\n").filter(entry => entry.includes("\nlocked")).map(entry => entry.split("\n")[0].slice("worktree ".length));
ok(retained.length === 2 && retained.every(tree => fs.existsSync(path.join(tree, "change"))), "both remaining locked worktrees retain their files", list());
done("temporary worktree cleanup");
