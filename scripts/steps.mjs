// What a release asks of a project, step by step (core-changes/projects.md, "Nothing locks a project"; core archive 215): each entry
// of the sync notes (sync-notes.mjs, beside this file) has a step, by the entry's lead (its date and its name), with
// roughly what it costs and how it is told done, in a file of its own in steps/ beside this file, named as the entry's
// file is. A step is told done one of four ways, each exact and none by guessing:
//   - "check": this script reads the project and answers done, or not done with the mend, in words a session acts on
//     with no rule file open;
//   - "held": a check of the project's own, named, fails where the step is not done, and its failure says the mend;
//   - "unread": no check reads it exactly, and the step says why; the staged case "steps" plants it and reads what a
//     session did, or says why it cannot (staged/steps.mjs, beside this file). Where a tool fetched at set-up alone reads
//     it, the step gives as well "fetched", the variables the tool's set-up script sets and the check run where the
//     session's environment holds each, as "check" is (step-checks-fetched.mjs; #1095, point 4); elsewhere it stays unread;
//   - "host": its state is GitHub's, not a file's, and a check reads it from what GitHub answered (host.mjs and
//     step-checks-host.mjs, beside this file; #1092), run where the host was read (the daily look, and host.mjs at a
//     sync) and left out elsewhere; one GitHub gave no answer for is said not read, never done or missing.
// A step only the project's owner can do says so ("owner"): it is advisory, labelled `needs-owner` (labels.json, beside
// this file), and the rest goes on. A step the project leaves undone on purpose is declared in its manifest's "Differences", on its owner's
// word, by a line that quotes the step's lead ("13 November 2026, the core has moved"): such a step is not reported.
// The sync runs this from the copy it has just written (sync.mjs, beside this file), so a sync reports every step
// not done, a standing one too, and never fails over one: nothing waits on a step, and running it twice changes
// nothing. It reads only, but where it is told to write: a step whose work is exact, a check's own config or baseline,
// a pointer's path, or the manifest's module lines placed from what is read (#1094), has a writer ("write",
// step-writers.mjs beside this file; #1091), which --write runs where its step is not done, never on a file with changes
// not yet committed but the manifest changed in its `Core:` line alone, as a sync leaves it (held), and lists what it
// wrote; a step that needs judgement has none. Node's own modules and git only.
//
//   node core/scripts/steps.mjs                  from a project's root: the steps not done, each with its mend; nothing else
//   node core/scripts/steps.mjs --write          each writer of a step not done run, and what it wrote listed, for a pull
//                                                request of its own with the usual reviews
//   node core/scripts/steps.mjs --write --aside  the same, then what it wrote set aside in a stash named by the pin and
//                                                the time, as the sync runs it, so the sync's pull request stays a pure
//                                                sync (sync.mjs, beside this file)
//   node core/scripts/steps.mjs --done           the leads of the steps read done, as JSON, for the sync's report
// Last line: yes
// Done: account for partial writes and refuse recovery that could discard a later change.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { differencesOf } from "./manifest-reads.mjs";
import { FOLDER as NOTES_FOLDER, NOTES } from "./sync-notes.mjs";
import { READ_MOST, ownFiles } from "./own-files.mjs";
import { LARGE_LIST, gitPaths } from "./shape-files.mjs";
import { named, setupFiles } from "./mutation-tools.mjs";
import { selectionRuns, strengthNamed } from "./step-checks-tests.mjs";
import { readNothing, saidOf } from "./read-nothing.mjs";
import { started } from "./started.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { copyAt } from "./workflow-calls.mjs";
import { HERE, mendAt, plain, shown } from "./step-checks.mjs";
import { Busy, held, writeShrunk, writeTotal } from "./step-writers.mjs";
import { ASIDE, asideName, pinsBack, pinsOf, stashed } from "./sync-pins.mjs";
import { installed, listed, notInstalled } from "./packages.mjs";
import { guardProcess } from "./revision.mjs";
import { Unwritten, recovery, writtenSoFar } from "./step-targets.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

// What a step reads a project with, and the words of an error with no path of the machine's in them: step-checks.mjs
// and the files named step-checks-<what it reads>.mjs, beside this file.
export { COST, plain } from "./step-checks.mjs";
export { MOVED_GLOB, MOVED_GLOBS, NEW_GLOBS } from "./step-checks-moved.mjs";
export { moved } from "./moved.mjs";
export { callers } from "./step-checks-ready.mjs";

