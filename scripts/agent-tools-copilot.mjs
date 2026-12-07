// What GitHub Copilot configures in the project (#2237): its hooks, in each JSON file directly under `.github/hooks` and
// in the "hooks" of `.github/copilot/settings.json` (and, where committed, `.github/copilot/settings.local.json`), and its
// tool servers in `.github/mcp.json`, each named with "Copilot" first.
import { addHook, addServers, SERVERS, NO_COMMAND, flagShape } from "./agent-tools-read.mjs";
import { readEnv, shellWords } from "./agent-tools-codex.mjs";

// From its documentation's source (docs.github.com, its pages "GitHub Copilot hooks reference" and "Adding MCP servers
// for GitHub Copilot CLI", read from the github/docs repository on 7 December 2026, the site itself out of reach here):
// a hook file is { "version": 1, "hooks": { "<event>": [ <hook> ] } }, the settings' "hooks" the same object; a hook is
// { "type", "matcher", "bash", "powershell", "command", "exec", "args", "cwd", "env", "timeoutSec" }, its type "command"
// where none is given, or "http" ("url") or "prompt" ("prompt"), which run no command, named "Copilot <event>
// <matcher>: <command>"; .github/mcp.json's servers stand under "mcpServers" or, where it has none, at its top, as
// "Copilot <name>". Cross-tool files it reads too, `.claude/settings.json` and `.mcp.json`, are read as Claude Code's.
export function readCopilot(state, { json, files }) {
  for (const name of files(".github/hooks").filter(n => n.endsWith(".json")).sort()) readHooks(state, `.github/hooks/${name}`, json(`.github/hooks/${name}`));
  for (const file of [".github/copilot/settings.json", ".github/copilot/settings.local.json"]) readHooks(state, file, json(file));
  const mcp = json(".github/mcp.json");
  addServers(state, ".github/mcp.json", state.entries(".github/mcp.json", "mcpServers", mcp && Object.hasOwn(mcp, "mcpServers") ? mcp.mcpServers : mcp, SERVERS), "Copilot ");
}
const given = v => v !== undefined && v !== null, object = v => v && typeof v === "object" && !Array.isArray(v);
const wrong = (state, file, what, form, value) => flagShape(state, file, what, form, value, "write it as one, as Copilot reads it");
// The hooks of one file, a part in a shape Copilot does not take refused with its own value, never passed over.
function readHooks(state, file, config) {
  const all = state.entries(file, "hooks", config?.hooks, "each event to its hooks");
  for (const [event, hooks] of Object.entries(all)) {
    if (given(hooks) && !Array.isArray(hooks)) wrong(state, file, `"hooks.${event}"`, "a JSON list, of the event's hooks", hooks);
    (Array.isArray(hooks) ? hooks : []).forEach((hook, i) => readHook(state, file, event, hook, `hooks.${event}[${i}]`));
  }
}
const SHELLS = ["bash", "command", "powershell"];
// One hook: a command hook by each command it may run, each held to the starter kit's form (readSource()), the words
// given to "exec" as the one command a shell would run them as, and the variables its "env" sets held as Codex's are
// (readEnv()); a hook of another type by the whole hook (NO_COMMAND).
function readHook(state, file, event, hook, at) {
  if (!object(hook)) return void wrong(state, file, `"${at}"`, "a JSON object, of the hook's settings", hook);
  readEnv(state, file, `${at}.env`, hook.env);
  const commands = commandsOf(state, file, hook, at);
  const runs = (hook.type ?? "command") === "command" && commands.length > 0;
  const matcher = typeof hook.matcher === "string" && hook.matcher ? hook.matcher : "";
  const text = runs ? `${commands[0]}${commands.length > 1 ? ` (also: ${commands.slice(1).join("; ")})` : ""}` : JSON.stringify(hook);
  addHook(state, file, { tool: "Copilot", event, matcher, given: hook.matcher, hook, runs, text, commands: runs ? commands : [NO_COMMAND] });
}
// The commands one hook may run, its shells' and its "exec" with its "args", each in a shape Copilot does not take
// refused.
function commandsOf(state, file, hook, at) {
  for (const k of [...SHELLS, "exec"]) if (given(hook[k]) && typeof hook[k] !== "string") wrong(state, file, `the "${k}" of "${at}"`, "a text, the command it runs", hook[k]);
  const args = Array.isArray(hook.args) && hook.args.every(a => typeof a === "string") ? hook.args : [];
  if (given(hook.args) && args !== hook.args) wrong(state, file, `the "args" of "${at}"`, "a JSON list of texts", hook.args);
  return [...SHELLS.map(k => hook[k]), typeof hook.exec === "string" ? shellWords([hook.exec, ...args]) : null].filter(c => typeof c === "string");
}
