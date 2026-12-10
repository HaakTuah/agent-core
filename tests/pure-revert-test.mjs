// Tests of the proof that a pull request is a pure revert of the newest merge (scripts/pure-revert.mjs; floor rule 8;
// #309, point 1): in a scratch repository of a few commits, the revert git makes of main's newest commit passes, and
// each way a head can carry more, or another revert, is refused for the reason it means: a head not shown to come from
// the repository, a change beside the revert, a revert of an older merge, a head of two commits, a head on an older
// main, a revert of a commit with no parent. A merge of two parents is reverted to its first. A copy whose own settings
// name a program for git is refused, git started through scripts/git-entry.mjs alone, its refusal and mend the reason
// given. The script run by itself outside a clone refuses too. Git and Node's own modules; no call reaches the network.
//
//   node tests/pure-revert-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PASSED, proveRevert, staleRevert } from "../scripts/pure-revert.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let count = 0, failed = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1200).replace(/\n/g, "\n     ")}`}`); } };

const dir = scratchDir("pure-revert-");
const env = { ...process.env, GIT_AUTHOR_NAME: "Sample", GIT_AUTHOR_EMAIL: "sample@example.invalid", GIT_COMMITTER_NAME: "Sample", GIT_COMMITTER_EMAIL: "sample@example.invalid", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(dir, "none") };
const git = (...args) => execFileSync("git", args, { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const put = (file, text) => fs.writeFileSync(path.join(dir, file), text);
const commit = (msg) => { git("add", "-A"); git("commit", "-q", "--allow-empty", "-m", msg); return git("rev-parse", "HEAD"); };
const OWN = { own: true, repo: "sample/repo" };
const prove = (head, main, own = OWN) => proveRevert({ cwd: dir, head, main, own });
const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "scripts", "pure-revert.mjs");

git("init", "-q", "-b", "main");
put("a.txt", "one\n");
const first = commit("first");
put("a.txt", "two\n");
put("b.txt", "added\n");
const second = commit("second");
put("e.txt", "three\n");
const main = commit("third, main's newest");

// the revert git makes of main's newest commit
git("switch", "-q", "-c", "revert", main);
git("revert", "--no-edit", main);
const revert = git("rev-parse", "HEAD");
const pure = prove(revert, main);
ok(pure.pure === true && pure.before === second, "the revert git makes of main's newest commit is a pure revert, restoring the commit before it", JSON.stringify(pure));

ok(/not shown/u.test(prove(revert, main, { own: false, why: "not shown to come from a branch of the repository" }).why ?? ""),
  "a head not shown to come from a branch of the repository is refused before anything of it is read");
ok(prove(revert, main, null).pure === false, "no answer from the host on the head is refused");

// a change beside the revert
put("c.txt", "more\n");
git("add", "-A");
git("commit", "-q", "--amend", "--no-edit");
ok(/not exactly the reverse/u.test(prove(git("rev-parse", "HEAD"), main).why ?? ""), "a revert with a change beside it is refused");

// a revert of an older merge, on main's newest commit
git("switch", "-q", "-C", "older", main);
git("revert", "--no-edit", second);
ok(/not exactly the reverse/u.test(prove(git("rev-parse", "HEAD"), main).why ?? ""), "a revert of an older merge is refused");

// a head of two commits: the revert, then an empty one
git("switch", "-q", "-C", "two", revert);
const two = commit("another");
ok(/not one commit/u.test(prove(two, main).why ?? ""), "a head of two commits is refused");

// a head on an older main: the revert of the second commit, on it, while main moved past it
git("switch", "-q", "-C", "stale", second);
git("revert", "--no-edit", second);
ok(/not one commit/u.test(prove(git("rev-parse", "HEAD"), main).why ?? ""), "a revert on an older main than the newest is refused");

// a revert of the first commit, which has no parent
git("switch", "-q", "-C", "root", first);
git("rm", "-q", "a.txt");
const root = commit("undo the first");
ok(/no parent/u.test(prove(root, first).why ?? ""), "a revert of a commit with no parent is refused");

// a merge of two parents, reverted to its first
git("switch", "-q", "-C", "side", second);
put("d.txt", "side\n");
const side = commit("side");
git("switch", "-q", "main");
git("merge", "-q", "--no-ff", "--no-edit", side);
const merged = git("rev-parse", "HEAD");
git("switch", "-q", "-C", "unmerge", merged);
git("revert", "--no-edit", "-m", "1", merged);
const unmerged = prove(git("rev-parse", "HEAD"), merged);
ok(unmerged.pure === true && unmerged.before === main, "the revert of a merge of two parents, to its first, is a pure revert", JSON.stringify(unmerged));

ok(prove("main", merged).pure === false, "a head given by a name, not a whole SHA, is refused");

// git is started through the guarded entry: in a copy of the repository the same revert is pure, and in a copy whose own
// settings name a program for git to run, the entry refuses to start git there, and its refusal, with the mend, is the
// reason given, by the proof and by the script run there
const copied = (name) => { const at = path.join(path.dirname(dir), `${path.basename(dir)}-${name}`); fs.cpSync(dir, at, { recursive: true }); return at; };
const plain = copied("plain"), hostile = copied("hostile");
ok(proveRevert({ cwd: plain, head: revert, main, own: OWN }).pure === true, "in a copy with no setting of its own beyond the allowed, the revert is pure");
execFileSync("git", ["config", "filter.x.clean", "false"], { cwd: hostile, env });
const refusal = /^git was not started in .*filter\.x\.clean.*Mend: /u;
// (the entry says its refusal once on a line of its own too, read here as the case's, so it prints no failure of the
// test's: any other line it prints fails the case #2395)
const printed = [], printedBy = console.error;
let refused;
try { console.error = (...said) => { printed.push(said.join(" ")); }; refused = proveRevert({ cwd: hostile, head: revert, main, own: OWN }); } finally { console.error = printedBy; }
ok(refused.pure === false && refusal.test(refused.why ?? "") && printed.length === 1 && printed[0] === `FAIL ${refused.why}`, "in a copy whose own settings name a program for git, the same revert is refused, the entry's refusal its reason, said once on its own line", `${JSON.stringify(refused)} ${JSON.stringify(printed)}`);
const inHostile = spawnSync(process.execPath, [script], { cwd: hostile, env, encoding: "utf8" });
ok(inHostile.status === 1 && /^ {2}NOT PURE git was not started in .*filter\.x\.clean.*Mend: /mu.test(inHostile.stdout), "run there, the script says the entry's refusal and its mend, and exits 1", `${inHostile.status} ${inHostile.stdout}${inHostile.stderr}`);
for (const at of [plain, hostile]) fs.rmSync(at, { recursive: true, force: true });

// main moves after the proof: the revert proved on the older main is no longer pure, and the push to main sets its
// pass back to waiting, only where its newest security-review status is a pure revert's pass
const later = commit("a merge after the proof");
ok(/not one commit/u.test(prove(revert, later).why ?? ""), "a revert proved before main moved is refused once it has");
const st = (state, description, context = "security-review") => ({ state, description, context });
const passed = st("success", `${PASSED}, abcdef1, as pure-revert.mjs proves: no review needed`);
ok(staleRevert([passed])?.state === "pending" && staleRevert([passed]).context === "security-review", "a pure revert's pass is set back to waiting");
ok(staleRevert([st("success", "a pure sync, as pure-sync.mjs proves"), passed]) === null, "only the newest status of the context counts");
ok(staleRevert([st("success", "the review ran"), st("success", "x", "code-review")]) === null && staleRevert([st("pending", `${PASSED}`)]) === null
  && staleRevert([st("success", `Advisory: ${PASSED}`)]) === null && staleRevert(null) === null && staleRevert([st("success", `${PASSED}`, "code-review")]) === null,
  "any other status, an advisory one, another context or no list is left alone");

// the script run by itself, outside any clone, refuses and exits 1
const outside = fs.mkdtempSync(path.join(path.dirname(dir), "pure-revert-outside-"));
const run = spawnSync(process.execPath, [script], { cwd: outside, env: { ...env, GIT_CEILING_DIRECTORIES: path.dirname(outside) }, encoding: "utf8" });
ok(run.status === 1 && /not a pure revert/u.test(run.stdout), "run outside a clone, the script refuses and exits 1", `${run.status} ${run.stdout}${run.stderr}`);
const unread = spawnSync(process.execPath, [script, "--stale"], { input: "not json", encoding: "utf8" });
const stale = spawnSync(process.execPath, [script, "--stale"], { input: JSON.stringify([{ context: "security-review", state: "success", description: "a pure revert of the newest merge, abcdef1" }]), encoding: "utf8" });
ok(stale.status === 0 && JSON.parse(stale.stdout).state === "pending", "given a pure revert's pass on its standard input, it prints the status that sets it back", `${stale.status} ${stale.stdout}${stale.stderr}`);
ok(unread.status === 1 && /^FAIL .*Mend:/u.test(unread.stdout), "statuses it cannot read fail, with the mend, never pass in silence", `${unread.status} ${unread.stdout}`);
fs.rmSync(outside, { recursive: true, force: true });

console.log(`${count - failed} of ${count} passed`);
if (failed) process.exit(1);