// The entries' leads, in the order the notes hold them: "12 November 2026, builders named by role" (sync-notes.mjs).
export { leads } from "./sync-notes.mjs";

// Keep the names Git can hide even from a clean status (skip-worktree and
// assume-unchanged). An ordinary deletion still leaves the working list.
function checkout(root) {
  const skipped = new Set();
  const paths = gitPaths(["ls-files", "-v", "-z", "--cached", "--others", "--exclude-standard"], root, LARGE_LIST);
  const names = paths.map(row => {
    const file = row.slice(2);
    if (!row.startsWith("H ") && !row.startsWith("? ")) skipped.add(file);
    return file;
  });
  const inventory = ownFiles(root, names);
  // safe() accepts an absent path but rejects a dangling or unreadable entry.
  for (const f of inventory.missing) if (!skipped.has(f) && !inventory.safe(f)) skipped.add(f);
  return { ...inventory, skipped: [...skipped] };
}

// The project at `root`, as the checks read it: its files as git lists them (committed or not, ignored ones left out),
// a file's text (null where it is not there), its manifest's slots and differences, and its workflows' YAML.
/** @param {ReturnType<typeof ownFiles> & { skipped?: string[] }} [inventory] */
export function project(root, inventory = checkout(root)) {
  const { listed, read, safe, unread, skipped = [] } = inventory;
  const manifest = read("core-manifest.md") ?? "";
  const differences = differencesOf(manifest);
  const workflows = Object.fromEntries(listed.filter(f => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f)).map(f => {
    const text = read(f);
    let yaml = null;
    try { yaml = parseYaml(text); } catch { /* (a workflow this reader cannot read: a check that needs it says so) */ }
    return [f.slice(".github/workflows/".length), { text, yaml }];
  }));
  return { root, files: listed, skipped, read, safe, unread, manifest, differences, workflows };
}

// Where the project's run of each check finds its config, and its calls to the core's workflows: check-configs.mjs,
// workflow-calls.mjs and own-runs.mjs, beside this file; a step throws workflow-calls.mjs's `Unread` where it cannot
// read what it needs.
export { KIT_CONFIGS, configs } from "./check-configs.mjs";
export { Unread, call, calls } from "./workflow-calls.mjs";
export { runsOwn } from "./own-runs.mjs";

// The steps, a file each in steps/ beside this file, read in the order of their names: each the step of the entry of
// the sync notes of the same name (sync-notes.mjs), its default export { lead, cost, and how it is told done }.
const FOLDER = path.join(path.dirname(fileURLToPath(import.meta.url)), "steps");
export const STEPS = await Promise.all(fs.readdirSync(FOLDER).filter(f => f.endsWith(".mjs")).sort()
  .map(async f => (await import(pathToFileURL(path.join(FOLDER, f)).href)).default));

// Whether the manifest declares a step undone on purpose: a line of its "Differences" that quotes the step's lead.
export const declared = (p, step) => p.differences.some(l => l.includes(`"${step.lead}"`));

// A step's check run where the session fetched its tools ("fetched"), or null where one is not there.
export const fetched = (step, env = process.env) => step.fetched?.tools.every(t => env[t]) ? step.fetched.check : null;

// These checks need the inventory to identify project choices and render their own commands at the declared copy.
const testSetup = step => [named, strengthNamed, selectionRuns].includes(step.check);
const forSteps = (root, steps) => project(root, steps.some(testSetup) ? setupFiles(root) : undefined);

// The steps not done in the project at `root`: each { lead, owner, work, cost, mend }. A check that throws is not read as
// done: it is reported, with what went wrong. `host`, what GitHub answered (host.mjs's readHost), runs the steps read on
// the host too; one of those that cannot read what it needs is listed in `hostUnread`, { lead, why }, and not reported.
export function notDone(root, steps = STEPS, host = null) {
  return pending(forSteps(root, steps), steps, host);
}

