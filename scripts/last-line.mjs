// The guards' two lines (floor/topics/weaknesses.md, "A guard says whether it is the last line of defence"; #2251):
// each script a hook of an agent tool runs, as its settings fetch it from main (.claude/settings.json,
// .codex/hooks.json, each file of .kiro/hooks/), says in its opening comment, on a line `Last line:`, `yes` or
// `no, behind it:` and what stands there, and on a line `Done:` what it must stop. Check the kit's guards separately
// (#2363): GitHub does not match commands to declarations. Reviewers judge their truth and other guards.
//
//   node scripts/last-line.mjs [root]      from the core's root, or the folder given
import fs from "node:fs";
import path from "node:path";
import { parseBounded } from "./guards.mjs";
import { fetchedBy } from "./hook-source.mjs";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { ownText } from "./own-read.mjs";

// The settings whose hooks the agent tools run, from the root: Claude Code's and Codex's files, and Kiro's folder.
const SETTINGS = [".claude/settings.json", ".codex/hooks.json"], KIRO = ".kiro/hooks";
// Command fields of agent-tools-read.mjs and agent-tools-kiro.mjs in these JSON settings.
const COMMANDS = new Set(["command", "commandWindows", "command_windows", "confirmCommand", "run"]);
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

// Only after fetchedBy has matched the whole kit command. In bash its arguments follow the last double
// quote (bash -c takes a name first). In node, including on Windows, they follow the temporary file.
function modeOf(command) {
  if (command.startsWith("bash ")) {
    const args = command.slice(command.lastIndexOf('"') + 1, -1).trim().split(" ");
    return args[command.includes('bash -c "$f"') ? 1 : 0] ?? "";
  }
  return /p\.join\(d,'[\w.-]+'\),'([\w.-]+)'/u.exec(command)?.[1] ?? "";
}

function callsAt(root) {
  const found = new Map();
  function modes(script) {
    if (!found.has(script)) found.set(script, new Set());
    return found.get(script);
  }
  function visit(value) {
    if (!value || typeof value !== "object") return;
    for (const [key, item] of Object.entries(value)) {
      if (typeof item === "string" && COMMANDS.has(key)) {
        const script = fetchedBy(item);
        if (script) modes(script).add(modeOf(item));
      } else visit(item);
    }
  }
  for (const file of settingsAt(root)) {
    const text = ownText(path.join(root, file), { root });
    if (text === null) continue;
    // Keep the path check even for settings or commands outside the kit's forms.
    for (const m of text.matchAll(FETCHED)) modes(m[1]);
    let settings;
    try { settings = parseBounded(text); } catch { continue; }
    visit(settings?.hooks ?? settings?.then);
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
  if (file === "merge-report.mjs" && names.delete("")) names.add("stop");
  if (file === "tool-hooks.mjs" && names.has("commit")) names.add("allowed calls");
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
