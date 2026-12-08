// The plug-ins a settings file turns on and the marketplaces it declares, read alike for Claude Code's settings and
// GitHub Copilot's (#2250), whose "enabledPlugins" and "extraKnownMarketplaces" take one form: each plug-in's
// "name@marketplace" to true, and each marketplace's name to its "source" (Copilot's from its "GitHub Copilot CLI
// configuration directory" reference, read from the github/docs repository on 8 December 2026).
import { readMarkets } from "./agent-tools-read.mjs";
import { canonical } from "./agent-tools-entries.mjs";

// What one tool's settings turn on, into `state.pluginSets`, which the pins are read from (pinsOf()): `tool` the name
// its plug-ins are named with ("" for Claude Code's, "Copilot " for Copilot's), `markets` each marketplace declared and
// `plugins` each plug-in turned on.
export function pluginSet(state, tool) {
  const set = { tool, markets: new Map(), plugins: [] };
  state.pluginSets.push(set);
  return set;
}
// One settings file's marketplaces and plug-ins, into `set`: each plug-in its "enabledPlugins" turns on named "plugin
// <tool><name>", a marketplace that runs a command read as a hook (readMarkets()). Read settings.json then
// settings.local.json, so the second's marketplaces stand above the first's, as both tools read them.
export function readPlugins(state, file, settings, set) {
  declaredMarkets(settings, file, set.markets);
  readMarkets(state, file, settings, set.tool.trim());
  for (const [name, on] of Object.entries(state.entries(file, "enabledPlugins", settings?.enabledPlugins, "each plug-in's \"name@marketplace\" to true"))) if (on) { state.tools.set(`plugin ${set.tool}${name}`, file); set.plugins.push(name); }
}
// Once all its files are read, each plug-in of `set` by what it is: its name and its marketplace's declared source, so
// one fetched from elsewhere is another; of a marketplace of the "settings" kind, its own fields and this plug-in's
// entries alone, as pluginPin() reads it.
export function pluginIds(state, set) {
  for (const name of set.plugins) state.add(`plugin ${set.tool}${name}`, canonical(["plugin", name, marketOf(name, set.markets)]));
}
// What a plug-in's marketplace declares of it, for its id: the source, or of a "settings" source its own fields and the
// entries of this plug-in's name.
function marketOf(name, markets) {
  const at = name.lastIndexOf("@");
  if (at <= 0) return null; // (a plug-in named with no marketplace, as pluginPin() reads it)
  const source = markets.get(name.slice(at + 1))?.source ?? null;
  if (source?.source !== "settings" || !Array.isArray(source.plugins)) return source;
  return { market: Object.fromEntries(Object.entries(source).filter(([k]) => k !== "plugins")), items: source.plugins.filter(p => p?.name === name.slice(0, at)) };
}
// The marketplaces one settings file declares, each by its name with its source and file, into `markets`.
function declaredMarkets(settings, file, markets) {
  const declared = settings?.extraKnownMarketplaces;
  if (!declared || typeof declared !== "object" || Array.isArray(declared)) return;
  for (const [name, m] of Object.entries(declared)) markets.set(name, { source: m?.source, file });
}
