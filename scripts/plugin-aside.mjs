// Whether a hook of the core's Claude Code plugin (.claude-plugin/plugin.json; #1116, point 2) steps aside: it does
// where the project's own .claude/settings.json, both as Claude Code loads it from the working tree and as main holds
// it (the copy fetched last), registers under the same event, in a group whose matcher is the plugin hook's own or matches every call, a command hook that runs the
// same script of the core's with the same last argument, as the starter kit writes them, the very same command in both,
// so a project that takes the core runs each once. A mention of the script anywhere else in the file (a permission, a hook of another event or of
// another matcher, the edit hook's line where the commit hook's is asked) is none, and the plugin's hook runs: a
// matcher that only overlaps the plugin's runs a check twice, never none. Exits 0 to step aside, 1 for the plugin's
// hook to run, and prints nothing; it reads no input, so the hook that runs after it gets the tool's. With --run (the
// edit and commit hooks, #2616) it runs the hook itself where it does not step aside, handing it the tool's input and
// environment as the tool gave them, and exits as the hook does, printing what the hook prints. The working tree's
// file is read through the one reader, so one that leads out of the project, or is no regular file, is none. Main's is
// asked too, since the working tree is unreviewed: a session could write the entry there, or a hook that does nothing
// but name the script, and the kit's hooks it names run only from main, once a session restarts; so a check runs twice
// at worst, never none, save in a session started before its working tree took main's hooks (a checkout, a rebase):
// Claude Code runs the set it loaded at its start, so neither runs there until it restarts, as in a project without
// the plugin. Deciding from the session's start instead would need a record kept across the hooks for that case alone.
// Node's own modules and started.mjs beside it, and, as it decides, git-entry.mjs, own-read.mjs and revision.mjs.
//   node scripts/plugin-aside.mjs <event> <matcher, * where the plugin's hook has none> <script> [<argument> [--run]]
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { started } from "./started.mjs";

// (the environment as the tool gave it, taken before the modules that decide are loaded, since git-entry.mjs guards the
// process's own as it loads, for the hook --run hands it to)
const toolEnv = { ...process.env };

// (a matcher Claude Code reads as every call)
const everyCall = m => m === undefined || m === "" || m === "*";
// (a command with the blanks and quotes at its end taken off, by a loop: an anchored pattern backtracks on a long run of
// blanks, in time that grows as its square)
const trimEnd = c => { let end = c.length; while (end > 0 && /['"\s]/u.test(c[end - 1])) end--; return c.slice(0, end); };
// (a command's last argument: its last word, or, in the kit's node form of the edit and commit hooks (#2616), the last
// of the words it hands the script it runs, none where it hands none)
const lastArg = c => {
  const node = /\[p\.join\(d,'[\w.-]+'\)((?:,'[\w.-]+')*)\],\{stdio:/u.exec(c);
  return node ? (node[1].match(/[\w.-]+/gu) ?? [""]).at(-1) : trimEnd(c).split(/\s+/u).at(-1);
};

// The commands by which settings (the parsed file) run `script` (a file name under scripts/) at `event`, in a group
// matched as `matcher` is or on every call, each command's last word `arg` where one is given; none where they run it
// in no such group.
export function commands(settings, event, matcher, script, arg = "") {
  const groups = settings?.hooks?.[event];
  if (!Array.isArray(groups) || typeof script !== "string" || !script) return [];
  const named = new RegExp(`(?:^|[\\s'"/:])scripts/${script.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?=[\\s'"]|$)`, "u");
  return groups.filter(g => (everyCall(g?.matcher) || g.matcher === matcher) && Array.isArray(g?.hooks)).flatMap(g => g.hooks
    .filter(h => h?.type === "command" && typeof h.command === "string" && named.test(h.command)
      && (!arg || lastArg(h.command) === arg))
    .map(h => h.command));
}

// Whether the hook steps aside, as the file's head says: its modules loaded here, the process guarded first, so a fault
// in loading them is one in deciding.
async function aside(event, matcher, script, arg) {
  const { guardProcess } = await import("./revision.mjs");
  guardProcess();
  const [{ gitSync }, { ownText }] = await Promise.all([import("./git-entry.mjs"), import("./own-read.mjs")]);
  const project = process.env.CLAUDE_PROJECT_DIR || ".";
  const parsed = read => { try { return JSON.parse(read() ?? "null"); } catch { return null; } };
  const working = parsed(() => ownText(path.join(project, ".claude", "settings.json"), { root: project }));
  // (main's copy, by git through the one guarded entry, as the hooks' other calls are; none where main or the file is
  // missing, where the repository's own settings stop git, or where it is not yet fetched in a partial clone, since
  // fetching it would run the repository's own settings and wait on the network; none too where git runs past its
  // bound, so a slow git costs the plugin's hook a double run, never a hold on every step)
  const main = parsed(() => {
    const r = gitSync(["--no-optional-locks", "--no-replace-objects", "show", "refs/remotes/origin/main:.claude/settings.json"], { cwd: project, encoding: "utf8", maxBuffer: 16 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, GIT_NO_LAZY_FETCH: "1" }, timeout: 5000, killSignal: "SIGKILL" });
    return r.status === 0 ? r.stdout : null;
  });
  // (a command the working tree runs steps the hook aside only where main runs the very same one, so the hook Claude
  // Code loads is a reviewed one, never a working tree's that only names the script)
  const reviewed = new Set(commands(main, event, matcher, script, arg));
  return Boolean(event && matcher && commands(working, event, matcher, script, arg).some(c => reviewed.has(c)));
}

if (started(import.meta.url)) {
  const [event, matcher, script, arg, run] = process.argv.slice(2);
  if (run !== "--run") process.exitCode = await aside(event, matcher, script, arg) ? 0 : 1;
  else {
    // (the edit and commit hooks, #2616: where the hook does not step aside, it runs here, in this process's stead, its
    // HOOK_SECONDS this process's time up, so the time spent deciding counts in the hook's one budget, as the kit's form
    // counts its own; a fault in deciding, loading its modules among it, runs it too, never none; its environment the
    // tool's, not this process's, which the guard changed, so the hook reads the git settings the session's own
    // commands meet)
    let away = false;
    try { away = await aside(event, matcher, script, arg); } catch { away = false; }
    if (away) process.exitCode = 0;
    else {
      const hook = spawnSync(process.execPath, [fileURLToPath(new URL(path.basename(script), import.meta.url)),...(arg ? [arg] : [])], { stdio: "inherit", env: { ...toolEnv, HOOK_SECONDS: String(Math.floor(process.uptime())) } });
      process.exitCode = hook.status ?? 1;
    }
  }
}