function pending(p, steps, host) {
  const { root } = p, copy = copyAt(p);
  // (a path of the project's own files outside the copy, a file or a folder: what a mend names as the core's is the copy's
  // and never that)
  const mine = p.files.filter(f => !f.startsWith(copy)), own = at => mine.some(f => f === at || f.startsWith(`${at}/`));
  const out = [], hostUnread = [];
  for (const step of steps) {
    const local = step.check ?? fetched(step), read = local ?? (host && step.host ? q => step.host(q, host) : null);
    if (!read || declared(p, step)) continue;
    let mend, unread = false;
    try { mend = read(p); } catch (e) {
      if (!local) { hostUnread.push({ lead: step.lead, why: plain(e.message, root) }); continue; }
      unread = true; mend = `Its check could not read the project (${plain(e.message, root)}): read its entry in \`core/${NOTES_FOLDER}/\` against it.`;
    }
    // (the entries and the checks say core/, the starter kit's path for the copy; a project that keeps it elsewhere is
    // told its own: #628. `unread`: its check could not read the project, which attached.mjs counts neither way)
    // Translating an already located command can double a path like core/scripts/.
    const located = !unread && testSetup(step);
    if (mend) out.push({ lead: step.lead, owner: typeof step.owner === "function" ? !!step.owner(host) : !!step.owner, work: !!step.work, cost: step.cost, mend: located ? mend : mendAt(mend, copy, own), unread });
  }
  out.unread = p.unread;
  out.hostUnread = hostUnread;
  out.copy = copy;
  try { out.nothing = readNothing(p.root, p.manifest, p.read, p); } catch (e) { out.nothing = null; out.nothingWhy = plain(e.message, root); }
  return out;
}

// The leads of the steps a check of the project's own reads done at `root`: the sync gives each such entry of the notes
// by its lead alone (sync.mjs; #1264, point 2). A step read on the host alone, by no check, by one that leaves a part to
// a review (`partly`), or that the manifest's "Differences" leaves undone, is none, and its entry is given in full.
export function doneLeads(root, steps = STEPS) {
  const p = forSteps(root, steps), missed = new Set(pending(p, steps, null).map(m => m.lead));
  return steps.filter(s => !declared(p, s) && (s.check ?? fetched(s)) && !s.partly && !missed.has(s.lead)).map(s => s.lead);
}

// The report a sync prints for its pull request's description: the steps not done, and nothing where all are; and the
// checks that read nothing here (read-nothing.mjs; #459, point 2).
export function report(missed) {
  const said = saidOf(missed.nothing === undefined ? [] : missed.nothing, missed.copy, missed.nothingWhy);
  return [steps(missed), ...(said.length ? ["", ...said] : [])].join("\n");
}
function steps(missed) {
  const unread = missed.unread?.length ? `\n\nLeft unread, each past ${READ_MOST} bytes, which no file a step reads reaches: ${missed.unread.map(f => `\`${shown(f)}\``).join(", ")}. A step that reads one may have read it as missing: make it smaller, or take it out of git if it is no file of the project's.` : "";
  const copy = missed.copy ?? "core/";
  if (!missed.length) return `Every step a check reads is done (\`${copy}scripts/steps.mjs\`).${unread}`;
  return [`Steps not done (\`${copy}scripts/steps.mjs\`; ${copy}${NOTES}): each a task the project's agents take, in a pull request of its own, none waiting on another${missed.some(m => m.owner) ? "; one marked \"the owner's\" waits on the owner and is labelled so" : ""}.`,
    ...missed.map(m => `- ${m.lead}${m.owner ? " (the owner's)" : ""}: ${m.mend}`)].join("\n") + unread;
}

// Run one writer, keeping the original set of files with uncommitted changes throughout the run.
function writeStep(root, copy, busy, step) {
  const p = project(root), { lead } = step;
  if (declared(p, step)) return null;
  try { if (step.check && !step.check(p)) return null; } catch (e) { return { lead, why: `its check could not read the project (${plain(e.message, root)})` }; }
  let wrote;
  try { wrote = step.write(p, busy); } catch (e) {
    const partial = writtenSoFar(p), why = lower(plain(e.message, root));
    return partial.length ? { lead, wrote: partial, mend: why } : { lead, why, ...(e instanceof Busy ? { busy: e.file } : {}) };
  }
  if (!wrote.length) return null;
  let mend;
  try { mend = step.check ? step.check(project(root)) : null; } catch (e) { mend = `its check could not read the project after it (${plain(e.message, root)})`; }
  const mine = p.files.filter(f => !f.startsWith(copy)), own = at => mine.some(f => f === at || f.startsWith(`${at}/`));
  return { lead, wrote, mend: mend && mendAt(mend, copy, own), left: step.left?.(project(root)) };
}

