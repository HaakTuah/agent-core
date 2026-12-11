// The step of setup/sync-notes/870-the-rules-for-a-kind-of-project-in-a-folder-of-their-own.md, which steps.mjs, beside
// this folder, loads with the rest in the order of their names: done where the manifest's "Paths:" line names `kinds/`
// among the core's folders, and where the copies check's config, naming the core's `tasks/` pattern, names the two of
// `kinds/` too. The project's own paths into the four modules that moved are the step of 16 November 2026's, which
// scripts/moved.json teaches them. Its writer adds `kinds/` to a "Paths:" line that names the core's folders as the kit
// wrote them, in that order, and any missing patterns after the `tasks/` one; a line of the project's own words is left
// for the mend.
import { copiesConfig } from "../check-configs.mjs";
import { atCopy } from "../core-path.mjs";
import { COST } from "../step-checks.mjs";
import { inEnds, put, writable } from "../step-writers.mjs";
import { copyAt } from "../workflow-calls.mjs";

const TASKS = "core/tasks/*.md", KINDS = ["core/kinds/*.md", "core/kinds/game/*.md"];
const KIT_LINE = /^(Paths:.*\broles\/, tasks\/, tools\/, )(scripts\/)/mu;

const pathsAsked = p => /^Paths:/mu.test(p.manifest) && !/^Paths:.*\bkinds\//mu.test(p.manifest);
// Read prose alone: a pattern named under code does not make a prose check read those files.
function copiesAsked(p) {
  let f, config;
  try { f = copiesConfig(p); config = JSON.parse(p.read(f) ?? "null"); } catch { return null; } // (an unreadable config is the copies step's to say)
  const copy = copyAt(p), tasks = atCopy(TASKS, copy);
  if (!Array.isArray(config?.prose) || !config.prose.includes(tasks)) return null;
  const missing = KINDS.map(glob => atCopy(glob, copy)).filter(glob => !config.prose.includes(glob));
  return missing.length ? { f, config, tasks, missing } : null;
}

export default { lead: "11 December 2026, the rules for a kind of project in a folder of their own", cost: COST.line,
  check: p => {
    const wrong = [], copies = copiesAsked(p);
    if (pathsAsked(p)) wrong.push('add `kinds/` to the folders the "Paths:" line of `core-manifest.md` names, so that it reads as `core/README.md`, "The manifest\'s format", gives it');
    if (copies) wrong.push(`add ${copies.missing.map(g => JSON.stringify(g)).join(", ")} after "${copies.tasks}" in the prose list of \`${copies.f}\`, the copies check's config`);
    return wrong.length ? `In one pull request, ${wrong.join("; and ")}.` : null;
  },
  write: (p, busy) => {
    const writes = [], copies = copiesAsked(p);
    if (pathsAsked(p) && KIT_LINE.test(p.manifest)) writes.push(["core-manifest.md", p.manifest.replace(KIT_LINE, "$1kinds/, $2")]);
    if (copies) {
      const { f, config, tasks, missing } = copies;
      config.prose.splice(config.prose.indexOf(tasks) + 1, 0, ...missing);
      writes.push([f, `${JSON.stringify(config, null, 2)}\n`]);
    }
    writes.forEach(([f]) => writable(p, f, busy));
    for (const [f, text] of writes) put(p, f, inEnds(p, f, text));
    return writes.map(([f]) => f);
  } };
