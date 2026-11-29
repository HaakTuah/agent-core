// Tests of the look's reader of "It builds nothing itself" (scripts/built-itself.mjs; roles/orchestrator.md; #1118),
// its known breaches and clean cases: a commit of the lease holder's session that changes a file beyond the progress
// file is reported, on any branch, by its session line's value or its link's last part; one that changes the progress
// file alone, one of a builder's session, a merge, one older than the look's reach (where a newer one stands behind it in the history, as a rebase leaves it), one naming the session only in its
// prose or a longer session that starts with it, one whose message is past the bound, one dated past the look's time, and one of a session whose lease another account
// wrote are not; the core reads its progress file from AGENTS.md, a project from its manifest; a git that fails, and
// more commits of one session than the reader reads, are said so, in one line.
// Every repository, account and session is invented; GitHub is a stand-in, git a scratch repository. Node's own modules
// and git.
//
//   node tests/built-itself-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { COMMITS, TITLE, builtBy, dueIssue, gitIn, sessionsOf } from "../scripts/built-itself.mjs";
import { leaseText } from "../scripts/lease.mjs";
import { DUE } from "../scripts/look.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

const OWNER = "example-owner", REPO = "example-owner/example-project";
const T0 = Date.parse("2026-11-27T10:00:00Z"), HOUR = 3600000;
const iso = t => new Date(t).toISOString().replace(/\.\d{3}Z$/u, "Z");
const ORCH = "session_orch1", BUILDER = "session_build1", OTHER = "session_other1";

const dir = scratchDir("built-itself-");
const env = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(dir, "none"), GIT_AUTHOR_NAME: "Example", GIT_AUTHOR_EMAIL: "example@example.invalid", GIT_COMMITTER_NAME: "Example", GIT_COMMITTER_EMAIL: "example@example.invalid" };
const git = (...args) => { const r = spawnSync("git", args, { cwd: dir, env, encoding: "utf8" }); if (r.status !== 0) throw new Error(r.stderr); return r.stdout.trim(); };
const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
const commit = (files, message, at) => {
  for (const f of files) write(f, `${f} ${Math.random()}\n`);
  git("add", "-A");
  const r = spawnSync("git", ["commit", "-q", "--allow-empty", "-F", "-"], { cwd: dir, env: { ...env, GIT_AUTHOR_DATE: iso(at), GIT_COMMITTER_DATE: iso(at) }, encoding: "utf8", input: message }); // (the message on stdin: a long one on the command line passes no Windows limit)
  if (r.status !== 0) throw new Error(r.stderr);
  return git("rev-parse", "HEAD");
};
const line = s => `Next: nothing\n\nClaude-Session: https://claude.ai/code/${s}`;

git("init", "-q", "-b", "main");
write("AGENTS.md", "the *progress file*: `QUEUE.md` (\"The queue\")\n");
commit(["QUEUE.md"], "The start", T0 - 60 * HOUR);
const queueOnly = commit(["QUEUE.md"], `Queue a line\n\n${line(ORCH)}`, T0 - 2 * HOUR);
const breach = commit(["scripts/a.mjs", "QUEUE.md"], `Build it\n\n${line(ORCH)}`, T0 - 3 * HOUR);
const byBuilder = commit(["scripts/b.mjs"], `A builder's\n\n${line(BUILDER)}`, T0 - 3 * HOUR);
const old = commit(["scripts/c.mjs"], `Too old\n\n${line(ORCH)}`, T0 - 40 * HOUR);
const prose = commit(["scripts/d.mjs"], `Mentions ${ORCH} in prose\n\nClaude-Session: https://claude.ai/code/${ORCH}x`, T0 - 2 * HOUR);
const long = commit(["scripts/g.mjs"], `${"A long message. ".repeat(5000)}\n\n${line(ORCH)}`, T0 - 2 * HOUR);
const other = commit(["scripts/e.mjs"], `Another account's lease\n\n${line(OTHER)}`, T0 - 2 * HOUR);
git("checkout", "-q", "-b", "side", "HEAD~1");
const onSide = commit(["scripts/f.mjs"], `On a branch\n\nCodex-Session: ${ORCH}`, T0 - HOUR);
git("checkout", "-q", "main");
const r = spawnSync("git", ["merge", "-q", "--no-ff", "-m", `Merge\n\n${line(ORCH)}`, "side"], { cwd: dir, env: { ...env, GIT_AUTHOR_DATE: iso(T0 - HOUR), GIT_COMMITTER_DATE: iso(T0 - HOUR) }, encoding: "utf8" });
if (r.status !== 0) throw new Error(r.stderr);
const future = commit(["scripts/h.mjs"], `Dated ahead\n\n${line(ORCH)}`, T0 + 100 * HOUR);

