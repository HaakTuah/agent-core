// The skills a project's files hold for its agents (#1888): each folder holding a SKILL.md in each tool's skills folder
// at the root (agent-tools-entries.mjs, SKILL_FOLDERS), and what a skill there may have a tool run or fetch, as each
// tool's documentation says a skill declares it, read in every folder, since which tool reads which folder moves:
// - its SKILL.md's frontmatter (Claude Code's hooks, a subagent's tool servers, the tools it lets run without asking, in
//   the shared format too) and a body that runs a command where it is invoked (agent-tools-read.mjs);
// - Codex's `agents/openai.yaml` (or `.yml`, which its page does not name, held all the same), whose "dependencies" name the tool servers the skill asks for (its page on skills,
//   learn.chatgpt.com, read on 1 December 2026): held whole as a setting no starter kit writes, unless it is a plain
//   mapping of "interface" and "policy" alone, which only show the skill and say when it is offered;
// - a `.claude-plugin` folder, by which Claude Code loads the skill's folder as a plug-in with its own agents, hooks and
//   tool servers (its page on skills, code.claude.com, read on 1 December 2026): all the folder holds, held whole as such
//   a setting, in any folder of skills, with a SKILL.md or none.
// Each name found in whatever case it stands, as a file system that ignores case gives it to the tool.
import { fold, skillKey, SKILL_FOLDERS } from "./agent-tools-entries.mjs";
import { addHook, NO_KIT, readFrontmatter, readShell, topKeys } from "./agent-tools-read.mjs";

// (what a Codex skill's agents/openai.yaml may hold at its top without naming anything to run or fetch)
const SHOWN = new Set(["interface", "policy"]);
// Into configured()'s `state`: each skill, as "skill <name>" (skillKey()), and what it declares. `read(file)` gives a file's
// text or null, `skills(folder)` the names in a folder of skills that hold a SKILL.md, `files(dir)` the names in a folder.
export function readSkills(state, read, skills, files) {
  for (const folder of SKILL_FOLDERS) {
    for (const name of skills(folder)) {
      const file = `${folder}/${name}/SKILL.md`,
        key = skillKey(folder, name),
        text = read(file);
      state.tools.set(key, file);
      state.add(key, key);
      readFrontmatter(state, file, text);
      readShell(state, file, text);
    }
    for (const name of files(folder)) {
      const dir = `${folder}/${name}`;
      for (const a of named(files, dir, "agents"))
        for (const y of named(files, `${dir}/${a}`, "openai.yaml", "openai.yml"))
          readOpenai(state, `${dir}/${a}/${y}`, read(`${dir}/${a}/${y}`));
      for (const p of named(files, dir, ".claude-plugin"))
        addHook(state, `${dir}/${p}`, {
          tool: "",
          event: `${dir} plug-in`,
          matcher: "",
          hook: held(read, files, dir),
          runs: true,
          text: "the agents, hooks and tool servers its folder loads",
          commands: [NO_KIT],
          setting: true,
        });
    }
  }
}
// The names in the folder `dir` that are one of `wants` in any case.
const named = (files, dir, ...wants) =>
  files(dir)
    .filter((n) => wants.includes(fold(n)))
    .sort();
// A Codex skill's agents/openai.yaml, held whole where it may name what the skill runs or fetches.
function readOpenai(state, file, text) {
  if (text === null) return;
  const { plain, keys } = topKeys(text);
  if (!plain || keys.some((k) => !SHOWN.has(k)))
    addHook(state, file, {
      tool: "",
      event: `${file} dependencies`,
      matcher: "",
      hook: text,
      runs: true,
      text: "the tools it asks for",
      commands: [NO_KIT],
      setting: true,
    });
}
// All a folder holds, at any depth, each file by its path and text and each other entry by its path, so one added, changed
// or taken out is seen however deep it stands: walked with a list of its own, not by calling itself, so no depth stops it.
// It ends: neither a commit's listing nor the working tree, whose links names() never enters, holds a folder in itself.
function held(read, files, dir) {
  const out = [],
    todo = [dir];
  while (todo.length) {
    const at = todo.pop();
    for (const n of files(at)) {
      const p = `${at}/${n}`,
        text = read(p);
      out.push([p, text]);
      if (text === null) todo.push(p);
    }
  }
  return out.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}
