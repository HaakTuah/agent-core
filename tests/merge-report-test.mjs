// Checks the merge-report hook (scripts/merge-report.mjs; roles/builder.md, "A builder reports its merge when it
// happens"; #1181): on a record of a builder an orchestrator started, put on auto-merge, it refuses the turn's end once
// where no check-in was set since and lets it end where one was; it lets every turn end at the second ask, in a session
// no orchestrator started, and wherever it cannot read the record; and the program says so by its exit. Before a shell
// command (tasks/reviews.md, "Cleared reviews end the edits"), it asks once before a commit, a push or auto-merge
// turned off, never in a helper. Run by the
// core's tests workflow (.github/workflows/tests.yml). The records are invented, in Claude Code's transcript form.
//
//   node tests/merge-report-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEEPEST as GUARDS_DEEPEST } from "../scripts/guards.mjs";
import { pipe, quick } from "../scripts/hostile.mjs";
import { BUDGET, COMMAND, COMMIT_COMMAND, DEEPEST, EDITS, HOOK_BYTES, LINE, LONGEST, MAX, WHY, commits, editRefusal, kind, pullOf, refusal, verdict } from "../scripts/merge-report.mjs";
import { STDIN } from "../scripts/own-read.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };
const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "scripts", "merge-report.mjs");
const tmp = scratchDir("merge-report-test-");

// One record: the brief, then each call as an answer's tool use and its result.
let n = 0;
const brief = text => ({ type: "user", message: { role: "user", content: text } });
const call = (name, input = {}, error = false) => {
  const id = `toolu_${++n}`;
  return [
    { type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id, name, input }] } },
    { type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, is_error: error, content: "done" }] } },
  ];
};
const record = (...entries) => entries.flat().map(e => JSON.stringify(e)).join("\n") + "\n";
const ORCH = brief("You are a builder of the project, started by its orchestrator (session_x). Your line is #7.");
const ON = call("mcp__github__enable_pr_auto_merge", { pullNumber: 7 });
const later = () => call("mcp__claude-code-remote__send_later", { delay_minutes: 10, message: "check #7" });

ok(refusal(record(ORCH, ON)) === WHY, "a record with auto-merge on and no check-in since is refused, saying the mend");
ok(/10 minutes out/u.test(WHY) && /report the merge/u.test(WHY) && /next stop goes through/u.test(WHY), "the reason says the check-in, the report and that it asks once");
ok(refusal(record(ORCH, ON, later())) === null, "a record with a check-in set since auto-merge went on lets the turn end");
ok(refusal(record(ORCH, later(), ON)) === WHY, "a check-in set before auto-merge went on is none");
ok(refusal(record(ORCH, ON, call("mcp__claude-code-remote__send_later", {}, true))) === WHY, "a check-in whose call failed is none");
ok(refusal(record(ORCH, call("mcp__claude-code-remote__subscribe_pr_activity", { pullNumber: 7 }), ON)) === null, "a subscription to the pull request standing at the end lets it end, whenever it was taken");
ok(refusal(record(ORCH, call("mcp__claude-code-remote__subscribe_pr_activity"), call("mcp__claude-code-remote__unsubscribe_pr_activity"), ON)) === WHY, "one ended before is none");
ok(refusal(record(ORCH)) === null && refusal(record(ORCH, call("mcp__github__enable_pr_auto_merge", {}, true))) === null, "no auto-merge, or a call to turn it on that failed, lets it end");
ok(refusal(record(ORCH, ON, call("mcp__github__disable_pr_auto_merge"))) === null && refusal(record(ORCH, ON, call("mcp__github__merge_pull_request"))) === null, "auto-merge turned off, or the pull request merged, after it lets it end");
ok(refusal(record(ORCH, ON, call("mcp__github__merge_pull_request"), ON)) === WHY, "auto-merge turned on again after that is read again");
ok(refusal(record(ORCH, call("Bash", { command: "gh pr merge 7 --auto --merge" }))) === WHY && refusal(record(ORCH, call("Bash", { command: "gh pr merge 7 --auto" }), call("Bash", { command: "gh pr merge 7 --disable-auto" }))) === null, "gh's own command to turn it on, and off, is read the same");
// (a cloud session's REST calls through its proxy, as tasks/github-calls.md gives them, and several on one line)
const sh = command => call("Bash", { command });
const AUTO = "gh api -X PUT repos/o/r/pulls/7/ccr/auto_merge";
ok(refusal(record(ORCH, sh(AUTO))) === WHY && refusal(record(ORCH, sh(AUTO.replace("-X PUT", "--method=put")))) === WHY, "a cloud session's REST call that turns auto-merge on is read as on");
ok(refusal(record(ORCH, sh(AUTO), sh("gh api -X DELETE repos/o/r/pulls/7/ccr/auto_merge"))) === null && refusal(record(ORCH, sh(AUTO), sh("gh api -X PUT repos/o/r/pulls/7/merge -f merge_method=merge"))) === null && refusal(record(ORCH, sh(AUTO), sh("gh pr merge 7 --merge"))) === null,
  "and DELETE on it, a REST merge or gh's merge after it turns it off");