// Each size writer gets one report in its original place. Keep every file for --aside, even if the
// final reading fails, and say what is still due from that reading alone.
function measuredAgain(first, last) {
  if (!first?.wrote) return last;
  const wrote = [...new Set([...first.wrote, ...(last?.wrote ?? [])])];
  return { ...first, wrote, mend: last?.why ?? last?.mend ?? null, busy: last?.busy };
}

// Each writer of a step not done in the project at `root` run in step order, the step read again after each write:
// each { lead, wrote (the files it wrote), mend (what is left of the step, null where it is done now), left (its step's
// `left`, which no check reads and never throws; #1289) } or { lead, why } where it wrote nothing (it could not run, or its
// check could not read the project). `merge` is the one process's key merge (converge.mjs, `merged`; #1095, point 5).
export function written(root, steps = STEPS, merge = null, busy = held(root)) {
  const copy = copyAt(project(root));
  // (a writer runs the copy's own scripts and reads what the copy holds: this script must be the copy's)
  if (path.resolve(root, copy) !== HERE) throw new Error(`the writers run only as the copy's own script, from the project's root: node ${copy}scripts/steps.mjs --write`);
  const writers = steps.filter(s => s.write), run = step => writeStep(root, copy, busy, step);
  const out = writers.map(run), keys = merge ? merge(root, busy) : [];
  // Keep reductions due before step 824 adds imports. Other writers and even the key merge can shrink
  // a counted file, so measure the resulting tree once more, starting from the lowered marks (#2757).
  const measures = s => s.write === writeShrunk || s.write === writeTotal;
  if (keys.some(k => k.wrote) || writers.some((s, i) => !measures(s) && out[i]?.wrote)) {
    for (const [i, step] of writers.entries()) if (measures(step)) out[i] = measuredAgain(out[i], run(step));
  }
  return [...out.filter(Boolean), ...keys];
}

