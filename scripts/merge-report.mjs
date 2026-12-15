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
// lines in the record (`isSidechain`) are not the builder's and are skipped. The check-in hook reads the same record for
// the same rule (scripts/tool-hooks.mjs, recordSays()), each file run alone from `main`'s copy and so importing nothing
// of the other. They differ in these things at least, named there with their reason: which entries a call or its
// failure is taken from, what is asked of the brief, how a pull request's number is matched and how deep the first
// entry may be nested. What else changes how one reads a brief or a subscription is changed in
// both.
// It never traps a session: at the second ask in a row (`stop_hook_active`) the turn ends, and whatever it cannot
// read (no input, no record, a record no regular file, past MAX bytes or still read past BUDGET) lets the turn end
// too, and a command go on; a line that is no JSON, longer than LINE or nested past DEEPEST is skipped, and a shell
// line past LONGEST does nothing in the record, while the hook's own command past it is asked about as one that may
// commit or push.
// Exit 0 lets the turn end; exit 2 refuses it once, the reason on stderr, which Claude Code gives the session. Run by a
// Stop hook in .claude/settings.json from the copy merged into main, its command COMMAND below, as the starter kit
// writes it (setup/template/claude-settings.json.tmpl; the core's own reads scripts/). Node's own modules.
// Its guard (floor topic 9, "A guard says whether it is the last line of defence"; #2251). Last line: yes. Done: the
// turn of a builder an orchestrator started ending, once, while its record shows its pull request on auto-merge and no
// check-in since.
// Before a shell command, given the word "commit" (COMMIT_COMMAND; where node is given this text itself, its first
// argument, else its second), it holds "Cleared reviews end the edits" (tasks/reviews.md,
// point 5; #2043, point 2) from the same record, in any session but a helper's (the hook's input names one by
// `agent_id`; its own calls are not in the record, so it is never asked): where the head stands cleared, it refuses
// once a command that commits or pushes (a plain git call's `commit` or `push`, read as gh's commands are) or turns
// auto-merge off, or is too long to read (LONGEST), naming what the rule lets through; the very same command made
// again at once, the last shell call before it refused so, goes on. The head stands cleared from the call that turned
// auto-merge on until a merge of that pull request, or a command so made again, ends it; a call that turns auto-merge
// off does not, since roles/shared/work-flow.md, point 1, has every push after auto-merge turn it off first.
// Its second guard, "Cleared reviews end the edits". Last line: yes. Done: a command that commits, pushes or turns
// auto-merge off, or is too long to read, made by the session, never a helper, while its pull request stands cleared,
// refused once.
//
//   node core/scripts/merge-report.mjs --command [commit]   prints the hook's command as .claude/settings.json holds it (JSON)
//   echo '{"transcript_path":"<the record>","stop_hook_active":false}' | node core/scripts/merge-report.mjs
//   echo '{"transcript_path":"<the record>","tool_input":{"command":"<a shell line>"}}' | node core/scripts/merge-report.mjs commit
import fs from "node:fs";
import { pathToFileURL } from "node:url";

// The hook's command, one line: main's copy of this script, given to node as text; where main holds none yet, or there
// is no repository, the turn ends (as with helper-call.mjs).
export const COMMAND = `bash -c 'f=$(git -C "\${CLAUDE_PROJECT_DIR:-.}" --no-replace-objects show refs/remotes/origin/main:core/scripts/merge-report.mjs 2>/dev/null) || exit 0; node --input-type=module -e "$f"'`;
// The hook's command before a shell command: COMMAND, given the word "commit".
export const COMMIT_COMMAND = COMMAND.replace(`-e "$f"'`, `-e "$f" commit'`);

// A record larger than this is not read: the turn ends. Past BUDGET ms of reading it, the turn ends, or the command
// goes on, too; a shell line longer than LONGEST characters is read as doing nothing; a line of the record longer than
// LINE characters, whose parse alone could pass BUDGET many times over, or a line or the hook's input nested deeper
// than DEEPEST objects and lists, is read as no JSON, as the core's scripts/guards.mjs holds every JSON the core reads
// (written again here, since the hook runs as text and loads none of the core's files).
export const MAX = 64 * 1024 * 1024, BUDGET = 3000, LONGEST = 10000, LINE = 4 * 1024 * 1024, DEEPEST = 200;
// (only objects and lists are kept on its stack, a list's items read in place, so a long flat list costs one pass)
const tooDeep = value => {
  const stack = value && typeof value === "object" ? [[value, 0]] : [];
  while (stack.length) {
    const [v, d] = stack.pop();
    if (d >= DEEPEST) return true;
    for (const x of Array.isArray(v) ? v : Object.values(v)) if (x && typeof x === "object") stack.push([x, d + 1]);
  }
  return false;
};

