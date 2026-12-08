// The core's part of a project builder's start (#2265, point 1; #1909): what a Claude Code session in a project is given
// of the core's before its first step. It counts the core's files that the project's AGENTS.md and CLAUDE.md import, as
// the kit's templates name them, and the list of the core's skills, a line each as Claude Code lists them ("- name:
// description"), for a project that takes every module. It also counts the line the core's start hook prints on a
// clean branch, with the quick check named by its slot's default. size.mjs holds the sum to its mark. It reads
// through the functions it is given, so it can count a revision from git as well as the working tree. Node's own
// modules only.
import { onNeed } from "./kit-skills.mjs";

export const TEMPLATES = ["setup/template/AGENTS.md.tmpl", "setup/template/CLAUDE.md.tmpl"];
export const HOOK = "scripts/work-saved.sh";

const bytes = text => Buffer.byteLength(String(text).replace(/\r\n/gu, "\n"));

// The line the start hook prints on a clean branch, from its text: its echo of the quick check, with the slot's
// default in place of the command a manifest names. "" where the hook holds no such line.
export function hookLine(text) {
  const said = /^\s*echo "(Before your first change, [^\n]*)"\r?$/mu.exec(String(text ?? ""));
  const slot = /^\s*\[ -n "\$quick" \] \|\| quick="([^"\n]*)"\r?$/mu.exec(String(text ?? ""));
  if (!said) return "";
  return `${said[1].replaceAll("\\\"", "\"").replace("$quick", slot?.[1] ?? "")}\n`;
}

// The core's part of a project builder's start, at the core `read` and `list` give (`read(file)` a file's text, null
// where none stands; `list(folder)` the Markdown files of a folder by their paths), as { files, imports, skills, hook,
// total } in bytes. Null where a template, or a file one imports, is not there.
export function projectStart(read, list) {
  const templates = TEMPLATES.map(read);
  if (templates.some(t => t === null)) return null;
  const files = [...new Set(templates.flatMap(t => [...t.matchAll(/^@core\/(\S+?)\r?$/gmu)].map(m => m[1])))];
  const texts = files.map(read);
  if (texts.some(t => t === null)) return null;
  const imports = texts.reduce((sum, t) => sum + bytes(t), 0);
  const skills = onNeed(list, f => read(f) ?? "", new Set(), () => {}).reduce((sum, m) => sum + bytes(`- ${m.name}: ${m.description}\n`), 0);
  const hook = bytes(hookLine(read(HOOK)));
  return { files, imports, skills, hook, total: imports + skills + hook };
}
