// What Antigravity configures in the project (#2237): its hooks, in `.agents/hooks.json` (tools/antigravity.md, from its
// page "Hooks", antigravity.google, read on 5 December 2026), named "Antigravity hooks.json: its hooks, read whole".
import { addHook, NO_KIT } from "./agent-tools-read.mjs";

// The file is held whole, as one setting no starter kit writes, since the form of its hooks has not been read from the
// tool's own pages (antigravity.google out of reach here on 7 December 2026), so a file the pull request adds or changes
// is new, its whole text listed and its hooks taken as running what the branch holds. Its tool servers: no page read
// names a file of the project's for them, so none is read.
export function readAntigravity(state, { json }) {
  const hooks = json(".agents/hooks.json");
  if (hooks) addHook(state, ".agents/hooks.json", { tool: "Antigravity", event: "hooks.json", matcher: "", hook: hooks, runs: true, text: "its hooks, read whole", commands: [NO_KIT], setting: true });
}
