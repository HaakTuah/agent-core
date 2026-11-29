// The merge-report hook ("A builder reports its merge when it happens" in roles/builder.md; #1181), for Claude Code:
// as a builder's turn ends, it refuses the end once where the session's record shows its pull request put on
// auto-merge and no check-in set since, so the builder stays to report the merge to the session that started it.
// What it reads is the record alone (Claude Code's transcript, whose path the hook is given), never the host:
// - auto-merge on: the last call that turned it on with no error (the GitHub tool's `enable_pr_auto_merge`, or in a
//   shell `gh pr merge --auto` or a cloud session's `gh api -X PUT .../pulls/<n>/ccr/auto_merge`), with no call after
//   it that turned it off (`disable_pr_auto_merge`, `gh pr merge --disable-auto`, `-X DELETE` on that path) or merged
//   the pull request (`merge_pull_request`, `gh pr merge` with neither flag, `gh api -X PUT .../pulls/<n>/merge`), each
//   with no error;
// - a check-in: a `send_later` call after it with no error, or a subscription to that pull request's activity
//   (`subscribe_pr_activity`) standing at the end, whenever it was taken, since it wakes the builder until it is ended
//   (`unsubscribe_pr_activity`); a call that turns auto-merge off or subscribes is read as for that pull request where
//   both it and the call that turned auto-merge on name one;
// - started by an orchestrator: the session's first message, its brief, names an orchestrator; a session whose brief
//   does not is one no orchestrator started, with no one to report to, and nothing is refused in it.
// A tool's name is read by its last part after `__`, so the same tool under another server's name counts. A helper's
// lines in the record (`isSidechain`) are not the builder's and are skipped.
// It never traps a session: at the second ask in a row (`stop_hook_active`) the turn ends, and whatever it cannot read
// (no input, no record, a record past MAX bytes) lets the turn end too; a line that is no JSON is skipped.
// Exit 0 lets the turn end; exit 2 refuses it once, the reason on stderr, which Claude Code gives the session. Run by a
// Stop hook in .claude/settings.json from the copy merged into main, its command COMMAND below, as the starter kit
// writes it (setup/template/claude-settings.json.tmpl; the core's own reads scripts/). Node's own modules.
//
//   node core/scripts/merge-report.mjs --command    prints the hook's command as .claude/settings.json holds it (JSON)
//   echo '{"transcript_path":"<the record>","stop_hook_active":false}' | node core/scripts/merge-report.mjs
import fs from "node:fs";
import { pathToFileURL } from "node:url";

// The hook's command, one line: main's copy of this script, given to node as text; where main holds none yet, or there
// is no repository, the turn ends (as with helper-call.mjs).
export const COMMAND = `bash -c 'f=$(git -C "\${CLAUDE_PROJECT_DIR:-.}" --no-replace-objects show refs/remotes/origin/main:core/scripts/merge-report.mjs 2>/dev/null) || exit 0; node --input-type=module -e "$f"'`;

// A record larger than this is not read: the turn ends.
export const MAX = 64 * 1024 * 1024;

export const WHY = `This session's record shows its pull request put on auto-merge and no check-in set since: ` +
  `the session that started you hears of the merge only at its next wake (the core's roles/builder.md, ` +
  `"A builder reports its merge when it happens"). Mend: subscribe to the pull request's activity where you can, ` +
  `else set a check-in about 10 minutes out (send_later) and set it again at each check-in until the pull request ` +
  `merges or closes, never on the owner's computer (floor rule 8), where you stop as now; where it has merged, report ` +
  `the merge to that session now. Asked once: your next stop goes through.`;

const short = name => (typeof name === "string" ? name.split("__").pop() : "");
const words = content => (typeof content === "string" ? content : Array.isArray(content) ? content.filter(b => b?.type === "text").map(b => String(b.text ?? "")).join("\n") : "");

