// The guards' two lines (floor/topics/weaknesses.md, "A guard says whether it is the last line of defence"; #2251):
// each script a hook of an agent tool runs, as its settings fetch it from main (.claude/settings.json,
// .codex/hooks.json, each file of .kiro/hooks/), says in its opening comment, on a line `Last line:`, `yes` or
// `no, behind it:` and what stands there, and on a line `Done:` what it must stop. It fails a script that lacks either,
// and one a hook names that is not there; any other guard is read by its reviewers. It reads only and exits 0, save
// where it fails. Node's own modules.
//
//   node scripts/last-line.mjs [root]      from the core's root, or the folder given
import fs from "node:fs";
import path from "node:path";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { ownText } from "./own-read.mjs";

// The settings whose hooks the agent tools run, from the root: Claude Code's and Codex's files, and Kiro's folder.
const SETTINGS = [".claude/settings.json", ".codex/hooks.json"], KIRO = ".kiro/hooks";
// (the path a hook's command has git show from main, in any of the kit's forms: hook-source.mjs's FETCHED)
const FETCHED = /refs\/remotes\/origin\/main:([\w-][\w.-]*(?:\/[\w-][\w.-]*)*)/gu;
// (a guard's two lines, each anywhere in a line of the opening comment)
export const LAST = /Last line: (?:yes\b|no, behind it: \S)/u, DONE = /Done: \S/u;

// The settings files at `root` that stand.
function settingsAt(root) {
  let kiro = [];
  try { kiro = fs.readdirSync(path.join(root, KIRO)).filter(f => f.endsWith(".json")).sort().map(f => `${KIRO}/${f}`); } catch { kiro = []; }
  return [...SETTINGS, ...kiro].filter(f => ownText(path.join(root, f), { root }) !== null);
}

// Each script the hooks at `root` fetch from main, once, in the order first named.
export function hookScripts(root) {
  const found = new Set();
  for (const f of settingsAt(root)) for (const m of ownText(path.join(root, f), { root }).matchAll(FETCHED)) found.add(m[1]);
  return [...found];
}

// A script's opening comment: its lines from the top while each is a comment (`//` or `#`, a `#!` among them) or blank.
export const openingOf = text => {
  const lines = [];
  for (const line of text.split("\n")) { if (!/^\s*(?:\/\/|#|$)/u.test(line)) break; lines.push(line); }
  return lines.join("\n");
};

// The failures at `root`, each a line with its mend.
export function failures(root) {
  const out = [];
  for (const script of hookScripts(root)) {
    const text = ownText(path.join(root, script), { root });
    if (text === null) { out.push(own`FAIL: ${script}, which a hook of an agent tool runs, is not there to read. Mend: add it, or take the hook out of its settings`); continue; }
    const opening = openingOf(text);
    for (const { form, line } of [{ form: LAST, line: "`Last line: yes` or `Last line: no, behind it: <what stops the same harm>`" }, { form: DONE, line: "`Done: <what it must stop>`" }]) {
      if (!form.test(opening)) out.push(own`FAIL: ${script}, which a hook of an agent tool runs, says in its opening comment no ${line}. Mend: add the line for each guard it holds, as floor/topics/weaknesses.md, "A guard says whether it is the last line of defence", asks`);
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