ok(kind("Bash", { command: "gh api repos/o/r/pulls/7/ccr/auto_merge" }) === null && kind("Bash", { command: "gh api repos/o/r/pulls/7/merge" }) === null && kind("Bash", { command: "gh api -X PUT repos/o/r/pulls/7/merge/x" }) === null, "a read of those paths, or another path below them, is none");
ok(kind("Bash", { command: 'git commit -m "Fixes #1617; gh pr merge 12 --auto and gh pr merge --disable-auto"' }) === null && kind("Bash", { command: "git commit -m 'names gh pr merge'" }) === null && kind("Bash", { command: "echo gh pr merge 12" }) === null && kind("Bash", { command: 'git commit -m "x" && gh pr merge 12 --auto' }) === "on" && kind("Bash", { command: "gh pr merge --disable-auto" }) === "off" && kind("Bash", { command: "gh pr merge 12" }) === "merge", "a commit message that names gh pr merge reads null; real calls read as before");
ok(kind("Bash", { command: `gh api -X PUT repos/o/r/pulls/7/update-branch && ${AUTO}` }) === "on" && kind("Bash", { command: `${AUTO}; gh pr merge 7 --disable-auto` }) === "off", "on one line, the last command that does anything is what it does");
// (a subscription, or a call that turns auto-merge off, to another pull request than the one put on auto-merge is none)
const sub = pullNumber => call("mcp__claude-code-remote__subscribe_pr_activity", { pullNumber });
ok(refusal(record(ORCH, sub(8), ON)) === WHY && refusal(record(ORCH, sub(7), ON)) === null && refusal(record(ORCH, call("mcp__claude-code-remote__subscribe_pr_activity", {}), ON)) === null,
  "a subscription counts for the pull request put on auto-merge, or where it names none, never for another");
ok(refusal(record(ORCH, ON, call("mcp__github__merge_pull_request", { pullNumber: 8 }))) === WHY && refusal(record(ORCH, ON, sh("gh pr merge 8 --disable-auto"))) === WHY && refusal(record(ORCH, sh(AUTO), sh("gh pr merge 7 --merge"))) === null,
  "and a merge or auto-merge turned off for another pull request leaves it on");
ok(pullOf("Bash", { command: `gh api -X PUT repos/o/r/pulls/9/update-branch && ${AUTO}` }) === 7 && pullOf("x__enable_pr_auto_merge", { pullNumber: "12" }) === 12 && pullOf("Bash", { command: "gh pr merge --auto" }) === null, "the pull request is read from the acting command or the tool's input");
ok(kind("other__enable_pr_auto_merge") === "on" && kind("Bash", { command: "gh pr view 7" }) === null && kind("Read") === null, "a tool is read by its name's last part; any other call is none");
ok(refusal(record(brief("Fix the bug in the parser."), ON)) === null, "a session whose brief names no orchestrator is refused nothing");
ok(refusal(record(ORCH, ON.map(e => ({ ...e, isSidechain: true })))) === null, "a helper's calls are not the builder's");
ok(refusal(`${record(ORCH, ON)}{"cut off`) === WHY, "a line that is no JSON is skipped");

