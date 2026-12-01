// Whether a hook of the core's Claude Code plugin (.claude-plugin/plugin.json; #1116, point 2) steps aside: it does
// where the project's own .claude/settings.json, as Claude Code loads it from the working tree, registers under the
// same event, in a group whose matcher is the plugin hook's own or matches every call, a command hook that runs the
// same script of the core's with the same last argument, as the starter kit writes them, so a project that takes the
// core runs each once. A mention of the script anywhere else in the file (a permission, a hook of another event or of
// another matcher, the edit hook's line where the commit hook's is asked) is none, and the plugin's hook runs: a
// matcher that only overlaps the plugin's runs a check twice, never none. Exits 0 to step aside, 1 for the plugin's
// hook to run, and prints nothing; it reads no input, so the hook that runs after it gets the tool's. The file is read
// through the one reader, so one that leads out of the project, or is no regular file, is none. Node's own modules and
// own-read.mjs and started.mjs beside it.
//   node scripts/plugin-aside.mjs <event> <matcher, * where the plugin's hook has none> <script> [<argument>]
import path from "node:path";
import { ownText } from "./own-read.mjs";
import { started } from "./started.mjs";

// (a matcher Claude Code reads as every call)
const everyCall = m => m === undefined || m === "" || m === "*";

// Whether settings (the parsed file) run `script` (a file name under scripts/) at `event`, in a group matched as
// `matcher` is or on every call, its command's last word `arg` where one is given.
export function runs(settings, event, matcher, script, arg = "") {
  const groups = settings?.hooks?.[event];
  if (!Array.isArray(groups) || typeof script !== "string" || !script) return false;
  const named = new RegExp(`(?:^|[\\s'"/:])scripts/${script.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?=[\\s'"]|$)`, "u");
  return groups.some(g => (everyCall(g?.matcher) || g.matcher === matcher) && Array.isArray(g?.hooks) && g.hooks.some(h => {
    if (h?.type !== "command" || typeof h.command !== "string" || !named.test(h.command)) return false;
    return !arg || h.command.replace(/['"\s]+$/u, "").split(/\s+/u).at(-1) === arg;
  }));
}

if (started(import.meta.url)) {
  const [event, matcher, script, arg] = process.argv.slice(2);
  const project = process.env.CLAUDE_PROJECT_DIR || ".";
  let settings = null;
  try { settings = JSON.parse(ownText(path.join(project, ".claude", "settings.json"), { root: project }) ?? "null"); } catch {}
  process.exitCode = event && matcher && runs(settings, event, matcher, script, arg) ? 0 : 1;
}
