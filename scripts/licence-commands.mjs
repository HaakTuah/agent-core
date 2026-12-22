// Last line: yes
// Done: Identify the npm and npx command forms below for the licence scan to audit.
// Where the commands in a project's files stand, for the licence scan (licence-scan.mjs, beside this file, which says
// what it needs of each): each npx, npm exec (Windows' npx.cmd and npm.cmd too), npm install (and its other spellings),
// npm link, npm pack, npm diff, npm cache add and npm publish, past any redirection, in a file's text (commands: a line
// of its own for each, nested ones too, as in npx -c '...', and each command written as an array, execFileSync("npx",
// [...]), or by a path to the program), and in a JSON value (commandLines: package.json's "scripts", a hook's
// "command", a task's program with its arguments). What each line fetches is read apart, in licence-npm.mjs
// (fetched), and the fetchers of other kinds in licence-fetchers.mjs. What cannot be read here: a command running on
// past 16 KB.
// Node's own modules and the core's lexer, syntax limits and npm reader.
import { isId, isP, tokens } from "./code-shape-lexer.mjs";
import { CONFIG, NO_FETCH, RUN, whole } from "./licence-npm.mjs";
import { LARGEST } from "./tree-walk.mjs";

// The words that run another program, given among their arguments (sudo -Hu root npm, timeout --signal KILL 60 npm,
// flock /tmp/lock npm, npx cross-env A=1 npm); those that run a string as a command line (eval "npm ...", sh -c,
// concurrently "npm run a" "npm run b", nodemon --exec "..."); and the words after which a command starts.
const RUNNERS = new Set([
  "sudo", "doas", "su", "runuser", "pkexec", "env", "cross-env", "cross-env-shell", "env-cmd", "dotenv", "time",
  "nohup", "nice", "ionice", "timeout", "xargs", "parallel", "stdbuf", "unbuffer", "chronic", "flock", "watch",
  "setsid", "taskset", "chrt", "strace", "ltrace", "valgrind", "systemd-run", "caffeinate", "script", "xvfb-run",
  "faketime", "fakeroot", "chroot", "unshare", "nsenter", "firejail", "bwrap", "proxychains", "torsocks",
  "dbus-run-session", "concurrently", "nodemon", "eval", "exec", "command", "builtin", "npx",
]);
const STRING_RUNNERS = /^(?:-c|--command|--exec|run:|eval|concurrently|watch|cross-env-shell|parallel|su)$/u;
const KEYWORDS = new Set(["if", "elif", "while", "until", "then", "do", "else"]);
const SPACE = new Set([" ", "\t", "\r", "\v", "\f"]);

/** Whether the word at `words[k]` runs another program: a runner (by any path), npm exec, or a variable ($SUDO). */
function runnerAt(words, k) {
  const name = words[k].replace(/^.*[\/\\]/u, "");
  return RUNNERS.has(name) || (name === "npm" && RUN.has(words[k + 1])) || /^\$(\w+|\{\w+\})$/u.test(name);
}

/**
 * Whether the words before a command are what may run it: variables set for it (A=1), and then, if any, a runner,
 * whose options and arguments, whatever their form, are all taken as its own (sudo -Hu root, timeout --signal KILL 60).
 */
function prefixes(words) {
  let k = 0;
  while (k < words.length && /^\w+=/u.test(words[k])) k++;
  return k === words.length || runnerAt(words, k);
}

/**
 * Whether a string whose quote stands just after `k` opens a command line: at a line's start, after ( { [ = : or ,, or
 * after a word that runs a string (-c, --exec, eval, concurrently and the like), past other quoted strings and options
 * between (concurrently -k "npm run a" "npm run b"). It reads at most 4096 characters back, and past those, counts.
 */
function opensCommand(text, k, lineStart) {
  const reach = { left: 4096 };
  while (reach.left > 0) {
    if (lineStart(k) || "({[=:,".includes(text[k - 1])) return true;
    const before = "'\"`".includes(text[k - 1]) ? quotedBefore(text, k, reach) : wordBefore(text, k, lineStart, reach);
    if ("opens" in before) return before.opens;
    k = before.from;
    while (!lineStart(k) && SPACE.has(text[k - 1]) && reach.left-- > 0) k--;
  }
  return true;
}