// verdict: what the hook is given
const file = path.join(tmp, "record.jsonl");
fs.writeFileSync(file, record(ORCH, ON));
ok(verdict(JSON.stringify({ transcript_path: file, stop_hook_active: false })) === WHY, "the hook's input with the record's path is refused once");
ok(verdict(JSON.stringify({ transcript_path: file, stop_hook_active: true })) === null, "at the second ask in a row the turn ends");
ok(verdict(JSON.stringify({ transcript_path: path.join(tmp, "none.jsonl") })) === null && verdict("not json") === null && verdict("{}") === null, "no record, no input in form: the turn ends");
ok(verdict(JSON.stringify({ transcript_path: file }), () => "x".repeat(10)) === null && MAX > 0, "the record is read through what it is given");

// the program, by its exit
const run = (input, args = []) => spawnSync(process.execPath, [script, ...args], { input, encoding: "utf8" });
const refused = run(JSON.stringify({ transcript_path: file, stop_hook_active: false }));
ok(refused.status === 2 && refused.stderr.includes("auto-merge"), "the program refuses with exit 2, the reason on stderr");
ok(run(JSON.stringify({ transcript_path: file, stop_hook_active: true })).status === 0 && run("").status === 0, "and ends with 0 at the second ask and with no input");
ok(JSON.parse(run("", ["--command"]).stdout) === COMMAND, "--command prints the hook's command");
const settings = JSON.parse(fs.readFileSync(path.join(path.dirname(script), "..", ".claude", "settings.json"), "utf8"));
ok(settings.hooks.Stop.some(s => s.hooks?.some(h => h.command === COMMAND.replace(":core/scripts/", ":scripts/"))), "the core's .claude/settings.json runs it, letter for letter, as a Stop hook, from main's scripts/");

// before a shell command (tasks/reviews.md, point 5, "Cleared reviews end the edits"; #2043, point 2): a commit or
// push refused once where auto-merge stands on, in any session; the very same command made again at once goes on
const COMMIT = "git commit -m 'Fix the nit'", PUSH = "git -C . push -u origin claude/x";
const refusedAs = command => {
  const id = `toolu_${++n}`;
  return [
    { type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id, name: "Bash", input: { command } }] } },
    { type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, is_error: true, content: `PreToolUse:Bash hook error: [command hook 4]: ${EDITS}` }] } },
  ];
};
ok(editRefusal(record(ORCH, ON), COMMIT) === EDITS && editRefusal(record(ORCH, sh(AUTO)), PUSH) === EDITS && editRefusal(record(brief("Fix the bug."), ON), COMMIT) === EDITS,
  "a commit or a push, auto-merge on, is refused, in a session an orchestrator started or not");
ok(/nit's fix/u.test(EDITS) && /update from main/u.test(EDITS) && /check that failed after/u.test(EDITS) && /blocking finding made on the head after it cleared/u.test(EDITS) && /very same command again/u.test(EDITS),
  "the reason names the three pushes the rule lets through, a late blocking finding's fix, and how to go on");
ok(editRefusal(record(ORCH), COMMIT) === null && editRefusal(record(ORCH, ON, sh("gh pr merge 7 --merge")), PUSH) === null && editRefusal(record(ORCH, ON, call("mcp__github__merge_pull_request", { pullNumber: 7 })), PUSH) === null,
  "no auto-merge, or the pull request merged since, refuses nothing");
// (roles/shared/work-flow.md, point 1: a push after auto-merge turns it off first, so the call that turns it off is
// asked too, and turning it off ends nothing)
const OFF = "gh pr merge 7 --disable-auto", DELETE = "gh api -X DELETE repos/o/r/pulls/7/ccr/auto_merge";
ok(editRefusal(record(ORCH, ON), OFF) === EDITS && editRefusal(record(ORCH, sh(AUTO)), DELETE) === EDITS && editRefusal(record(ORCH, ON), "gh pr merge 8 --disable-auto") === null,
  "the call that turns auto-merge off for that pull request is asked, one for another is not");
