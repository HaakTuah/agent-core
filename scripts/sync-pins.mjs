// The pins a sync moves before the steps' writers run (sync.mjs, beside this file): the manifest's `Core:` line and the
// commit of each call to one of the core's workflows, the only ones pure-sync.mjs lets a sync move. A file changed in
// those alone is let through to the writers (step-writers.mjs, `held`; #1094 for the manifest, #1248, point 4 for a
// workflow), and its pins, read before the writers' writes are set aside (steps.mjs, `setAside`), are put back after,
// so the sync's own move stays in its pull request.
// Last line: yes
// Done: put pins back only into the unchanged, ordinary destination restored by the steps.
import fs from "node:fs";
import path from "node:path";
import { CORE_SOURCE as A } from "./core-address.mjs";
import { readCore } from "./core-path.mjs";
import { readOwn } from "./own-read.mjs";
import { onlyWorkflowPins, rewritePins, workflowPins } from "./workflow-pins.mjs";
import { WORKFLOW } from "./power.mjs";
import { guardProcess } from "./revision.mjs";
import { rememberPin, replaceText } from "./step-targets.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

export const MANIFEST = "core-manifest.md";
// (the manifest's first `Core:` line alone, as pure-sync.mjs reads its pin; each call to the core's workflows)
const PIN_LINE = /^Core: .*$/mu;
// Keep the original count check as an additional reason to leave a workflow alone.
const CALL = new RegExp(`(?<![\\w./-])(${A}\\/\\.github\\/workflows\\/[\\w.-]+@)([0-9a-f]{40})(?![\\w./-])`, "giu");
// The form of the pins `f` may hold, or null where a sync moves none in it.
const pinsIn = f => f === MANIFEST ? PIN_LINE : WORKFLOW.test(f) ? CALL : null;
const all = (t, re) => re.global ? [...t.matchAll(re)] : [re.exec(t)].filter(Boolean);

function pinChange(f, head, text) {
  if (text === head) return true;
  if (f !== MANIFEST) return onlyWorkflowPins(head, text);
  const old = readCore(head).pin, pin = readCore(text).pin;
  return !!old && !!pin && pin !== old && head.replace(PIN_LINE, line => line.replace(old, pin)) === text;
}

export function pinsOnly(root, f, busy) {
  if (!pinsIn(f)) return false;
  try {
    return rememberPin(root, busy, f, (head, staged, tree, checkout) => {
      if (!pinChange(f, head, staged)) return false;
      if (pinChange(f, head, tree) || pinChange(f, checkout(), tree)) return true;
      // A sync can leave a uniformly Windows-ended manifest with a moved
      // pin even where Git itself leaves the line endings alone.
      return f === MANIFEST && !head.includes("\r") && !/(^|[^\r])\n/u.test(tree)
        && readCore(tree).pin !== readCore(head).pin && pinChange(f, head, tree.replaceAll("\r\n", "\n"));
    });
  } catch { return false; }
}

// Save the manifest line or the identity and pin of each job call before setting the writes aside.
export function pinsOf(root, files) {
  const out = {};
  for (const f of files) {
    const re = pinsIn(f), at = path.join(root, f);
    if (!re || !fs.existsSync(at)) continue;
    const text = readOwn(at, { root }), matches = all(text, re);
    out[f] = f === MANIFEST ? matches.map(m => m[0]) : { count: matches.length, calls: workflowPins(text) };
  }
  return out;
}

// Each file's pins put back where `pinsOf` read them, in their order, once its writes were set aside; a file whose
// count of pins changed meanwhile is left as it stands, since which pin is which can no longer be told, and returned.
export function pinsBack(root, pins, verify = undefined) {
  const left = [];
  for (const [f, list] of Object.entries(pins)) {
    const at = path.join(root, f);
    if (!fs.existsSync(at)) continue;
    const text = readOwn(at, { root, single: true, linked: false });
    let next;
    if (f === MANIFEST) {
      if (all(text, PIN_LINE).length !== list.length) { left.push(f); continue; }
      next = text.replace(PIN_LINE, () => list[0]);
    } else {
      const pins = workflowPins(text);
      if (!pins || pins.length !== list.calls?.length || all(text, CALL).length !== list.count
        || pins.some(({ job, name }, i) => job !== list.calls[i].job || name !== list.calls[i].name)) {
        left.push(f);
        continue;
      }
      next = rewritePins(text, pins, (_, i) => list.calls[i].sha);
    }
    if (next !== text) replaceText(root, f, text, next, verify);
  }
  return left;
}

// The stash a run of the writers at a sync sets its writes aside in (steps.mjs, `setAside`), named ASIDE, the pin the
// manifest names and the time, so that a sync run again, at the same pin too, leaves stashes whose names differ, and its
// report says which to pop (#1264, point 1).
export const ASIDE = "the steps' writes (#1091)";
export const asideName = (root, at = new Date()) => {
  let pin = null;
  try { pin = readCore(readOwn(path.join(root, MANIFEST), { root })).pin ?? null; } catch { /* (no manifest to read: the time alone) */ }
  return `${ASIDE}${pin ? ` at ${pin.slice(0, 7)}` : ""}, ${at.toISOString()}`;
};
export const stashed = (root, files, name) => () => gitExec(["--literal-pathspecs", "stash", "push", "--include-untracked", "--quiet", "-m", name, "--", ...files], { cwd: root, stdio: ["ignore", "ignore", "pipe"] });