// What --write prints: each step written, with its files and what is left of it, and each it could not write, with why;
// `how` "aside" where they stand in the stash `name` (asideName), "put back" where git could not make one and each was put back,
// "again" where, at a sync, a writer was kept from a file the sync left with changes not yet committed, and each was put
// back so that all are written once the sync merges (#1259, point 2).
export function writeReport(done, how = null, name = ASIDE) {
  if (!done.length) return "No step left a script could write (`core/scripts/steps.mjs --write`).";
  const kept = " No word of a rule's text is written, but a pointer's path and the manifest's module lines.", later = "once this sync's pull request merges, on a fresh branch from `main`,";
  const wrote = done.some(d => d.wrote?.length);
  if (how === "again") return [`${wrote ? "Written by the steps' writers (`core/scripts/steps.mjs --write`), and put back as they stood" : "The steps' writers wrote nothing (`core/scripts/steps.mjs --write`)"}, since a file a writer writes holds changes not yet committed, as this sync leaves it: ${later} run \`node core/scripts/steps.mjs --write\`, which writes then what each wrote or would write here, and commit it in a pull request of its own, with the usual reviews.${kept}`,
    ...done.map(d => d.busy ? `- ${d.lead}: to write once this sync merges, since \`${shown(d.busy)}\` has changes not yet committed.` : d.why ? `- ${d.lead}: wrote nothing, since ${d.why}.` : `- ${d.lead}: to write once this sync merges (\`core/scripts/steps.mjs --write\` wrote ${d.wrote.map(f => `\`${shown(f)}\``).join(", ")}, and it was put back).`)].join("\n");
  const head = !wrote ? "The steps' writers wrote nothing (`core/scripts/steps.mjs --write`)."
    : how === "aside" ? `Written by the steps' writers (\`core/scripts/steps.mjs --write\`), then set aside in the stash "${name}", so this sync stays a pure one: ${later} run \`git stash list\` and \`git stash pop stash@{N}\`, N the number it gives the stash "${name}", never another of the writers' from an earlier run (or \`node core/scripts/steps.mjs --write\` again, with the same \`--writers <n>\` if the sync had one) and commit them in a pull request of its own, with the usual reviews.${kept}`
    : how === "put back" ? `Written by the steps' writers (\`core/scripts/steps.mjs --write\`), and put back as they stood, since git could not safely set them aside, so this sync stays a pure one: ${later} run \`node core/scripts/steps.mjs --write\` and commit what it writes in a pull request of its own, with the usual reviews.${kept}`
    : `Written by the steps' writers (\`core/scripts/steps.mjs --write\`): commit them in a pull request of their own, with the usual reviews.${kept}`;
  return [head, ...done.map(d => d.why ? `- ${d.lead}: wrote nothing, since ${d.why}.` : `- ${d.lead}: wrote ${d.wrote.map(f => `\`${shown(f)}\``).join(", ")}${d.mend ? `; still to do: ${d.mend}` : "; the step is done"}${d.left ? `; left to the project: ${d.left}` : ""}.`)].join("\n");
}
// What the writers wrote set aside in a stash, so the tree stands as it stood before them; where git cannot make one (no
// name to make it under, a file it refuses or permissions it would lose), return false after putting back each
// verified original directly and removing the new files. Any failure to finish recovery must reach the caller.
// Paths are literal. After a successful stash restore the pins so the sync's move stays in its pull request.
export function setAside(root, files, push = stashed(root, files, ASIDE), busy = undefined) {
  const pins = pinsOf(root, files), back = verify => {
    for (const f of pinsBack(root, pins, verify)) console.log(ownMend`note ${f}: the sync's pins in it were not put back, since the writers changed how many it holds. Mend: set its \`Core:\` line and each call to the core's workflows to the commit the sync moved the core's copy to, before the sync's pull request is committed`);
  };
  const { canStash, restore } = recovery(root, files, busy);
  let pushed = canStash;
  try { if (canStash) push(); } catch { pushed = false; }
  try {
    const verify = restore(pushed);
    if (pushed) back(verify);
  } catch {
    throw new Unwritten("recovery stopped before all writes were put back. Preserve local work and check the index, working tree and stash list before retrying");
  }
  return pushed;
}
const lower = text => text.replace(/^[A-Z](?=[a-z ])/u, c => c.toLowerCase());
export { ASIDE };

// The one line said in place of the steps where the core's packages their readers load are not there, installed first in
// a copy (packages.mjs), or null where each is: the steps are then read by none, never each said unread for want of one
// (#1095, point 2).
export function packagesFirst() {
  const lacking = listed().find(n => !installed(n));
  return lacking ? `The steps were not read: ${notInstalled(lacking).replace(/\.$/u, "")}.` : null;
}

// (the key-merge mode's script reads the project with this one, so it is loaded once this one has run, never awaited
// while it runs, which would wait on itself)
const stop = started(import.meta.url) ? packagesFirst() : null;
if (stop) { if (!process.argv.includes("--aside")) console.log(stop); } // (the sync's run of the writers, after the steps', does not say it twice)
else if (started(import.meta.url) && process.argv.includes("--write")) {
  import("./converge.mjs").then(({ merged }) => {
    const root = process.cwd(), busy = held(root), done = written(root, STEPS, merged, busy), aside = process.argv.includes("--aside"), files = [...new Set(done.flatMap(d => d.wrote ?? []))];
    // (at a sync, a writer kept from a file the sync changed: all are put back, never a part set aside, and written once it merges)
    const again = aside && done.some(d => d.busy);
    if (again && files.length) setAside(root, files, () => { throw new Error("put back: written again once the sync merges"); }, busy);
    const name = asideName(root);
    console.log(writeReport(done, again ? "again" : !aside || !files.length ? null : setAside(root, files, stashed(root, files, name), busy) ? "aside" : "put back", name));
  }).catch(e => {
    console.error(ownMend`FAIL: the steps' writers could not run here (${plain(e.message)}). Mend: run it as the copy's own script, node core/scripts/steps.mjs --write, from the project's root, a git repository`);
    process.exitCode = 1;
  });
} else if (started(import.meta.url) && process.argv.includes("--done")) {
  try { console.log(JSON.stringify(doneLeads(process.cwd()))); } catch (e) {
    console.error(`FAIL: the steps could not be read here (${plain(e.message)}): run it from the project's root, a git repository`);
    process.exitCode = 1;
  }
} else if (started(import.meta.url)) {
  try {
    console.log(report(notDone(process.cwd())));
  } catch (e) {
    console.error(`FAIL: the steps could not be read here (${plain(e.message)}): run it from the project's root, a git repository`);
    process.exitCode = 1;
  }
}