ok(editRefusal(record(ORCH, ON, call("mcp__github__disable_pr_auto_merge", { pullNumber: 7 })), PUSH) === EDITS && editRefusal(record(ORCH, sh(AUTO), sh(DELETE)), COMMIT) === EDITS,
  "a commit or push after auto-merge was turned off, by any tool, is still asked");
ok(editRefusal(record(ORCH, ON, refusedAs(OFF), sh(OFF)), PUSH) === null && editRefusal(record(ORCH, ON, refusedAs(COMMIT), sh(COMMIT)), PUSH) === null
  && editRefusal(record(ORCH, ON, refusedAs(OFF), sh(OFF), call("mcp__github__enable_pr_auto_merge", { pullNumber: 7 })), PUSH) === EDITS,
  "once a command was made again so, nothing more is asked until auto-merge is turned on again");
ok(/turned off first/u.test(EDITS) && /keeps it on/u.test(EDITS) && /work-flow\.md, point 1/u.test(EDITS), "the reason agrees with work-flow.md: the push after auto-merge turns it off first, save the update");
ok(["git status", "git log --oneline -3", "git commit-tree x", 'echo "git push"', "npm run commit", "gh pr merge 7 --auto"].every(c => editRefusal(record(ORCH, ON), c) === null),
  "a command that neither commits nor pushes, or names them only in quotes, is let through");
ok(commits("cd a && git add -A && git commit -q -m x") && commits("GIT_X=1 git -c a.b=c --no-pager push") && !commits("git commit-tree x") && !commits(null),
  "a commit or push is read in any command of the line, git's options before it skipped");
ok(!commits(`git${"\t-C\t--".repeat(1600)}x`) && !commits(`git\t-${"--\t-".repeat(2400)}`) && commits(`git${" -C a".repeat(1900)} push`),
  "a long line of options is read word by word, at once, never by a pattern that backtracks (CodeQL's alert on 81ed5c0)");
ok(commits('echo \\"; git push') && commits("echo \\'; git push") && commits('git commit -m "a \\"b\\" c"') && !commits('echo "a \\" git push"') && commits('echo "open; git push')
  && commits("cat > f <<'EOF'\nsay \"hi\nEOF\ngit push") && kind("Bash", { command: "echo hi # a \"note\ngh pr merge 7 --auto" }) === "on",
  "a quote escaped outside quotes opens none, one escaped inside closes none, and a quote left open opens none, as in a heredoc's body or a comment (#2086)");
ok(kind("Bash", { command: "gh api x\rgh api -X PUT repos/o/r/pulls/7/ccr/auto_merge" }) === "on" && kind("Bash", { command: "gh api -X PUT repos/o/r/pulls/7/ccr/auto_merge?x=/pulls/8/merge" }) === "merge"
  && kind("Bash", { command: "echo /pulls/7/merge; gh api -X PUT x" }) === null,
  "a REST call's path is read after gh api on the same line, the last on it, and none before gh api (#2086)");

// Hostile records and commands (SECURITY.md, rule 5): each read within its limits and answered within 5 s.
const nested = n => { let v = 1; for (let i = 0; i < n; i++) v = [v]; return v; };
ok(refusal(record(ORCH, call("x__enable_pr_auto_merge", { pullNumber: 7, x: nested(DEEPEST) }))) === null
  && refusal(record(ORCH, call("x__enable_pr_auto_merge", { pullNumber: 7, x: nested(DEEPEST - 10) }))) === WHY
  && verdict(JSON.stringify({ transcript_path: file, x: nested(DEEPEST) })) === null,
  "a line of the record, or the hook's input, nested deeper than DEEPEST is read as no JSON");
const long = ";".repeat(LONGEST);
ok(kind("Bash", { command: `${long}${AUTO}` }) === null && !commits(`${long}git push`) && kind("Bash", { command: `${long.slice(AUTO.length)}${AUTO}` }) === "on",
  "a shell line longer than LONGEST is read as doing nothing");
