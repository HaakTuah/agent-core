// What Antigravity configures in the project (#2237): its hooks, in `.agents/hooks.json` (tools/antigravity.md, from its
// page "Hooks", antigravity.google, read on 5 December 2026), named "Antigravity hooks.json: its hooks, read whole", and
// in the older folder `.agent/`, whose rules and skills it reads too, named "Antigravity .agent/hooks.json: …".
import { addHook, NO_KIT } from "./agent-tools-read.mjs";

// Each file is held whole, as one setting no starter kit writes, since the form of its hooks has not been read from the
// tool's own pages (antigravity.google out of reach here on 7 December 2026), so a file the pull request adds or changes
// is new, its whole text listed and its hooks taken as running what the branch holds. Its tool servers: no page read
// names a file of the project's for them, so none is read.
export function readAntigravity(state, { json }) {
  for (const [file, event] of [[".agents/hooks.json", "hooks.json"], [".agent/hooks.json", ".agent/hooks.json"]]) {
    const hooks = json(file);
    if (hooks) addHook(state, file, { tool: "Antigravity", event, matcher: "", hook: hooks, runs: true, text: "its hooks, read whole", commands: [NO_KIT], setting: true });
  }
}
