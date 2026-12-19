// The starter kit's words as a project whose checks' configs stand elsewhere would hold them (#1361, point 5), for the
// comparison with a fresh start (fresh.mjs, beside this file): each path of a config the kit writes (KIT_CONFIGS, the
// shape check's and its baseline) read as the path the project runs that check with, so that a config that stands where
// the project's calls name it is no difference in the workflow that calls its check, nor in the text that names it.
// The writer uses this same mapping only for calls the core owns (workflowPaths).
import { CORE_YML, plainOf } from "./core-owned.mjs";
import { installed } from "./packages.mjs";
import { LONGEST } from "./yaml-keys.mjs";
import { KIT_CONFIGS, configs } from "./check-configs.mjs";
import { KIT as SHAPE, plainPath, where as shapeAt } from "./shape.mjs";

// Where the kit writes the shape check's baseline.
const SHAPE_BASELINE = "checks/shape-baseline.json";
// A path of a file inside the project, in the form the shape check reads one (no quote, backslash or control
// character can stand in it, so it lands in the kit's JSON and YAML as it is), else null.
const plainFile = s => plainPath(s) && !s.endsWith("/") ? s : null;

// The shape check's baseline in the project `p`, at the path its config names for it where that is a plain path inside
// the project, as the shape check reads it, else where the kit writes it.
export function shapeBaseline(p) {
  let config = null;
  try { config = JSON.parse(p.read(shapeAt(p.manifest)) ?? "null"); } catch { /* (the kit's path, below) */ }
  return plainFile(config?.baseline) ?? SHAPE_BASELINE;
}

// (to, text) => the kit's text of the file `to` with each kit path of a config as the project `p` holds it: `at` the
// paths it runs its checks with (check-configs.mjs, `configs`), the shape check's config and baseline as its manifest
// and that config name them. The NuGet check's config, which the kit names as the licence check's, is the NuGet check's
// own on the lines that pass it (the `config:` of nuget.yml, the `nuget:` of core.yml's one job). A config that cannot
// be read or whose path is not a plain file keeps the kit's path only in the comparison.
// An unreadable input in a workflow to be written stops the process.
export function ownPaths(p, at, writing = false) {
  const moved = new Map([[KIT_CONFIGS.copies, at.copies], [KIT_CONFIGS.baseline, at.baseline], [KIT_CONFIGS.sizes, at.sizes], [KIT_CONFIGS.licences, at.licences], [KIT_CONFIGS.audit, at.audit], [SHAPE, shapeAt(p.manifest)], [SHAPE_BASELINE, shapeBaseline(p)]].map(([kit, own]) => [kit, plainFile(own)]));
  const kitPath = new RegExp(`(?<![\\w./-])(?:${[...moved.keys()].map(k => k.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")).join("|")})(?![\\w/-])`, "gu");
  return (to, text) => {
    let invalid = false;
    const rendered = text.split("\n").map(line => {
      const input = /^ {6}(?:config|copies|sizes|nuget): /u.test(line);
      if (writing && !input && !line.startsWith("#")) return line;
      const nuget = (to === ".github/workflows/nuget.yml" && /^\s*config:/u.test(line)) || /^\s*nuget:/u.test(line);
      return line.replace(kitPath, kit => {
        const file = nuget && kit === KIT_CONFIGS.licences ? plainFile(at.nuget) : moved.get(kit);
        if (!file || file === ".") {
          if (input) invalid = true;
          return kit;
        }
        // A plain file name may start with a YAML indicator or read as a number or boolean.
        return input && !/^[\w.][\w./@-]*\.json$/u.test(file) ? JSON.stringify(file) : file;
      });
    }).join("\n");
    return writing && (invalid || rendered.length > LONGEST) ? null : rendered;
  };
}

// Render only the kit's calls and their comments, never unrelated values such as the
// signature check's directory. An input unknown to the reader cannot be defaulted.
export function workflowPaths(p, older = []) {
  if (!p.workflows) return (to, text) => text;
  const render = installed("yaml") ? ownPaths(p, configs(p), true) : withoutParser(p, older);
  return (to, text) => /^\.github\/workflows\/(?:core|copies|licences|nuget)\.yml$/u.test(to) ? render(to, text) : text;
}

// A bare verifier can still prove unchanged calls by kit identity. To fold a
// public kit into one job, require the whole set of workflows to match one kit,
// so no custom call can disappear behind a default when YAML is unavailable.
function withoutParser(p, older) {
  const held = new Map(Object.entries(p.workflows).map(([name, w]) => [`.github/workflows/${name}`, plainOf(w.text ?? "")]));
  const stock = older.some(kit => {
    const calls = kit.filter(([f]) => f.startsWith(".github/workflows/"));
    return calls.length === held.size && calls.some(([f]) => f === ".github/workflows/copies.yml")
      && calls.every(([f, text]) => held.get(f) === plainOf(text));
  });
  return (to, text) => held.get(to) === plainOf(text) || (to === CORE_YML && stock) ? text : null;
}