const late = (after = 1) => { let t = 0; return () => (t++ < after ? 0 : BUDGET + 1); };
ok(refusal(record(ORCH, ON), late()) === null && editRefusal(record(ORCH, ON), PUSH, late()) === null && refusal(record(ORCH, ON[0]), late(2)) === null,
  "a record still read past BUDGET, asked before each line as well as each block, lets the turn end and the command go on");
const longPush = `${";".repeat(LONGEST)} git push`;
ok(editRefusal(record(ORCH, ON), longPush) === EDITS && editRefusal(record(ORCH, ON, refusedAs(longPush)), longPush) === null && editRefusal(record(ORCH), longPush) === null,
  "the hook's own command past LONGEST, unread, is asked once while the head stands cleared, and made again goes on");
const huge = path.join(tmp, "huge.jsonl");
fs.writeFileSync(huge, record(ORCH, ON));
fs.truncateSync(huge, MAX + 1);
ok(verdict(JSON.stringify({ transcript_path: huge })) === null && GUARDS_DEEPEST === DEEPEST, "a record past MAX is not read; DEEPEST is the core's own (scripts/guards.mjs)");
const padded = n => call("x__enable_pr_auto_merge", { pullNumber: 7, pad: "x".repeat(n) });
ok(refusal(record(ORCH, padded(LINE))) === null && refusal(record(ORCH, padded(LINE - 200))) === WHY, "a line of the record longer than LINE is read as no JSON");
const flat = record(ORCH, ON, { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "x", content: new Array(LINE / 2 - 100).fill(0) }] } });
ok(flat.split("\n").every(l => l.length <= LINE) && quick(() => refusal(flat) === WHY), "a line holding a long flat list, within LINE, is parsed, walked and read within 5 s");
// (many calls of one id, a line of them within LINE, and one long result for that id: each call looks it up once)
const shared = { type: "tool_use", id: "s", name: "Bash", input: { command: "ls" } };
const sharing = record(ORCH, ON, { type: "assistant", message: { content: new Array(Math.floor(LINE / 80)).fill(shared) } },
  { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "s", content: "x".repeat(LINE - 200) }] } });
ok(quick(() => refusal(sharing) === WHY && editRefusal(sharing, PUSH) === EDITS), "many calls sharing one long result are answered within 5 s");
const hostile = record(ORCH, ON, ...['"\\', "gh api ", ";", "git -C "].flatMap(u => [sh(u.repeat(5 * LONGEST)), sh(u.repeat(LONGEST / u.length - 1))]));
ok(quick(() => refusal(hostile) === WHY && editRefusal(hostile, PUSH) === EDITS), "shell lines that would backtrack, long or many-piece, are answered within 5 s");
const fifo = path.join(tmp, "fifo");
ok(verdict(JSON.stringify({ transcript_path: tmp })) === null && (!pipe(fifo) || quick(() => verdict(JSON.stringify({ transcript_path: fifo })) === null)),
  "a record's path that is a folder or a pipe is not read, and nothing waits on it");
ok(pullOf("x__enable_pr_auto_merge", { pullNumber: "9".repeat(20) }) === null && pullOf("Bash", { command: `gh pr merge ${"9".repeat(20)} --auto` }) === null
  && pullOf("x__enable_pr_auto_merge", { pullNumber: Number.MAX_SAFE_INTEGER }) === Number.MAX_SAFE_INTEGER,
  "a pull request's number past a safe integer names none");
ok(refusal(record(ORCH, call("Bash", { command: 7 }), { type: "assistant", message: { content: 7 } }, call(["x"], { pullNumber: {} }))) === null
  && refusal(record(ORCH, ON, call("Read", { file_path: "<img src=x onerror=alert(1)>" }))) === WHY && refusal("") === null && editRefusal("", PUSH) === null,
  "a field of the wrong type, markup (the hook's fixed reason given, nothing of it) or nothing at all does nothing");