// (what stands before `k` for opensCommand: either its answer, { opens }, or where the walk goes on, { from }; `reach`
// counts the characters it may still read)
function quotedBefore(text, k, reach) {
  const q = text[k - 1];
  let start = k - 1;
  while (start > 0 && text[start - 1] !== q && text[start - 1] !== "\n" && reach.left-- > 0) start--;
  if (reach.left <= 0) return { opens: true }; // (read no further: it counts)
  return start === 0 || text[start - 1] !== q ? { opens: false } : { from: start - 1 };
}

function wordBefore(text, k, lineStart, reach) {
  let start = k;
  while (!lineStart(start) && !SPACE.has(text[start - 1]) && reach.left-- > 0) start--;
  if (reach.left <= 0) return { opens: true };
  const w = text.slice(start, k).replace(/^.*[\/\\]/u, "");
  if (STRING_RUNNERS.test(w)) return { opens: true };
  return w.startsWith("-") ? { from: start } : { opens: false };
}

// Spaces between words do not spend the walk's character budget or cross a line.
function beforeSpace(text, k) {
  while (SPACE.has(text[k - 1])) k--;
  return k;
}

// The path, quoted text and words share one budget. A failed step past zero leaves it negative.
function pathStart(text, end, reach) {
  if (end && "/\\".includes(text[end - 1])) {
    while (end && /[\w.~${}\/\\-]/u.test(text[end - 1]) && reach.left-- > 0) end--;
  }
  return end;
}

// Only a quote followed by space can end a preceding word. A quote touching npm opens its string.
function openingQuote(text, at, end, reach) {
  if (end === at || !SPACE.has(text[end])) return -1;
  const quote = text[end - 1];
  let open = end - 2;
  while (open >= 0 && text[open] !== quote && text[open] !== "\n" && reach.left-- > 0) open--;
  return text[open] === quote ? open : -1;
}

// Include the part of the word before a quoted ending (PAD="x y" npm, "$SUDO" npm).
function wordStart(text, start, reach) {
  while (start && text[start - 1] !== "\n" && !SPACE.has(text[start - 1]) && reach.left-- > 0
    && !(";&|()[]!,'\"`".includes(text[start - 1]) || (text[start - 1] === "{" && text[start - 2] !== "$"))) start--;
  return start;
}

function startsCommand(word, text, start, lineStart) {
  return word === "=" || word === "run:" || KEYWORDS.has(word) || (word === "-" && lineStart(beforeSpace(text, start)));
}

// Past the limit, count a command if a runner stands among the words read, or each could be its option or value.
function possibleRunner(words) {
  return words.some((w, k) => runnerAt(words, k))
    || words.every((w, k) => k === 0 || /^\w+=|^-/u.test(w) || /^-/u.test(words[k - 1]));
}

/**
 * Whether the npm or npx at `at` in `text` stands as a command, read by walking back over its line: past a path
 * (/usr/bin/), variables set for it (A=1) and runners with their options (sudo -E, timeout 60, npx --no-install
 * cross-env), to a line's start, ; & | ( ) { [ or !, "=", "run:", a list's "- ", if, then, do, else and the like, or a
 * quote: one that opens the string npm stands in, a command if the string opens a line or follows ( { [ = : , -c or
 * run:, or one that closes a quoted word before it ("$SUDO" npm), read as that word; either reading counts. A message,
 * echo "npm ...", is only words. The walk stops at its first word that can be no part of what runs it, and reads at
 * most 64 words or 4096 characters: past those, a line whose words could all be such parts counts as a command.
 */
