// Whether a hook of the core's Claude Code plugin (.claude-plugin/plugin.json; #1116, point 2) steps aside: it does
// where the project's own .claude/settings.json, as Claude Code loads it from the working tree, registers under the
// same event a command hook that runs the same script of the core's with the same last argument, as the starter kit
// writes them, so a project that takes the core runs each once. A mention of the script anywhere else in the file (a
// permission, a hook of another event, the edit hook's line where the commit hook's is asked) is none, and the
// plugin's hook runs. Exits 0 to step aside, 1 for the plugin's hook to run, and prints nothing; it reads no input, so
// the hook that runs after it gets the tool's. Node's own modules.
//   node scripts/plugin-aside.mjs <event> <script> [<argument>]
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Whether settings (the parsed file) run `script` (a file name under scripts/) at `event`, its command's last word
// `arg` where one is given.
export function runs(settings, event, script, arg = "") {
  const groups = settings?.hooks?.[event];
  if (!Array.isArray(groups)) return false;
  const named = new RegExp(`(?:^|[\\s'"/:])scripts/${script.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?=[\\s'"]|$)`, "u");
  return groups.some(g => Array.isArray(g?.hooks) && g.hooks.some(h => {
    if (h?.type !== "command" || typeof h.command !== "string" || !named.test(h.command)) return false;
    return !arg || h.command.replace(/['"\s]+$/u, "").split(/\s+/u).at(-1) === arg;
  }));
}

const direct = () => { try { return [process.argv[1], fs.realpathSync(process.argv[1])].some(p => import.meta.url === pathToFileURL(p).href); } catch { return false; } };
if (direct()) {
  const [event, script, arg] = process.argv.slice(2);
  let settings = null;
  try { settings = JSON.parse(fs.readFileSync(path.join(process.env.CLAUDE_PROJECT_DIR || ".", ".claude", "settings.json"), "utf8")); } catch {}
  process.exitCode = event && script && runs(settings, event, script, arg) ? 0 : 1;
}