// What one command of a shell's line does to auto-merge: "on", "off", or null. gh's own (`gh pr merge --auto`, and
// `--disable-auto` or a merge with neither), and the REST calls a cloud session makes through its proxy
// (tasks/github-calls.md): PUT or DELETE on `pulls/<n>/ccr/auto_merge`, and PUT on `pulls/<n>/merge`, a merge.
// Text inside quotes, blanked to "_" with the quotes kept, so a message that names a command is not one.
const unquoted = command => command.replace(/"(?:\\.|[^"\\])*"|'[^']*'/gu, q => q[0] + "_".repeat(q.length - 2) + q[0]);
function one(command) {
  // gh must be the command itself (after any `VAR=value`), not the argument of another program.
  if (/^\s*(?:\w+=\S*\s+)*gh\s+pr\s+merge\b/u.test(unquoted(command))) return /--auto\b/u.test(unquoted(command)) ? "on" : "off";
  const at = /\bgh\s+api\b.*\/pulls\/\d+\/(?:ccr\/)?(auto_merge|merge)(?![\w/])/u.exec(command)?.[1];
  const method = /(?:^|\s)(?:-X\s*|--method[=\s]\s*)["']?([A-Za-z]+)/u.exec(command)?.[1]?.toUpperCase();
  if (!at) return null;
  if (at === "merge") return method === "PUT" ? "off" : null;
  return method === "PUT" ? "on" : method === "DELETE" ? "off" : null;
}
// The command of a shell's line that does anything to auto-merge, its commands read in order (split at ;, &&, || and
// |, and at each line's end): the last, or null.
const acting = command => {
  if (typeof command !== "string") return null;
  const masked = unquoted(command), pieces = [];
  let from = 0;
  for (const m of masked.matchAll(/&&|\|\||[;|\n]/gu)) { pieces.push(command.slice(from, m.index)); from = m.index + m[0].length; }
  pieces.push(command.slice(from));
  return pieces.filter(one).pop() ?? null;
};
const shell = command => { const c = acting(command); return c && one(c); };

// What a call does, by its tool's name and input: "on", "off", "checkin", "subscribe", "unsubscribe", or null.
export function kind(name, input) {
  switch (short(name)) {
    case "enable_pr_auto_merge": return "on";
    case "disable_pr_auto_merge": case "merge_pull_request": return "off";
    case "send_later": return "checkin";
    case "subscribe_pr_activity": return "subscribe";
    case "unsubscribe_pr_activity": return "unsubscribe";
    case "Bash": return shell(input?.command);
    default: return null;
  }
}

// The number of the pull request a call names, or null where it names none that can be read: the tool's `pullNumber`,
// or in a shell the acting command's `pulls/<n>/` or `gh pr merge <n>`.
export function pullOf(name, input) {
  const n = short(name) === "Bash" ? /\/pulls\/(\d+)\/|\bgh\s+pr\s+merge\s+#?(\d+)\b/u.exec(acting(input?.command) ?? "")?.slice(1).find(Boolean) : input?.pullNumber;
  return /^\d+$/u.test(String(n ?? "")) ? Number(n) : null;
}

// The record's text (JSON lines) read: { brief, calls }, the brief the first message's words (null where none) and the
// calls those that did something, in order, each with no error, as { kind, pr } (pullOf()).
export function read(record) {
  const calls = [], failed = new Set();
  let brief = null;
  for (const line of String(record).split("\n")) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (!e || typeof e !== "object" || e.isSidechain === true) continue;
    const content = e.message?.content;
    if (e.type === "user" && brief === null && !e.isMeta && words(content).trim()) brief = words(content);
    if (!Array.isArray(content)) continue;
    for (const b of content) {
      if (b?.type === "tool_use") calls.push({ id: b.id, kind: kind(b.name, b.input), pr: pullOf(b.name, b.input) });
      else if (b?.type === "tool_result" && b.is_error === true) failed.add(b.tool_use_id);
    }
  }
  return { brief, calls: calls.filter(c => c.kind && !failed.has(c.id)).map(({ kind: k, pr }) => ({ kind: k, pr })) };
}

// Why the turn may not end, given the record's text, or null where it may. A call that turns auto-merge off, or a
// subscription, is to the pull request auto-merge went on for where both name one, else to any.
export function refusal(record) {
  const { brief, calls } = read(record);
  if (!brief || !/\borchestrator\b/iu.test(brief)) return null;
  let on = -1, pr = null;
  const subscribed = new Map(), same = (a, b) => a === null || b === null || a === b;
  calls.forEach((c, i) => {
    if (c.kind === "on") { on = i; pr = c.pr; }
    else if (c.kind === "off" && same(c.pr, pr)) on = -1;
    else if (c.kind === "subscribe" || c.kind === "unsubscribe") subscribed.set(c.pr, c.kind === "subscribe");
  });
  const woken = [...subscribed].some(([n, yes]) => yes && same(n, pr));
  return on < 0 || woken || calls.slice(on + 1).some(c => c.kind === "checkin") ? null : WHY;
}

// Why the turn may not end, given Claude Code's JSON for the hook (as text), or null where it may.
export function verdict(text, read = file => fs.readFileSync(file, "utf8")) {
  try {
    const input = JSON.parse(text);
    if (input?.stop_hook_active === true || typeof input?.transcript_path !== "string") return null;
    if (fs.statSync(input.transcript_path).size > MAX) return null;
    return refusal(read(input.transcript_path));
  } catch { return null; }
}

// Run as a program (also when node is given this text itself, with no file: the hook runs main's copy that way).
const direct = () => { try { return !process.argv[1] || [process.argv[1], fs.realpathSync(process.argv[1])].some(p => import.meta.url === pathToFileURL(p).href); } catch { return false; } };
if (direct()) {
  if (process.argv[2] === "--command") console.log(JSON.stringify(COMMAND));
  else {
    let why = null;
    try { why = verdict(fs.readFileSync(0, "utf8")); } catch { /* no input to read: the turn ends */ }
    if (why) { console.error(why); process.exitCode = 2; }
  }
}
