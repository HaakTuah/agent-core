// Tests the count of the commits a project's default branch already holds under an address that is no no-reply one
// (scripts/history-addresses.mjs; floor rule 11; #460, point 2): which addresses count, that a commit GitHub made is left
// out, that the sync's report gives it once, where the check is new, as a number alone, and that the form is the
// personal-terms workflow's. Git and Node's own modules.
//
//   node tests/history-addresses-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { FEATURE, count, isNew, landed, rules, workflowText } from "../scripts/history-addresses.mjs";

let failed = 0;
const ok = (cond, what, detail = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) { failed++; if (detail) console.log(`     ${detail.replaceAll("\n", "\n     ")}`); } };

// ---- the form is the workflow's, read where it stands (one fact, one place) ----
const here = fileURLToPath(new URL("..", import.meta.url));
const real = rules();
ok(real !== null && ["a@users.noreply.github.com", "12345+a-b@users.noreply.github.com", "bot[bot]@users.noreply.github.com", "NOREPLY@GITHUB.COM", "noreply@anthropic.com"].every(real.noReply)
  && ["a@example.invalid", "a@users.noreply.github.com.example.invalid", "x@noreply.github.com"].every(a => !real.noReply(a)), "the core's own personal-terms.yml is read: an account's no-reply address with or without an id, a bot's, GitHub's and the agent tool's pass, other addresses do not");

// ---- the count, in a scratch project ----
const root = scratchDir("history-addresses-test-");
const script = fileURLToPath(new URL("../scripts/history-addresses.mjs", import.meta.url));
try {
  const project = path.join(root, "project"), core = path.join(root, "core"), bare = path.join(root, "core.git");
  for (const d of [project, core]) fs.mkdirSync(d, { recursive: true });
  const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const commit = (cwd, file, author, committer = author, committerName = "t") => {
    fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true }); fs.writeFileSync(path.join(cwd, file), `${file}\n`);
    git(cwd, "add", "-A");
    execFileSync("git", ["commit", "-q", "-m", file], { cwd, env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: author, GIT_COMMITTER_NAME: committerName, GIT_COMMITTER_EMAIL: committer } });
    return git(cwd, "rev-parse", "HEAD");
  };
  git(project, "init", "-q", "-b", "main");
  git(core, "init", "-q");
  // (the core before the check: no note; with its note but not yet the report; with the report's script)
  const before = commit(core, "README.md", "a@users.noreply.github.com");
  const noted = commit(core, "setup/sync-notes/820-a-commit-s-address-a-no-reply-one.md", "a@users.noreply.github.com");
  const after = commit(core, FEATURE, "a@users.noreply.github.com");
  execFileSync("git", ["clone", "-q", "--bare", "--", `file://${core}`, bare], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });

  const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd: project, encoding: "utf8" });
  const none = run();
  ok(none.status === 0 && none.stdout === "", "a project with no commit yet says nothing and fails nothing");
  commit(project, "a", "12345+someone@users.noreply.github.com");
  commit(project, "b", "agent[bot]@users.noreply.github.com", "noreply@anthropic.com");
  commit(project, "c", "NOREPLY@GITHUB.COM");
  ok(count("HEAD", project) === 0, "an account's no-reply address with or without an id, a bot's, the agent tool's and GitHub's, in any case, count none");
  commit(project, "d", "someone@example.invalid");
  commit(project, "e", "12345+someone@users.noreply.github.com", "someone@example.invalid");
  commit(project, "f", "someone.else@users.noreply.github.com.example.invalid");
  commit(project, "g", "someone@example.invalid", "noreply@github.com", "GitHub");
  commit(project, "g2", "someone@example.invalid", "noreply@github.com");
  ok(count("HEAD", project) === 4, "a commit whose author line, or committer line, or both is another address counts, and one GitHub made (its committer GitHub, at its own address) does not, but one that only borrows the address does", String(count("HEAD", project)));

  let r = run();
  ok(r.status === 0 && /^4 commits already on the default branch carry an address in the author or committer line that is no no-reply one/.test(r.stdout) && !/example\.invalid|someone/.test(r.stdout), "it says the number alone, never an address", r.stdout);
  ok(isNew(null, bare) === true && isNew(before, bare) === true && isNew(noted, bare) === true && isNew(after, bare) === false && isNew("zz", bare) === null && isNew(before, null) === null, "the check is new where the copy at the old pin lacks the report's script (the check's note older than it does not hold the count back), and not read where the core is not at hand");
  r = run("--since", before, "--fetched", bare);
  ok(/^4 commits/.test(r.stdout), "a sync that brings the check reports the count", r.stdout);
  r = run("--since", after, "--fetched", bare);
  ok(r.status === 0 && r.stdout === "", "a sync after it, where the check stood, says nothing: it is said once", r.stdout);
  r = run("--since", before);
  ok(r.status === 0 && r.stdout === "", "with no core to read the old pin from, it says nothing, never failing");
  git(project, "reset", "-q", "--hard", "HEAD~5");
  commit(project, "h", "someone@example.invalid");
  r = run("--since", before, "--fetched", bare);
  ok(/^1 commit already on the default branch carries an address/.test(r.stdout), "one commit is said in the singular", r.stdout);
  // (no workflow text to read the form from: nothing counted, nothing failed)
  ok(rules(null) === null && count("HEAD", project, rules(null) ?? {}) === 0, "where the workflow is not read, nothing is counted");
  ok(rules("form='('\nallowed='noreply@github.com'\n") === null, "a form that is no pattern is not read");
  ok(rules("name: x\n") === null, "a workflow with no form or list is not read");
  ok(workflowText() !== null && rules(workflowText()) !== null, "the core's workflow, read beside the script, holds both");
  // (a shallow clone holds a part of the history: the count is said not made, with its mend, never a part told as the whole)
  const shallow = path.join(root, "shallow");
  execFileSync("git", ["clone", "-q", "--depth", "1", "--", `file://${project}`, shallow], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
  const cut = spawnSync(process.execPath, [script], { cwd: shallow, encoding: "utf8" });
  ok(cut.status === 0 && /could not be counted: the clone is shallow/.test(cut.stdout) && /Mend: run git fetch --unshallow in this clone, then run node core\/scripts\/history-addresses\.mjs from the project's root\.$/m.test(cut.stdout) && !/\d+ commits? already/.test(cut.stdout) && !/example\.invalid|someone/.test(cut.stdout), "in a shallow clone the count is said not made, with its mend, and no number", cut.stdout);
  // (what a sync branch adds is not what already stands)
  git(project, "checkout", "-q", "-b", "sync");
  commit(project, "i", "someone@example.invalid");
  ok(landed(project) === "refs/heads/main" && count("HEAD", project) === 2, "the branch holds one more such commit than main");
  r = run("--since", before, "--fetched", bare);
  ok(/^1 commit already on the default branch carries an address/.test(r.stdout), "on a sync branch it counts main's commits alone, never the branch's own", r.stdout);
  git(project, "checkout", "-q", "--orphan", "bare-start");
  git(project, "branch", "-q", "-D", "main");
  ok(landed(project) === null && run("--since", before, "--fetched", bare).stdout === "", "a project with no main says nothing");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
