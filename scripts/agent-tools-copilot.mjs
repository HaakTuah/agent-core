// What GitHub Copilot configures in the project (#2237, #2250): its hooks, in each JSON file directly under
// `.github/hooks` and in the "hooks" of `.github/copilot/settings.json` (and, where committed,
// `.github/copilot/settings.local.json`), the plug-ins and marketplaces those settings name, and its tool servers in each
// `.mcp.json` and `.github/mcp.json` of the project, each named with "Copilot" first.
import { addHook, addServers, SERVERS, NO_COMMAND, NO_KIT, flagShape, given, object } from "./agent-tools-read.mjs";
import { readEnv, shellWords } from "./agent-tools-codex.mjs";
import { pluginSet, readPlugins, pluginIds } from "./agent-tools-plugins.mjs";

// From its documentation's source (docs.github.com, its pages "GitHub Copilot hooks reference" and "Adding MCP servers
// for GitHub Copilot CLI", read from the github/docs repository on 7 December 2026, the site itself out of reach here):
// a hook file is { "version": 1, "hooks": { "<event>": [ <hook> ] } }, the settings' "hooks" the same object; a hook is
// { "type", "matcher", "bash", "powershell", "command", "exec", "args", "cwd", "env", "timeoutSec" }, its type "command"
// where none is given, or "http" ("url") or "prompt" ("prompt"), which run no command, named "Copilot <event>
// <matcher>: <command>"; .github/mcp.json's servers stand under "mcpServers" or, where it has none, at its top, as
// "Copilot <name>". Cross-tool files it reads too, `.claude/settings.json` and the servers under `.mcp.json`'s
// "mcpServers", are read as Claude Code's.
// From its pages "GitHub Copilot CLI configuration directory" and "GitHub Copilot CLI command reference" (the same
// repository, 8 December 2026): the settings' "enabledPlugins" and "extraKnownMarketplaces" take Claude Code's form, read
// as its are, each plug-in named "plugin Copilot <name@marketplace>"; and the tool servers of a `.mcp.json` and a
// `.github/mcp.json` are read in each folder from the one it works in up to the repository's root, so in any folder of
// the project, in either form, each named "Copilot <folder>/<name>" below the root.
export function readCopilot(state, { json, files, serverFiles }) {
  for (const name of files(".github/hooks").filter(n => n.endsWith(".json")).sort()) readHooks(state, `.github/hooks/${name}`, json(`.github/hooks/${name}`));
  const plugins = pluginSet(state, "Copilot ");
  for (const file of [".github/copilot/settings.json", ".github/copilot/settings.local.json"]) { readHooks(state, file, json(file)); readPlugins(state, file, json(file), plugins); }
  pluginIds(state, plugins);
  // (the root's .mcp.json, whose servers under "mcpServers" Claude Code's are, so only one in the bare form is Copilot's
  // alone; and each other, its servers named with the folder it stands in)
  readServers(state, ".mcp.json", json(".mcp.json"), "Copilot ", false);
  for (const file of [...new Set([".github/mcp.json", ...serverFiles().filter(f => f !== ".mcp.json")])].sort()) {
    const folder = file.replace(/(?:^|\/)(?:\.github\/mcp|\.mcp)\.json$/u, "");
    readServers(state, file, json(file), `Copilot ${folder ? `${folder}/` : ""}`, true);
  }
}
const wrong = (state, file, what, form, value, mend = "write it as one, as Copilot reads it") => flagShape(state, file, what, form, value, mend);
// The tool servers of one file of Copilot's: under "mcpServers" where it is given, which must then be an object and stand
// alone, so no server at the file's top is passed over beside it; else each key at the top. With `nested` false, those
// under "mcpServers" are another reader's (Claude Code's, of the root's .mcp.json), named and refused there.
function readServers(state, file, mcp, tool, nested) {
  const under = object(mcp) && Object.hasOwn(mcp, "mcpServers");
  if (under && nested && !object(mcp.mcpServers)) wrong(state, file, `"mcpServers"`, "a JSON object, of each tool server's name to its settings", mcp.mcpServers);
  for (const key of under ? Object.keys(mcp).filter(k => k !== "mcpServers") : []) wrong(state, file, `"${key}", beside "mcpServers",`, "a key Copilot's servers take", mcp[key], "move each tool server under \"mcpServers\", and nothing else beside it");
  if (under && !nested) return;
  addServers(state, file, state.entries(file, "mcpServers", under ? mcp.mcpServers : mcp, SERVERS), tool);
}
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
// (readEnv()); a hook of another type by the whole hook (NO_COMMAND). One that gives "cwd" runs its commands from a
// folder the branch may shape, so it is of no form of the kit's (NO_KIT), its folder in its name; one written as Claude
// Code's group, a matcher and its "hooks", is refused with the form Copilot takes.
function readHook(state, file, event, hook, at) {
  if (!object(hook)) return void wrong(state, file, `"${at}"`, "a JSON object, of the hook's settings", hook);
  if (Array.isArray(hook.hooks)) wrong(state, file, `"${at}"`, "a hook in Copilot's flat form", hook, "write each hook as an object of its own in the event's list, its command under \"bash\", \"powershell\", \"command\" or \"exec\", with no \"hooks\" list");
  if (given(hook.cwd) && typeof hook.cwd !== "string") wrong(state, file, `the "cwd" of "${at}"`, "a text, the folder it runs in", hook.cwd);
  readEnv(state, file, `${at}.env`, hook.env);
  const commands = commandsOf(state, file, hook, at);
  const runs = (hook.type ?? "command") === "command" && commands.length > 0;
  const matcher = typeof hook.matcher === "string" && hook.matcher ? hook.matcher : "";
  const where = given(hook.cwd) ? ` (in ${JSON.stringify(hook.cwd)})` : "";
  const text = runs ? `${commands[0]}${commands.length > 1 ? ` (also: ${commands.slice(1).join("; ")})` : ""}${where}` : JSON.stringify(hook);
  addHook(state, file, { tool: "Copilot", event, matcher, given: hook.matcher, hook, runs, text, commands: !runs ? [NO_COMMAND] : where ? [NO_KIT] : commands });
}
// The commands one hook may run, its shells' and its "exec" with its "args", each in a shape Copilot does not take
// refused.
function commandsOf(state, file, hook, at) {
  for (const k of [...SHELLS, "exec"]) if (given(hook[k]) && typeof hook[k] !== "string") wrong(state, file, `the "${k}" of "${at}"`, "a text, the command it runs", hook[k]);
  const args = Array.isArray(hook.args) && hook.args.every(a => typeof a === "string") ? hook.args : [];
  if (given(hook.args) && args !== hook.args) wrong(state, file, `the "args" of "${at}"`, "a JSON list of texts", hook.args);
  return [...SHELLS.map(k => hook[k]), typeof hook.exec === "string" ? shellWords([hook.exec, ...args]) : null].filter(c => typeof c === "string");
}