let id = 0;
const lease = (session, at, login = OWNER) => ({ id: ++id, user: { login }, created_at: iso(at), body: leaseText({ session, tool: "claude", builders: 1 }) });
const comments = [lease(ORCH, T0 - 5 * HOUR), lease(ORCH, T0 - HOUR), lease(OTHER, T0 - 2 * HOUR, "another-writer")];
const host = () => ({ issues: o => (o === OWNER ? [{ number: 7 }] : []), comments: () => comments });
const ctx = { repo: REPO, owner: OWNER, at: iso(T0), manifest: null };

// ---- the session line ----
ok(sessionsOf(line(ORCH)).join() === ORCH && sessionsOf(`x\nCodex-Session: ${ORCH}\n`).join() === ORCH, "a session line names its session by its value or its link's last part");
ok(sessionsOf(`It was ${ORCH}'s work\nSession: ${ORCH}`).length === 0, "a session named in prose, or in a line of no tool's form, names none");

// ---- the breaches and the clean cases ----
const found = builtBy(gitIn(dir), [ORCH], T0 - 26 * HOUR, T0, "QUEUE.md");
const shas = found.map(f => f.sha);
ok(shas.includes(breach) && found.find(f => f.sha === breach)?.files === 1, "a commit of the holder's that changes a file beyond the progress file is found, the progress file not counted", JSON.stringify(found));
ok(shas.includes(onSide), "and one on another branch, by another tool's session line");
ok(!shas.includes(queueOnly), "one that changes the progress file alone is not");
ok(!shas.includes(byBuilder) && !shas.includes(other), "nor a commit of another session's");
ok(!shas.includes(old), "nor one older than the look's reach");
ok(!shas.includes(prose), "nor one that names the session only in its prose, or a longer session that starts with it");
ok(!shas.includes(long), "nor one whose message is past the bound, which names no session");
ok(!shas.includes(future), "nor one dated past the look's time, as a forged date or a skewed clock leaves it");
ok(found.length === 2, "nor a merge commit", JSON.stringify(found));

// ---- the look's reader ----
ok(DUE.includes(dueIssue), "the look reads it among what is due");
const due = dueIssue(ctx, host, gitIn(dir), dir);
ok(due?.title === TITLE && due.owner === false && due.body.includes("#7") && due.body.includes(breach.slice(0, 12)) && due.body.includes(onSide.slice(0, 12)) && due.body.includes("`QUEUE.md`"), "the look keeps its issue while such a commit stands, the core's progress file read from AGENTS.md", JSON.stringify(due));
ok(!due.body.includes(other.slice(0, 12)), "a lease another account wrote names no holder");
ok(!due.body.includes("scripts/a.mjs") && !due.body.includes("Build it"), "it prints no path and no message");
const asProject = dueIssue({ ...ctx, manifest: "the *progress file*: `scripts/f.mjs`\n" }, host, gitIn(dir), dir);
ok(asProject.body.includes("`scripts/f.mjs`") && !asProject.body.includes(onSide.slice(0, 12)) && asProject.body.includes(breach.slice(0, 12)), "a project's progress file is read from its manifest", JSON.stringify(asProject));
const quiet = [lease(ORCH, T0 - 5 * HOUR)];
ok(dueIssue({ ...ctx, at: iso(T0 + 30 * HOUR) }, () => ({ issues: host().issues, comments: () => quiet }), gitIn(dir), dir)?.body === null, "and closes it once none stands");
ok(dueIssue({ ...ctx, owner: "nobody-here" }, host, gitIn(dir), dir) === null && dueIssue({ ...ctx, repo: null }, host, gitIn(dir), dir) === null, "a project with no lease issue, or no repository named, has none");
const unread = dueIssue(ctx, host, () => null, dir);
ok(unread?.body === null && unread.unread?.includes("could not be read") && !unread.unread.includes("\n"), "a git that fails is said so, in one line", JSON.stringify(unread));
const many = Array.from({ length: COMMITS + 1 }, (_, i) => `${i.toString(16).padStart(40, "0")} ${(T0 - HOUR) / 1000}`).join("\n");
let shown = 0;
const flood = (...args) => (args[0] === "log" ? many : (shown++, "x"));
const tooMany = dueIssue(ctx, host, flood, dir);
ok(tooMany?.body === null && tooMany.unread?.includes(`more than ${COMMITS} commits`) && !tooMany.unread.includes("\n") && shown === 0, "more commits of one session than the reader reads are said unread, none of them shown", JSON.stringify(tooMany));
const atMost = Array.from({ length: COMMITS }, (_, i) => `${i.toString(16).padStart(40, "0")} ${(T0 - HOUR) / 1000}`).join("\n");
ok(builtBy((...args) => (args[0] === "log" ? atMost : ""), [ORCH], T0 - 26 * HOUR, T0, "QUEUE.md").length === 0, "and as many as it reads are read");

console.log(`${count} assertions on what the orchestrator's session committed`);
if (failed) { console.error(`${failed} failed`); process.exit(1); }
