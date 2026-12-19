// The starter kit's words as a project whose checks' configs stand elsewhere would hold them (#1361, point 5), for the
// comparison with a fresh start (fresh.mjs, beside this file): each path of a config the kit writes (KIT_CONFIGS, the
// shape check's and its baseline) read as the path the project runs that check with, so that a config that stands where
// the project's calls name it is no difference in the workflow that calls its check, nor in the text that names it.
// The writer uses this same mapping only for calls the core owns (workflowPaths).
// Last line: yes
// Done: refuse an unresolved check path or an unproved transfer of inputs to the combined workflow.
import { CORE_SOURCE } from "./core-address.mjs";
import { calls, Unread } from "./workflow-calls.mjs";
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
  const render = installed("yaml") ? withParser(p, configs(p)) : withoutParser(p, older);
  return (to, text) => /^\.github\/workflows\/(?:core|copies|licences|nuget)\.yml$/u.test(to) ? render(to, text) : text;
}

// Check the inputs already held too. An unreadable optional call can
// leave its part out of the target kit, so rendering alone cannot check it.
function withParser(p, at) {
  const render = ownPaths(p, at, true);
  return (to, text) => {
    if (to === CORE_YML) {
      try {
        for (const job of calls(p, "core.yml")) if (!resolved(job.with, at)) return null;
      } catch (e) { if (e instanceof Unread) return null; throw e; }
    }
    return render(to, text);
  };
}

function resolved(inputs, at) {
  if (inputs === undefined) return true;
  if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) return false;
  return ["copies", "sizes", "nuget"].every(key => {
    const value = inputs[key];
    if (value === undefined || value === "") return true; // the workflow's empty string default
    return typeof value === "string" && plainFile(at[key]) && at[key] !== ".";
  });
}

// A bare verifier can still prove unchanged calls by kit identity. Only
// the one job can take inputs from calls in other files.
function withoutParser(p, older) {
  const held = new Map(Object.entries(p.workflows).map(([name, w]) => [`.github/workflows/${name}`, plainOf(w.text ?? "")]));
  return (to, text) => {
    const same = held.get(to) === plainOf(text);
    if (to !== CORE_YML || !/^ {6}copies: /mu.test(text)) return same ? text : null;
    // Even a matching one-job call could remove a separate call with another path.
    if (same && !held.has(".github/workflows/copies.yml") && !held.has(".github/workflows/nuget.yml")) return text;
    return older.some(kit => stockFold(p, held, kit, text)) ? text : null;
  };
}

// Before the one job, a private kit wrote the separate calls but left out
// CodeQL and licences. Match the calls against one kit, including every
// source of a folded config. A workflow beside it may run an unrelated
// script, but a possible call or an unread config needs the YAML reader.
function stockFold(p, held, kit, text) {
  const folder = ".github/workflows/", calls = new Map(kit.filter(([f]) => f.startsWith(folder)));
  if (!calls.has(CORE_YML) || !calls.has(folder + "copies.yml") || calls.has(folder + "nuget.yml") !== /^ {6}nuget: /mu.test(text)) return false;
  if (!held.has(folder + "codeql.yml") && !held.has(folder + "licences.yml")) {
    calls.delete(folder + "codeql.yml");
    calls.delete(folder + "licences.yml");
  }
  for (const [file, expected] of calls) if (held.get(file) !== plainOf(expected)) return false;
  const extra = Object.entries(p.workflows).filter(([name]) => !calls.has(folder + name));
  if (!extra.length) return true;
  return extra.every(([, w]) => unrelated(w.text)) && !configs({ ...p, workflows: Object.fromEntries(extra) }).unread.length;
}

// Without a parser accept only plain metadata and complete lines known to
// take no config. Other callers need the normal workflow and shell readers.
const DAILY = new RegExp(`^uses: ${CORE_SOURCE}/[.]github/workflows/core-moved[.]yml@[0-9a-f]{40}$`, "u");
function unrelated(text) {
  if (!text || text.length > LONGEST) return false;
  return text.split("\n").every(raw => {
    const line = raw.replace(/^ +/u, "");
    if (!line || line.startsWith("#")) return true;
    if (line.startsWith("uses:")) return DAILY.test(line);
    if (line.startsWith("- run:")) return line === "- run: node core/scripts/workflows.mjs" || /^- run: echo [\w -]+$/u.test(line);
    return /^[\w-]+:(?: [\w -]+| \[main\])?$/u.test(line)
      || /^- '(?:[\w.-]+\/)*(?:[\w.-]+|\*\*)'$/u.test(line)
      || /^- cron: '[0-9 *]+'(?: # [^\r\n]*)?$/u.test(line);
  });
}