function atCommand(text, at) {
  const lineStart = (k) => k === 0 || text[k - 1] === "\n";
  const words = [], reach = { left: 4096 };
  let end = pathStart(text, at, reach);
  for (;;) {
    if (words.length > 64 || reach.left < 0) return possibleRunner(words);
    end = beforeSpace(text, end);
    const c = text[end - 1];
    if (lineStart(end) || ";&|(){[!".includes(c)) return prefixes(words);
    if ("],".includes(c)) return false;
    const quoted = "'\"`".includes(c);
    let start = end;
    if (quoted) {
      if (opensCommand(text, beforeSpace(text, end - 1), lineStart) && prefixes(words)) return true;
      start = openingQuote(text, at, end, reach);
      if (reach.left < 0) return possibleRunner(words);
      if (start < 0) return false;
    }
    start = wordStart(text, start, reach);
    const word = text.slice(start, end);
    if (!quoted && startsCommand(word, text, start, lineStart)) return prefixes(words);
    words.unshift(quoted ? word.replace(/['"`]/gu, "") : word);
    end = start;
  }
}

/**
 * A YAML folded block ("key: >") as the one line it reads as: the lines after it indented deeper than its key, up to a
 * blank line or one indented no deeper, joined with spaces (as YAML folds them).
 */
function folded(text) {
  const lines = text.split(/\r?\n/u), out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*(?:-\s+)?)[\w'"$.-]+\s*:\s*>[-+]?\d?\s*$/u.exec(lines[i]);
    if (!m) { out.push(lines[i]); continue; }
    // (blank lines inside the block, before a line still deeper, break it into the lines YAML folds it to)
    const key = m[1].length, start = i, block = [""];
    for (let j = i + 1; j < lines.length; j++) {
      if (!lines[j].trim()) { if (block.at(-1)) block.push(""); continue; }
      if (lines[j].search(/\S/u) <= key) break;
      block[block.length - 1] += ` ${lines[j].trim()}`;
      i = j;
    }
    out.push(`${lines[start]}${block[0]}`, ...block.slice(1).filter(Boolean));
  }
  return out.join("\n");
}

/** The strings of an array written only of string literals ("[", literals and commas, "]"), or null: read by hand. */
function literalArray(src) {
  if (src[0] !== "[") return null;
  const out = [], space = () => { while (/\s/u.test(src[i] ?? "")) i++; };
  let i = 1;
  for (;;) {
    space();
    if (src[i] === "]") return i === src.length - 1 ? out : null;
    const quote = src[i];
    if (quote !== "'" && quote !== '"' && quote !== "`") return null;
    const end = src.indexOf(quote, i + 1);
    if (end < 0 || (quote === "`" && src.slice(i, end).includes("${"))) return null;
    out.push(src.slice(i + 1, end));
    i = end + 1;
    space();
    if (src[i] === ",") i++;
    else if (src[i] !== "]") return null;
  }
}

// A shell's check that the program is there, as a statement of its own, never one whose answer is kept.
// A NUL marks a line starting before the 64 characters we read.
function presenceCheck(text, at) {
  const cut = text.slice(Math.max(0, at - 64), at), nl = cut.lastIndexOf("\n");
  const before = nl >= 0 || at <= 64 ? cut.slice(nl + 1) : `\0${cut}`;
  return /(?:^|[;&|!]|\b(?:if|elif|while|until|then|do|else))\s*(?:command\s+-v|which|type|hash)\s+$/u.test(before);
}

// A command runs to the next separator that is no redirection. Keep a quote that opens its string so the
// quotes are read in pairs. A command running past the limit fails as unreadable. In a message, look only
// for a fetch it names within 1024 characters.
function commandAt(text, match, literal) {
  const at = atCommand(text, match.index), size = at ? 16384 : 1024;
  const rest = text.slice(match.index, match.index + size);
  const command = (literal ? /^[^\n]*/u : /^(?:[^\n;|&]|&(?=>)|(?<=[<>])&)*/u).exec(rest)[0];
  const complete = command.length < rest.length || match.index + rest.length === text.length;
  const prev = text[match.index - 1] ?? "", opener = prev && "'\"`".includes(prev) ? prev : "";
  const line = complete || !at ? opener + command : `${match[1].toLowerCase()} install a-command-too-long-to-read`;
  return Object.assign(new String(line), { atCommand: at });
}

function unreadable(program, reason) {
  return `${program} ${program === "npm" ? "install " : ""}${reason}`;
}

// An array of literal strings is read as its words. With other arguments, we can still rule out a fetch
// for some npm commands (npm view with a variable, for instance).
function arrayCommand(program, args) {
  const literal = literalArray(args);
  if (literal) return Object.assign(new String([program, ...literal.map(whole)].join(" ")), { literal: true });
  const first = /^\[\s*(?:'([^']*)'|"([^"]*)"|`([^`$]*)`)/u.exec(args), command = first && (first[1] ?? first[2] ?? first[3]);
  if (program === "npm" && NO_FETCH.has(command) && !CONFIG.has(command) && !/^(audit|cache|diff|publish)$/u.test(command)) return null;
  return unreadable(program, "its-arguments-not-written-out");
}

// A parameter declares a name. A call can pass that name to a runner, whatever
// the callee is called. Exempt only a direct use of a visible, inert definition.
// At file scope a const arrow cannot be rebound. For a mutable declaration require
// no earlier statements, immediate use and no other references (including a hoisted definition).
function inert(list, open, end, uses, constants) {
  const args = list.slice(open + 1, end);
  if (!args.every((t, k) => k % 2 ? isP(t, ",") : isId(t))) return;
  if (isP(list[end + 1], "=>")) {
    const equal = isId(list[open - 1], "async") ? open - 2 : open - 1;
    const name = list[equal - 1], result = list[end + 2];
    if (isId(list[equal - 2], "const") && isId(name) && isP(list[equal], "=")
      && isId(result) && args.some(t => isId(t, result.v)) && isP(list[end + 3], ";")) constants.add(name.v);
  } else if (immediate(list, open, end, uses)) constants.add(list[open - 1].v);
}

function immediate(list, open, end, uses) {
  const name = list[open - 1];
  if (open !== 2 || !isId(list[0], "function") || !isId(name) || uses.get(name.v) !== 2) return false;
  return isP(list[end + 2], "}") && isId(list[end + 3], name.v) && isP(list[end + 4], "(");
}

function parameters(list, open, end) {
  if (isP(list[end + 1], "=>")) return true;
  const keyword = isId(list[open - 1], "function") ? open - 1 : open - 2;
  return isId(list[keyword], "function") && !isP(list[keyword - 1], ".") && isP(list[end + 1], "{");
}

function usesOf(list) {
  const uses = new Map();
  for (const t of list) if (isId(t)) uses.set(t.v, (uses.get(t.v) ?? 0) + 1);
  return uses;
}

const matching = new Map([[")", "("], ["]", "["], ["}", "{"]]);
const closing = t => t.t === "punct" && matching.get(t.v);

// Check complete bracket pairs before granting any exemption. A lost or excessive
// input keeps the text scan. Only exact identifier positions count, never strings.
function listIdentifiers(text) {
  if (text.length > LARGEST.javascript) return new Map();
  const list = tokens(text), result = new Map();
  if (list.lost || list.some(t => isP(t, "\\"))) return result;
  const uses = usesOf(list), constants = new Set(), stack = [];
  for (const [i, t] of list.entries()) {
    if (isP(t, "(") || isP(t, "[") || isP(t, "{")) stack.push({ open: i, names: [] });
    else if (closing(t)) {
      const frame = stack.pop();
      if (!frame || !isP(list[frame.open], closing(t))) return new Map();
      if (t.v === ")") classify(list, frame, i, !stack.length, uses, constants, result);
    } else if (isId(t) && /^(npm|npx)$/u.test(t.v)) stack.at(-1)?.names.push(i);
  }
  return stack.length ? new Map() : result;
}

function directCall(list, open, end, constants) {
  if (list[end + 1] && !isP(list[end + 1], ";")) return false;
  const caller = list[open - 1], before = list[open - 2];
  return isId(caller) && constants.has(caller.v) && (isP(before, ";") || isP(before, "}"));
}

function classify(list, { open, names }, end, top, uses, constants, result) {
  const declaration = parameters(list, open, end);
  if (declaration && top) inert(list, open, end, uses, constants);
  const direct = top && directCall(list, open, end, constants);
  for (const i of names) {
    if (i !== open + 1 && !isP(list[i - 1], ",")) continue;
    if (i !== end - 1 && !isP(list[i + 1], ",")) continue;
    if (declaration || direct) result.set(list[i].at, "data");
    else if (i === open + 1 && isP(list[i + 1], ",") && list[i + 2]?.t !== "str" && !isP(list[i + 2], "[")) result.set(list[i].at, "unknown");
  }
}

/**
 * The command lines in a text: each npx or npm and what follows it on its line, and each written as an array. A line
 * continued on the next (a shell's "\\" at its end, or a YAML folded block, "key: >") is read as one.
 */
export function commands(text, code = false, literal = false) {
  const out = [];
  const joined = folded(text.replace(/\\\r?\n/gu, " "));
  let identifiers;
  // Each npx or npm, nested ones too, as in npx -c 'npm install ...', starts a line of its own.
  for (const m of joined.matchAll(/\b(?=(npx|npm)(\.cmd)?\b(?!['"`]\s*,))/giu)) {
    if (!code && presenceCheck(joined, m.index)) continue;
    const kind = code && (identifiers ??= listIdentifiers(joined)).get(m.index);
    if (kind === "data") continue;
    const line = commandAt(joined, m, literal);
    if (kind === "unknown") line.possibleProgram = true;
    out.push(line);
  }
  // In code, a string naming the program alone may store it for later use. In a workflow or config,
  // "npm" may just name an ecosystem or cache, so look for a shell assignment instead.
  const variable = code ? /['"`](?:[^'"`\s]*[/\\])?(npx|npm)(?:\.cmd)?['"`](?!\s*,)/giu
    : /^[^\S\n\r\u2028\u2029]*(?:(?:export|local|readonly|declare|typeset)(?:\s+-\w+)*\s+)?\w+=["']?(?:\S*\/)?(npx|npm)(?:\.cmd)?["']?\s*$/gimu;
  for (const m of joined.matchAll(variable)) {
    out.push(unreadable(code ? m[1] : m[1].toLowerCase(), "a-program-held-in-a-variable"));
  }
  for (const m of joined.matchAll(/['"`](?:[^'"`\s]*[/\\])?(npx|npm)(?:\.cmd)?['"`]\s*,\s*(\[[^\]]*\]?|[^\s)]*)/giu)) {
    const line = arrayCommand(m[1], m[2]);
    if (line !== null) out.push(line);
  }
  return out;
}

/**
 * The commands in a JSON value, one line each: every string in it (package.json's "scripts" and tools' hooks, a hook's
 * "command", a task's, a container's set-up) but those under a key of prose (an "about", a "description", a "how"),
 * which may name a command without running it. In each object, the strings and lists under keys that hold a command
 * (a task's "command" and "args", a launch's "runtimeExecutable" and "runtimeArgs") are read as one line, so a program
 * meets its arguments.
 */
const COMMAND = /command|cmd|script|exec|args|^run$/iu;
const PROSE = /^(\$?comment|about|description|summary|how|used|why|notes?|help|message|text|title|label|keywords|author|contributors|maintainers|homepage|repository|bugs|funding|licen[cs]e|url)$/iu;
// (each list joined a value at a time, never spread into one call, which a long list would overflow; the caller bounds
// how deep a value nests, as the scan does with tooDeep, in guards.mjs)
const add = (to, list) => { for (const x of list) to.push(x); };
const strings = (v) => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(strings) : []);
export function commandLines(v) {
  if (!v || typeof v !== "object") return typeof v === "string" ? [v] : [];
  const programs = [], args = [], out = [], keyed = !Array.isArray(v);
  for (const [k, x] of Object.entries(v)) {
    if (keyed && PROSE.test(k)) continue;
    const command = keyed && COMMAND.test(k);
    if (command && typeof x === "string") programs.push(x);
    else if (command && Array.isArray(x) && x.every((y) => typeof y === "string")) add(args, x);
    else if (command) add(out, strings(x)); // (package.json's "scripts": every one, a "help" too)
    else add(out, commandLines(x));
  }
  return withArguments(programs, args, out);
}

// (one program with its arguments, as a task or a launch writes them; several, each its own line, as scripts are,
// each with any arguments beside them)
function withArguments(programs, args, out) {
  // (a line built from an argument list is literal: no shell reads it, so "#" or ">" there is an argument)
  const line = (words) => (args.length ? Object.assign(new String(words.join(" ")), { literal: true }) : words.join(" "));
  // (an argument holding spaces is kept whole for the list's program, and also read as a command line of its own,
  // since a list may hand a shell one: ["bash", "-c", "npx -y x"])
  const listed = args.map(whole), lines = args.filter((a) => /\s/u.test(a));
  if (programs.length === 1) return [line([programs[0], ...listed]), ...lines, ...out];
  return [...programs.map((p) => line([p, ...listed])), ...(args.length ? [line(listed)] : []), ...lines, ...out];
}
