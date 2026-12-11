// The step of setup/sync-notes/870-the-rules-for-a-kind-of-project-in-a-folder-of-their-own.md, which steps.mjs, beside
// this folder, loads with the rest in the order of their names: done where the manifest's "Paths:" line names `kinds/`
// among the core's folders, and where the copies check's config, naming the core's `tasks/` pattern, names the two of
// `kinds/` too. The project's own paths into the four modules that moved are the step of 16 November 2026's, which
// scripts/moved.json teaches them. Its writer adds `kinds/` to a "Paths:" line that names the core's folders as the kit
// wrote them, in that order, and the two patterns after the `tasks/` one; a line of the project's own words is left
// for the mend.
import { copiesConfig } from "../check-configs.mjs";
import { atCopy } from "../core-path.mjs";
import { COST } from "../step-checks.mjs";
import { inEnds, put, writable } from "../step-writers.mjs";
import { copyAt } from "../workflow-calls.mjs";

const TASKS = '"core/tasks/*.md"', KINDS = '"core/kinds/*.md"', BOTH = `${KINDS}, "core/kinds/game/*.md"`;
const KIT_LINE = /^(Paths:.*\broles\/, tasks\/, tools\/, )(scripts\/)/mu;

const pathsAsked = p => /^Paths:/mu.test(p.manifest) && !/^Paths:.*\bkinds\//mu.test(p.manifest);
// The copies check's config, where it names the core's `tasks/` pattern and not the first of `kinds/`, else null.
function copiesAsked(p) {
  let f;
  try { f = copiesConfig(p); } catch { return null; } // (a config that cannot be read is the copies step's to say)
  const text = p.read(f) ?? "", copy = copyAt(p);
  return text.includes(atCopy(TASKS, copy)) && !text.includes(atCopy(KINDS, copy)) ? f : null;
}

export default { lead: "11 December 2026, the rules for a kind of project in a folder of their own", cost: COST.line,
  check: p => {
    const wrong = [], copies = copiesAsked(p), copy = copyAt(p);
    if (pathsAsked(p)) wrong.push('add `kinds/` to the folders the "Paths:" line of `core-manifest.md` names, so that it reads as `core/README.md`, "The manifest\'s format", gives it');
    if (copies) wrong.push(`add ${atCopy(BOTH, copy)} after ${atCopy(TASKS, copy)} in \`${copies}\`, the copies check's config`);
    return wrong.length ? `In one pull request, ${wrong.join("; and ")}.` : null;
  },
  write: (p, busy) => {
    const writes = [], copies = copiesAsked(p), copy = copyAt(p);
    if (pathsAsked(p) && KIT_LINE.test(p.manifest)) writes.push(["core-manifest.md", p.manifest.replace(KIT_LINE, "$1kinds/, $2")]);
    if (copies) writes.push([copies, (p.read(copies) ?? "").split(atCopy(TASKS, copy)).join(`${atCopy(TASKS, copy)}, ${atCopy(BOTH, copy)}`)]);
    writes.forEach(([f]) => writable(p, f, busy));
    for (const [f, text] of writes) put(p, f, inEnds(p, f, text));
    return writes.map(([f]) => f);
  } };