export const WHY = `This session's record shows its pull request put on auto-merge and no check-in set since: ` +
  `the session that started you hears of the merge only at its next wake (the core's roles/builder.md, ` +
  `"A builder reports its merge when it happens"). Mend: for the merge, subscribe to the pull request's activity where you can, and ` +
  `set no check-in beside it; with no subscription, set one check-in at least 20 minutes out (send_later) only ` +
  `for a concrete expected change or necessary productive work. Reassess each time until merge or close. ` +
  `Never schedule on the owner's computer (floor rule 8). Once merged, report the merge to that session now. ` +
  `Asked once. Your next stop goes through.`;

// Why a commit or push is refused once; its first sentence, which the record's refused result holds, is how the same
// command made again is known.
export const EDITS = `This session's record shows its pull request put on auto-merge, its head cleared: turning auto-merge ` +
  `off, a commit or a push now asks a round of reviews of finished work (the core's tasks/reviews.md, point 5, ` +
  `"Cleared reviews end the edits"). Only these go on: a nit's fix that point 3 lets go unreviewed, an update from ` +
  `main, the mend of a check that failed after, or the fix of a blocking finding made on the head after it cleared, ` +
  `each pushed with auto-merge turned off first, save the update, which keeps it on (the core's ` +
  `roles/shared/work-flow.md, point 1). A shell line longer than ${LONGEST} characters is not read, so it is asked ` +
  `about too. Where this is one of them, or a line so long that it neither commits, pushes nor turns auto-merge off, ` +
  `or the pull request has merged or closed and this is other work, make the very same command again: it goes on, ` +
  `and nothing more is asked until auto-merge is turned on again. Otherwise leave the pull request as it stands and ` +
  `answer a finding that does not block with a line saying why. Asked once.`;
const MARK = EDITS.slice(0, EDITS.indexOf(":"));

const short = name => (typeof name === "string" ? name.split("__").pop() : "");
const words = content => (typeof content === "string" ? content : Array.isArray(content) ? content.filter(b => b?.type === "text").map(b => String(b.text ?? "")).join("\n") : "");

