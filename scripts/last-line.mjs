// The guards' two lines (floor/topics/weaknesses.md, "A guard says whether it is the last line of defence"; #2251):
// each script a hook of an agent tool runs, as its settings fetch it from main (.claude/settings.json,
// .codex/hooks.json, each file of .kiro/hooks/), says in its opening comment, on a line `Last line:`, `yes` or
// `no, behind it:` and what stands there, and on a line `Done:` what it must stop. Check the kit's guards separately
// (#2363): GitHub does not match commands to declarations. Reviewers judge their truth and other guards.
// Last line: yes.
// Done: reject an unreadable script named by a main fetch in these settings or either line missing from
// its opening, separately for each guard identified in a recognized kit command. Reject unsupported
// Node options when the fetched script is evaluated.
//
//   node scripts/last-line.mjs [root]      from the core's root, or the folder given
import fs from "node:fs";
import path from "node:path";
import { kiroCommands } from "./agent-tools-kiro.mjs";
import { hookCommands, object } from "./agent-tools-read.mjs";
import { parseBounded } from "./guards.mjs";
import { fetchedBy } from "./hook-source.mjs";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { ownText } from "./own-read.mjs";
import { firstHook } from "./tool-hooks.mjs";

// The settings whose hooks the agent tools run, from the root: Claude Code's and Codex's files, and Kiro's folder.
const SETTINGS = [".claude/settings.json", ".codex/hooks.json"], KIRO = ".kiro/hooks";
// (the path a hook's command has git show from main, in any of the kit's forms: hook-source.mjs's FETCHED)
const FETCHED = /refs\/remotes\/origin\/main:([\w-][\w.-]*(?:\/[\w-][\w.-]*)*)/gu;
// (a guard's two lines, each anywhere in a line of the opening comment)
export const LAST = /Last line: (?:yes\b|no, behind it: \S)/u, DONE = /Done: \S/u;

// The settings files to look for at `root`.
function settingsAt(root) {
  let kiro = [];
  try { kiro = fs.readdirSync(path.join(root, KIRO)).filter(f => f.endsWith(".json")).sort().map(f => `${KIRO}/${f}`); } catch { kiro = []; }
  return [...SETTINGS, ...kiro];
}

// After -e, these Node warning switches take no value. Other options might consume a guard name.
// A separator ends the options, as does the first positional argument.
function evaluatedArgs(args) {
  let i = 0;
  while (args[i] === "--no-warnings" || args[i] === "--trace-warnings") i++;
  if (args[i] === "--") return args.slice(i + 1);
  return args[i]?.startsWith("-") ? null : args.slice(i);
}

// Only after fetchedBy has matched the whole kit command. In bash its arguments follow the last double
// quote (bash -c takes a name first). In node, including on Windows, they follow the temporary file.
function argsOf(command) {
  if (command.startsWith("bash ")) {
    const args = command.slice(command.lastIndexOf('"') + 1, -1).trim().split(" ");
    if (command.includes('node --input-type=module -e "$f"')) return evaluatedArgs(args);
    return command.includes('bash -c "$f"') ? args.slice(1) : args;
  }
  const words = /\[p\.join\(d,'[\w.-]+'\)([^[\]]*)\]/u.exec(command)?.[1] ?? "";
  return [...words.matchAll(/'([\w.-]+)'/gu)].map(m => m[1]);
}

function* commandsOf(file, hooks) {
  const list = value => Array.isArray(value) ? value : [];
  if (file.startsWith(KIRO + "/")) {
    for (const hook of list(hooks)) yield* kiroCommands(hook).commands;
    return;
  }
  for (const groups of Object.values(object(hooks) ? hooks : {})) {
    for (const group of list(groups)) {
      for (const hook of list(group?.hooks)) yield* hookCommands(hook).commands;
    }
  }
}

function callsAt(root) {
  const found = new Map();
  function modes(script) {
    if (!found.has(script)) found.set(script, new Set());
    return found.get(script);
  }
  for (const file of settingsAt(root)) {
    const text = ownText(path.join(root, file), { root });
    if (text === null) continue;
    // Keep the path check even for settings or commands outside the kit's forms.
    for (const m of text.matchAll(FETCHED)) modes(m[1]);
    let settings;
    try { settings = parseBounded(text); } catch { continue; }
    for (const command of commandsOf(file, settings?.hooks)) {
      if (typeof command !== "string") continue;
      const script = fetchedBy(command);
      if (!script) continue;
      const args = argsOf(command);
      if (args === null) { modes(script).add(null); continue; }
      const selected = path.basename(script) === "tool-hooks.mjs" ? firstHook(args) : undefined;
      modes(script).add(selected ?? args[0] ?? "");
    }
  }
  return found;
}