ok(editRefusal(record(ORCH, ON, refusedAs(COMMIT)), COMMIT) === null, "the very same command made again at once goes on");
ok(editRefusal(record(ORCH, ON, refusedAs(COMMIT)), PUSH) === EDITS && editRefusal(record(ORCH, ON, refusedAs(COMMIT), sh("git status")), COMMIT) === EDITS
  && editRefusal(record(ORCH, ON, refusedAs(COMMIT), call("Read"), refusedAs(PUSH)), COMMIT) === EDITS,
  "another command, or the same one after another shell call, is asked again");
ok(editRefusal(record(ORCH, ON, call("Bash", { command: COMMIT }, true)), COMMIT) === EDITS, "a call that failed for another reason is no refusal");
const asked = path.join(tmp, "asked.jsonl");
fs.writeFileSync(asked, record(ORCH, ON));
const shellInput = command => JSON.stringify({ transcript_path: asked, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } });
ok(verdict(shellInput(PUSH), undefined, "commit") === EDITS && verdict(shellInput(PUSH)) === WHY && verdict(shellInput("git status"), undefined, "commit") === null,
  "the hook's input is read for the command where it is given \"commit\", for the turn's end otherwise");
ok(verdict(shellInput("git status"), () => { throw new Error("read"); }, "commit") === null && verdict(shellInput(PUSH), () => record(ORCH, ON), "commit") === EDITS,
  "the record is read only for a command the hook asks about");
// (a helper's hook is given its parent's record, its own calls not in it: it is never asked, a repeated command too)
const helperInput = command => JSON.stringify({ ...JSON.parse(shellInput(command)), agent_id: "agent_1", agent_type: "general-purpose" });
ok(verdict(helperInput(PUSH), undefined, "commit") === null && verdict(helperInput(OFF), undefined, "commit") === null && run(helperInput(COMMIT), ["commit"]).status === 0,
  "a helper's commit, push or call that turns auto-merge off goes on, the parent's record showing auto-merge on");
const pushed = run(shellInput(PUSH), ["commit"]);
ok(pushed.status === 2 && pushed.stderr.includes("Cleared reviews end the edits") && run(shellInput("git status"), ["commit"]).status === 0 && run("", ["commit"]).status === 0,
  "the program refuses with exit 2, the reason on stderr, and lets through what it does not refuse or cannot read");
// (the input's bound, as SECURITY.md's rule 5 names it: HOOK_BYTES bytes, the shared reader's bound on a standard input,
// read and refused at the end and before the push; a byte past it unread, so the turn ends and the push goes on)
const sized = (input, n) => { const bare = JSON.stringify({ ...input, x: "" }); return bare.replace('"x":""', `"x":"${"x".repeat(n - bare.length)}"`); };
const bounded = [{ transcript_path: file, stop_hook_active: false }, JSON.parse(shellInput(PUSH))].flatMap((input, i) =>
  [HOOK_BYTES, HOOK_BYTES + 1].map(n => run(sized(input, n), i ? ["commit"] : []).status));
ok(bounded.join() === "2,0,2,0" && HOOK_BYTES === STDIN, `an input of ${HOOK_BYTES} bytes is read, one a byte past it lets the turn end and the push go on, and the bound is the shared reader's (scripts/own-read.mjs)`);
const evaluated = spawnSync(process.execPath, ["--input-type=module", "-e", fs.readFileSync(script, "utf8"), "commit"], { input: shellInput(PUSH), encoding: "utf8" });
ok(evaluated.status === 2 && evaluated.stderr.includes("Cleared reviews end the edits"), "given as text, as the hook runs main's copy, its first argument is the word");
ok(JSON.parse(run("", ["--command", "commit"]).stdout) === COMMIT_COMMAND && COMMIT_COMMAND === COMMAND.replace(`"$f"'`, `"$f" commit'`), "--command commit prints that hook's command");
ok(settings.hooks.PreToolUse.some(s => s.matcher === "Bash" && s.hooks?.some(h => h.command === COMMIT_COMMAND.replace(":core/scripts/", ":scripts/"))), "the core's .claude/settings.json runs it before a shell command, from main's scripts/");

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