// What one command of a shell's line does to auto-merge: "on", "off", "merge", or null. gh's own (`gh pr merge
// --auto`, `--disable-auto`, or a merge with neither), and the REST calls a cloud session makes through its proxy
// (tasks/github-calls.md): PUT or DELETE on `pulls/<n>/ccr/auto_merge`, and PUT on `pulls/<n>/merge`, a merge.
// Text inside quotes, blanked to "_" with the quotes kept, so a message that names a command is not one. A quote left
// open opens nothing, since a heredoc's body or a comment may hold one and the commands after it still run. A backslash
// outside quotes takes the character after it, so an escaped quote is never where a quote starts, and a quote left open
// is read once, not again from each escaped quote inside it, which read a long line once for each (#2086).
const unquoted = command => command.replace(/\\[^]|"(?:\\[^]|[^"\\])*"|'[^']*'/gu, q => (q[0] === "\\" ? q : q[0] + "_".repeat(q.length - 2) + q[0]));
// Of the first line of a command that holds `gh api` with a path `pulls/<n>/` after it, the last such path's end,
// "auto_merge" or "merge", or undefined: `gh api` found once on each line, then each path after it, so no start reads
// on to the line's end, as a pattern of both tried from each `gh api` did (#2086).
const apiPath = command => {
  for (const line of command.split(/[\n\r\u2028\u2029]/u)) {
    const api = /\bgh\s+api\b/u.exec(line);
    const last = api ? [...line.slice(api.index + api[0].length).matchAll(/\/pulls\/\d+\/(?:ccr\/)?(auto_merge|merge)(?![\w/])/gu)].pop() : null;
    if (last) return last[1];
  }
  return undefined;
};
function one(command) {
  // gh must be the command itself (after any `VAR=value`), not the argument of another program.
  if (/^\s*(?:\w+=\S*\s+)*gh\s+pr\s+merge\b/u.test(unquoted(command))) return /--auto\b/u.test(unquoted(command)) ? "on" : /--disable-auto\b/u.test(unquoted(command)) ? "off" : "merge";
  const at = apiPath(command);
  const method = /(?:^|\s)(?:-X\s*|--method[=\s]\s*)["']?([A-Za-z]+)/u.exec(command)?.[1]?.toUpperCase();
  if (!at) return null;
  if (at === "merge") return method === "PUT" ? "merge" : null;
  return method === "PUT" ? "on" : method === "DELETE" ? "off" : null;
}
// The command of a shell's line that does anything to auto-merge, its commands read in order (split at ;, &&, || and
// |, and at each line's end): the last, or null.
const piecesOf = command => {
  const masked = unquoted(command), pieces = [];
  let from = 0;
  for (const m of masked.matchAll(/&&|\|\||[;|\n]/gu)) { pieces.push(command.slice(from, m.index)); from = m.index + m[0].length; }
  pieces.push(command.slice(from));
  return pieces;
};
const acting = command => typeof command !== "string" || command.length > LONGEST ? null : piecesOf(command).filter(one).pop() ?? null;
const shell = command => { const c = acting(command); return c && one(c); };
// Whether a shell's line commits or pushes: one of its commands is a plain git call (after any `VAR=value`; one inside
// brackets, or behind `env` or `command`, is not read), its options before the subcommand skipped (`-C` and `-c` with
// the word after them), running `commit` or `push`; text inside quotes is none. Read word by word, never by a pattern
// that can backtrack on a long line.
const subcommand = piece => {
  const words = unquoted(piece).split(/\s+/u).filter(Boolean);
  let i = 0;
  while (i < words.length && /^\w+=/u.test(words[i])) i++;
  if (words[i++] !== "git") return null;
  while (i < words.length && words[i].startsWith("-")) i += words[i] === "-C" || words[i] === "-c" ? 2 : 1;
  return words[i] ?? null;
};
export const commits = command => typeof command === "string" && command.length <= LONGEST && piecesOf(command).some(p => ["commit", "push"].includes(subcommand(p)));

// What a call does, by its tool's name and input: "on", "off", "merge", "checkin", "subscribe", "unsubscribe", or null.
export function kind(name, input) {
  switch (short(name)) {
    case "enable_pr_auto_merge": return "on";
    case "disable_pr_auto_merge": return "off";
    case "merge_pull_request": return "merge";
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
  return /^\d+$/u.test(String(n ?? "")) && Number.isSafeInteger(Number(n)) ? Number(n) : null;
}

// One block of a message's content, into read()'s lists: a call, or a result, whether it failed and whether it holds
// EDITS's mark, read here once, so read()'s steps cost one look a call however many calls share a result.
function block(b, { calls, failed, results }) {
  if (b?.type === "tool_use") {
    calls.push({ id: b.id, kind: kind(b.name, b.input), pr: pullOf(b.name, b.input), command: short(b.name) === "Bash" ? b.input?.command : undefined });
  } else if (b?.type === "tool_result") {
    if (b.is_error === true) failed.add(b.tool_use_id);
    results.set(b.tool_use_id, words(b.content).includes(MARK));
  }
}
// One line of the record as an object, or null where it is longer than LINE, no JSON, nests past DEEPEST or is a
// helper's.
function entryOf(line) {
  let e;
  if (line.length > LINE) return null;
  try { e = JSON.parse(line); } catch { return null; }
  return e && typeof e === "object" && e.isSidechain !== true && !tooDeep(e) ? e : null;
}
// The record's text (JSON lines) read: { brief, calls, steps }, the brief the first message's words (null where
// none), the calls those that did something, in order, each with no error, as { kind, pr } (pullOf()), and the steps
// those calls and the shell calls that have their result, in order, as { kind, pr, failed, command, refused }, a
// shell's `refused` where its result holds EDITS's mark; or null, read no further, once `clock` passes BUDGET ms, as
// it is asked before each line and each block of a message. What it runs past that is one line's parse and walk,
// then the passes over the calls gathered (here, in refusal() and in clearedOf()), each one step a call.
export function read(record, clock = Date.now) {
  const calls = [], failed = new Set(), results = new Map(), until = clock() + BUDGET, late = () => clock() > until;
  let brief = null;
  for (const line of String(record).split("\n")) {
    if (late()) return null;
    const e = entryOf(line), content = e?.message?.content;
    if (e?.type === "user" && brief === null && !e.isMeta && words(content).trim()) brief = words(content);
    if (!Array.isArray(content)) continue;
    for (const b of content) { if (late()) return null; block(b, { calls, failed, results }); }
  }
  const steps = calls.filter(c => c.command !== undefined ? results.has(c.id) : c.kind)
    .map(c => ({ kind: c.kind, pr: c.pr, failed: failed.has(c.id), command: c.command, refused: c.command !== undefined && results.get(c.id) }));
  return { brief, calls: steps.filter(s => s.kind && !s.failed).map(({ kind: k, pr }) => ({ kind: k, pr })), steps };
}

// Of the calls (read()'s), whether auto-merge stands on at their end: { on, pr }, `on` the index of the call that
// turned it on (-1 where it is off) and `pr` the pull request that call named. A call that turns it off is to that
// pull request where both name one, else to any.
const same = (a, b) => a === null || b === null || a === b;
function autoMerge(calls) {
  let on = -1, pr = null;
  calls.forEach((c, i) => {
    if (c.kind === "on") { on = i; pr = c.pr; }
    else if ((c.kind === "off" || c.kind === "merge") && same(c.pr, pr)) on = -1;
  });
  return { on, pr };
}

// Why the turn may not end, given the record's text, or null where it may (read() past BUDGET too). A subscription is
// to the pull request auto-merge went on for where both name one, else to any.
export function refusal(record, clock = Date.now) {
  const { brief, calls } = read(record, clock) ?? {};
  if (!brief || !/\borchestrator\b/iu.test(brief)) return null;
  const { on, pr } = autoMerge(calls), subscribed = new Map();
  calls.forEach(c => { if (c.kind === "subscribe" || c.kind === "unsubscribe") subscribed.set(c.pr, c.kind === "subscribe"); });
  const woken = [...subscribed].some(([n, yes]) => yes && same(n, pr));
  return on < 0 || woken || calls.slice(on + 1).some(c => c.kind === "checkin") ? null : WHY;
}

// Whether a shell's line is one the cleared head asks about: it commits, pushes or turns auto-merge off, or is longer
// than LONGEST, so not read, and may do either: asked once like the rest, never let through unread.
const edits = command => (typeof command === "string" && command.length > LONGEST) || commits(command) || shell(command) === "off";
// Of the steps (read()'s), the pull request whose head stands cleared at their end: { cleared, pr }. Auto-merge turned
// on clears it; a merge of that pull request, or a shell command made again at once after it was refused so, ends it.
function clearedOf(steps) {
  let cleared = false, pr = null, last = null;
  for (const s of steps) {
    if (s.kind === "on" && !s.failed) { cleared = true; pr = s.pr; }
    else if (s.kind === "merge" && !s.failed && same(s.pr, pr)) cleared = false;
    if (s.command === undefined) continue;
    if (!s.refused && last?.refused && last.command === s.command) cleared = false;
    last = s;
  }
  return { cleared, pr, last };
}

// Why a shell command may not run, given the record's text and the command, or null where it may: one that commits,
// pushes or turns auto-merge off for the pull request, or one past LONGEST, while its head stands cleared, save where
// the last shell call before it was the very same command, refused so, or where read() passes BUDGET.
export function editRefusal(record, command, clock = Date.now) {
  if (!edits(command)) return null;
  const { cleared, pr, last } = clearedOf(read(record, clock)?.steps ?? []);
  if (!cleared || (!commits(command) && !same(pullOf("Bash", { command }), pr))) return null;
  return last?.refused && last.command === command ? null : EDITS;
}

// Why the turn may not end, given Claude Code's JSON for the hook (as text), or null where it may; with `mode`
// "commit", why the shell command it gives may not run (editRefusal), never in a helper (`agent_id`), and the record
// read only where the command is one it asks about.
export function verdict(text, read = file => fs.readFileSync(file, "utf8"), mode = "") {
  try {
    const input = JSON.parse(text);
    if (tooDeep(input) || input?.stop_hook_active === true || typeof input?.transcript_path !== "string") return null;
    if (mode === "commit" && (input.agent_id || !edits(input.tool_input?.command))) return null;
    const s = fs.statSync(input.transcript_path);
    if (!s.isFile() || s.size > MAX) return null;
    const record = read(input.transcript_path);
    return mode === "commit" ? editRefusal(record, input.tool_input?.command) : refusal(record);
  } catch { return null; }
}

// Run as a program (also when node is given this text itself, with no file: the hook runs main's copy that way, its
// arguments then from the first, where node gave the text no name of a file).
const evaluated = /\/\[eval\d*\]$/u.test(import.meta.url);
const direct = () => { try { return evaluated || !process.argv[1] || [process.argv[1], fs.realpathSync(process.argv[1])].some(p => import.meta.url === pathToFileURL(p).href); } catch { return false; } };
if (direct()) {
  const args = process.argv.slice(evaluated ? 1 : 2);
  if (args[0] === "--command") console.log(JSON.stringify(args[1] === "commit" ? COMMIT_COMMAND : COMMAND));
  else {
    let why = null;
    try { why = verdict(fs.readFileSync(0, "utf8"), undefined, args[0]); } catch { /* no input to read: it goes on */ }
    if (why) { console.error(why); process.exitCode = 2; }
  }
}