// Each script the hooks at `root` fetch from main, once, in the order first named.
export function hookScripts(root) {
  return [...callsAt(root).keys()];
}

// A script's opening comment: its lines from the top while each is a comment (`//` or `#`, a `#!` among them) or blank.
export const openingOf = text => {
  const lines = [];
  for (const line of text.split("\n")) { if (!/^\s*(?:\/\/|#|$)/u.test(line)) break; lines.push(line); }
  return lines.join("\n");
};

// A name per guard, independent of which declarations we find. Only work-saved's stop blocks,
// merge-report defaults to stop, and tool-hooks checks allowed calls inside commit.
function guardsOf(file, modes) {
  const names = new Set(modes);
  if (file === "work-saved.sh") { names.delete("start"); names.delete("compact"); }
  if (file === "merge-report.mjs") {
    // A literal -- reaching the script leaves its default guard in effect.
    for (const mode of ["", "--"]) if (names.delete(mode)) names.add("stop");
  }
  if (file === "tool-hooks.mjs") {
    if (modes.has("commit")) names.add("allowed calls");
    if (modes.has("stop")) names.add("commit"); // Both call madeAll, but only commit checks allowed calls.
  }
  return names;
}

// Join wrapped lines only inside one declaration. The kit uses named bullets in tool-hooks
// and describes merge-report's two guards in prose, stop first and commit second.
function declarations(script, modes, opening) {
  const file = path.basename(script), names = guardsOf(file, modes), named = new Map();
  if (!names.size || (names.size === 1 && names.has(""))) return [["", opening]];
  const text = opening.replaceAll("\r\n", "\n").replace(/^[ \t]*(?:\/\/|#) ?/gmu, "");
  for (const block of text.split(/\n(?=- |Its (?:second )?guard\b|\n)/u)) {
    let name = /^- ([\w.-]+|allowed calls)(?: \(\w+\))?\.(?: |$)/u.exec(block)?.[1];
    if (file === "merge-report.mjs" && block.startsWith("Its second guard,")) name = "commit";
    if ((file === "merge-report.mjs" || file === "work-saved.sh") && block.startsWith("Its guard ")) name = "stop";
    if (name) named.set(name, block.replace(/\n[ \t]*/gu, " "));
  }
  // Keep the whole-opening check for scripts without the kit's named declarations.
  if (file !== "tool-hooks.mjs" && file !== "merge-report.mjs" && !named.size) return [["", opening]];
  return [...names].map(name => [name, named.get(name) ?? ""]);
}

const FORMS = [
  { form: LAST, line: "`Last line: yes` or `Last line: no, behind it: <what stops the same harm>`" },
  { form: DONE, line: "`Done: <what it must stop>`" },
];

// The failures at `root`, each a line with its mend.
export function failures(root) {
  const out = [];
  for (const [script, modes] of callsAt(root)) {
    if (modes.delete(null)) out.push(own`FAIL: ${script} is evaluated with an unsupported Node option, so its guard is unknown. Mend: use the kit's command without extra Node options and put -- before any script arguments`);
    const text = ownText(path.join(root, script), { root });
    if (text === null) { out.push(own`FAIL: ${script}, which a hook of an agent tool runs, is not there to read. Mend: add it, or take the hook out of its settings`); continue; }
    for (const [name, declaration] of declarations(script, modes, openingOf(text))) {
      const subject = name ? `${script} (${name})` : script;
      for (const { form, line } of FORMS) {
        if (!form.test(declaration)) out.push(own`FAIL: ${subject} lacks ${line} in its opening comment. Mend: add the line for this guard as floor/topics/weaknesses.md, "A guard says whether it is the last line of defence", asks`);
      }
    }
  }
  return out;
}

if (guard(import.meta.url)) {
  const root = path.resolve(process.argv[2] ?? ".");
  const scripts = hookScripts(root), failed = failures(root);
  console.log(`${scripts.length} script(s) the agent tools' hooks run read for a guard's two lines: ${scripts.join(", ") || "none"}`);
  if (failed.length) { console.error(failed.join("\n")); process.exitCode = 1; }
}
