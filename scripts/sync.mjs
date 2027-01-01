// The sync (README, "How a project takes the core", point 1): run from a project's root, it brings the project's copy
// of the core to a newer commit of the core, as a sync PR carries it. It writes the copy whole at that commit, at the path the
// manifest's "Core:" line names (`core/` as a rule; core-path.mjs), with the executable bits the core marks staged
// in git's index (#1093), and moves that line to it. When a caller uses both queue-only.yml and security-review.yml,
// the sync moves both pins together if either workflow changed since the pin on the project's main. It moves each
// standalone call to the new pin only if its own workflow changed. A repeat sync restores main's pin
// where the workflow is unchanged since that pin. These moves precede the kit's separate rendering
// of its own workflows. The sync reports the moves that `core.yml` checks,
// listing those calls, and prints what the sync asks of the project beyond the copy (the core's setup/sync-notes.md, the
// entries it gained between the two commits), then, from the copy it has just written, every step a release asks that
// is not done, what the steps' writers wrote of them where a script does it exactly, set aside in a stash to be
// committed after the merge (steps.mjs --write --aside; #1091), every difference from a fresh start, where the owner's inbox is and what its labels and openers lack, and
// what the project holds twice or against the core (steps.mjs, fresh.mjs, inbox.mjs, labels.mjs and twice.mjs, beside this file), the settings only the owner gives where the sync
// brings one the old copy's list did not hold, and at the first copy all of them (owner-settings.mjs; #1085), and at its end the one line that says whether the
// project then holds the core whole and wired (attached.mjs, beside this file; #1081), for the sync PR's description, having written what the core owns, from the new copy's kit, by the one process that writes it for a new project too (converge.mjs, beside this file; #1083): they report and fail nothing (core-changes/projects.md of the core, "Nothing locks a project"). It commits and pushes nothing: the session that runs it reviews the diff and opens the PR,
// which, a pure sync, its merger checks with `scripts/pure-sync.mjs` (floor rule 8). Git, tar, gh where it asks whose
// account holds the repository (releases.mjs, hostAccount), Node's own modules and, for workflows,
// the locked YAML reader. The core's address:
// core-address.mjs, beside this file. Where the line says a library carries the core, it syncs nothing: the library's
// own repository does (kinds/repositories.md).
// Last line: yes
// Done: stop --entries before local writes on an incomplete or dirty checkout, unsafe entry,
// unverified copy or writer, unreadable workflow or required call change.
// Stop before writing when manifest history or a pin comparison cannot be read.
// For --require-install, check the repository and visibility before either target install.
// Stop before replacement unless both target installs are confirmed.
// Stop before moving calls or writing the kit unless both copy installs are confirmed.
// Refuse success on unreadable calls or a failed kit write.
//
//   node core/scripts/sync.mjs              to the newest of what the project follows: the core's main at its newest
//                                           commit whose checks all passed (greenMain), or its newest
//                                           release where it follows the releases (releases.mjs, beside this file),
//                                           unless that release changes nothing the project takes (staysAt there)
//   node core/scripts/sync.mjs <full SHA>   to that commit of the core's main, whatever the project follows; at the
//                                           pin the copy stands at, it moves nothing and does all else a sync does,
//                                           what it asks since the pin before and every report (samePin; #1246)
//
//   node <target clone>/scripts/sync.mjs --entries <full SHA>
//      On a clean existing installation prepare just the copy, manifest pin and existing entry blocks.
//      Report remaining changes without running the steps' writers. See setup/reference-adoption.md.
//   node <target clone>/scripts/sync.mjs --require-install <full SHA>
//      Full update including workflow calls, with fresh installs in both checkouts.
//      Leave the steps' separate proposals for later. See setup/reference-adoption.md.
//
// The first copy: a project with its manifest written and no copy yet runs this file from a clone of the core's main
// (`node <the clone>/scripts/sync.mjs`, a full SHA after it for another commit), and the copy is written at the commit its
// manifest's "Core:" line names, that line moved if a SHA was given. A project that follows the core's releases runs
// it from a clone at a release, so that nothing newer than one runs in its sessions (README.md, point 1).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { RETRIED } from "./removal-retries.mjs";
import { CORE, CORE_SOURCE } from "./core-address.mjs";
import { copyTree, coreIsFolder, entries, recordModes } from "./copy-tree.mjs";
import { BLOCKS } from "./core-owned.mjs";
import { CORE_ROOT, coreText, ownText } from "./own-read.mjs";
import { liesOutside } from "./guards.mjs";
import { LONGEST } from "./yaml-keys.mjs";
import { rewritePins, workflowPins } from "./workflow-pins.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { readCore } from "./core-path.mjs";
import { READ_MOST, ownFiles } from "./own-files.mjs";
import { EVERY, INSTALLS, everyInstall, guardedStep, installed, notInstalled } from "./packages.mjs";
import { started } from "./started.mjs";
import { NOTES, ReleaseHistoryError, absentRef, asksLeft, fetchCore, followsOf, gitDirOf, greenMain, hostSaid, inBare, jumped, newestRelease, pinAncestor, pinOnLine, pinsBefore, plainEnv, releasesIn, staysAt, untar } from "./releases.mjs";
import { FOLDER } from "./sync-notes.mjs";
import { writersGiven } from "./step-checks-modules.mjs";
import { lookOnlyOnPath } from "./workflow-run.mjs";
import { guardProcess, SAFE } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
import { privateOf } from "./host-private.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

// (git, started here in the project's own clone, on a branch that may hold anything, is looked for on the PATH alone,
// as are the programs what it imports starts in this process: workflow-run.mjs)
lookOnlyOnPath();

// (the core's main and its releases, fetched into a bare repository of its own, which every call names outright, with
// git's own variables that point elsewhere left out: releases.mjs)
const entriesOnly = process.argv.slice(2).includes("--entries");
const requireInstall = process.argv.slice(2).includes("--require-install");
const option = requireInstall ? "--require-install" : entriesOnly ? "--entries" : null;
const git = (args, tmp) => inBare(tmp, args).trim();
class Failure extends Error {}
const fail = msg => { throw new Failure(msg); };

// What a sync prints for its pull request's description, each a script of the new copy with its arguments (`kits`:
// the folder of the earlier starter kits, beside the bare repository of the core; `old`, the copy's pin before): the
// steps not done, the differences from a fresh start, where the inbox is, what the labels lack, the steps read on the host (host.mjs; #1092), the
// packages gone stale (held.mjs; #1095), the owner's settings
// where one is new since `old`, what the project holds twice or against the core (#1087), the commits the default branch holds under an address that is no no-reply one, where the check of it is new (#460, point 2), the line that lists what the sync's own paths outside the copy call for, the
// pins of the project's workflows above all (reading.mjs, by which the description check reads that line), then what the
// steps' writers wrote, set aside in a stash for a pull request of its own after the sync's, which stays pure (steps.mjs
// --write --aside; #1091), and last the line attached.mjs prints.
// (`old` null, where the pin before cannot be read: every setting only the owner gives, as at the first copy)
export const REPORTS = (kits, old, writers = []) => [["steps.mjs", ...writers], ["fresh.mjs", "--older", kits], ["inbox.mjs"], ["labels.mjs"], ["host.mjs"], ["held.mjs"], ["owner-settings.mjs", ...(old ? ["--since", old, "--fetched", path.dirname(kits)] : []), "--report"], ["twice.mjs", "--fetched", path.dirname(kits), ...(old ? ["--since", old] : [])], ["history-addresses.mjs", ...(old ? ["--since", old, "--fetched", path.dirname(kits)] : [])], ["reading.mjs", "builder", "--changed", "HEAD", "--line"], ["steps.mjs", "--write", "--aside", ...writers], ["attached.mjs", "--line", "--fetched", path.dirname(kits)]];

// Where the copy stands, as the manifest's "Core:" line names it (kinds/repositories.md; core-path.mjs); null, said,
// where a library carries the core, which is synced in the library's own repository.
function ownCopy(text) {
  const line = readCore(text);
  if (line.wrong) fail(line.wrong);
  // (the copy is written where the path leads, so no folder on the way is a link, which could lead out of the project)
  const parts = line.path?.split("/").filter(Boolean) ?? [];
  for (let i = 1; i <= parts.length; i++) {
    let st = null;
    try { st = fs.lstatSync(parts.slice(0, i).join("/")); } catch { break; } // (not there yet: nothing further is either)
    if (st.isSymbolicLink()) fail(ownMend`${parts.slice(0, i).join("/")}, on the way to the copy's path ${line.path}, is a link, which could lead out of the project. Mend: make it a folder of the project's own, or name another path in the "Core:" line`);
  }
  if (line.form === "copied") return line;
  if (requireInstall) fail(ownMend`No copy to update here. Mend: use the repository holding the copy`);
  console.log(`the core here is the one the library at ${line.library} carries, at that library's pin: it is synced in the library's own repository, and reaches this one when this repository takes the library at a newer version (kinds/repositories.md). Nothing to sync here.`);
  return null;
}

// How many people the host lets write, where the session that syncs passed it (`--writers <n>`, after or without the
// SHA), as the arguments the steps take, else none: the steps then ask where they cannot place teams.md (#2265, point 2).
export const writersAsked = (argv = process.argv) => {
  const n = writersGiven(argv);
  return n === null ? [] : ["--writers", String(n)];
};

// Keep the flag first so a reader predating this option refuses it as a bad SHA.
function upgradeTarget(first) {
  const [flag, pin, ...rest] = process.argv.slice(2);
  const valid = !rest.length || (rest.length === 2 && rest[0] === "--writers" && writersAsked().length);
  if (first || flag !== option || !valid || !/^[0-9a-f]{40}$/.test(pin)) {
    fail(ownMend`${option} needs an existing copy and a full SHA. Mend: use the target checkout's scripts/sync.mjs ${option} <full SHA> [--writers <n>] for an upgrade, or the starter kit for a first copy`);
  }
  return { pin, release: "" };
}

// The commit the copy moves to and the release it is, if one (" (release-N)", or ""): the SHA given, the pin the
// manifest names for the first copy, or the newest of what the project follows; null, said, where there is nothing to
// sync.
function targetOf({ manifest, text, old, first, at }, tmp) {
  if (option) return upgradeTarget(first);
  const given = process.argv.slice(2), w = given.indexOf("--writers");
  const arg = (w < 0 ? given : given.filter((_, i) => i !== w && i !== w + 1))[0];
  if (arg && !/^[0-9a-f]{40}$/.test(arg)) fail(ownMend`the commit given is no full SHA. Mend: give the core's commit as its 40 hex characters (git rev-parse <it>), or give none to take what the manifest follows`);
  const pin = arg ?? (first ? old : null);
  if (pin) return { pin, release: "" };
  const follows = followsOf(text, hostSaid()) ?? fail(ownMend`${manifest} does not say what the project follows: its *follows* row is \`main\` or \`releases\`, once, or left out where the owner's account is read: its one row, or the repository's own account where the host says a person holds it. Mend: write the manifest's *follows* row once, as \`main\` or \`releases\`, taking out any other`);
  if (follows === "main") return greenToTake({ old, at }, tmp);
  return releaseToTake({ text, old, at }, tmp);
}

// The newest commit of the core's main whose checks all passed, where the project follows main (releases.mjs,
// greenMain; floor rule 12, #733); null, said, where none has passed or the copy is past it already.
function greenToTake({ old, at }, tmp) {
  const green = greenMain(tmp);
  console.log(green.said);
  if (!green.sha) { console.log("nothing to sync until one has (a full SHA takes a commit of its main)"); return null; }
  if (old && green.sha !== old && pinAncestor(green.sha, old, tmp)) { console.log(`${at} at ${old.slice(0, 7)} is past it already: nothing to sync`); return null; }
  return { pin: green.sha, release: "" };
}

// The core's newest release, where the project follows the releases; null, said, where it brings nothing to sync.
function releaseToTake({ text, old, at }, tmp) {
  const newest = newestRelease(old, tmp);
  if (!newest) { console.log("the core has cut no release yet: nothing to sync (a full SHA takes a commit of its main)"); return null; }
  if (!newest.moved) { console.log(`${at} is at or past the core's newest release, ${newest.name} (${newest.sha.slice(0, 7)}): nothing to sync`); return null; }
  if (staysAt(old, text, tmp)) { console.log(`the core's newest release, ${newest.name} (${newest.sha.slice(0, 7)}), changes nothing this project takes since ${old.slice(0, 7)}, the release before it: ${at} stays there, nothing to sync until the next release (README.md, point 1; a full SHA takes it all the same)`); return null; }
  return { pin: newest.sha, release: ` (${newest.name})` };
}

const workflowFile = f => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f);

// The host reads decoded uses, but the sync rewrites literal addresses and
// core.yml checks them outside comments. Require both readings to agree on
// all calls before trusting the comparison, even for quoted or escaped YAML.
function checkedCalls(src) {
  let yaml;
  try { yaml = parseYaml(src, { strict: true }); } catch { return null; }
  const prefix = `${CORE}/.github/workflows/`.toLowerCase();
  const text = src.replace(/#.*$/gmu, "");
  const exact = new RegExp(`(?<![^\\s"'])${CORE_SOURCE}/\\.github/workflows/[A-Za-z0-9._-]+\\.ya?ml@[0-9a-f]{40}(?=$|[\\s"',}\\]])`, "g"); // --entries still requires the spelling core.yml checks.
  if (text.replace(exact, "").toLowerCase().includes(prefix)) return null;
  const decoded = [];
  for (const job of Object.values(yaml.jobs ?? {})) {
    const uses = job?.uses;
    if (uses === undefined) continue;
    if (typeof uses !== "string") return null;
    if (uses.trim().toLowerCase().startsWith(prefix)) decoded.push(uses);
  }
  const literal = text.match(exact) ?? [];
  return JSON.stringify(decoded.sort()) === JSON.stringify(literal.sort()) ? text : null;
}

// Where one workflow calls both the queue proof and its consumer, their contract
// requires the same pin (#750). A standalone call has no such dependency.
const reviewCalls = ["queue-only.yml", "security-review.yml"];
function dependencies(calls) {
  const called = new Set(calls.map(call => call.name));
  const linked = reviewCalls.every(name => called.has(name));
  return name => (linked && reviewCalls.includes(name) ? reviewCalls : [name]).map(file => `.github/workflows/${file}`);
}

// Each call to a core workflow whose workflow changed between its pin and `pin`, moved to `pin`: { moved, unread }, the
// calls moved and the workflows not read. A call's pin is read from the project's main where main holds that call at one
// pin (`onMain`), so a sync pull request synced again, to a newer commit, writes what a sync from main straight to it
// writes: a call an earlier run on the branch moved, whose workflow is the same at main's pin and `pin`, goes back to
// main's pin, and one whose workflow changed since main's goes to `pin`, whatever the branch holds (#1361, point 24).
// A workflow is read as the steps read it (`own`: own-files.mjs): one that is no regular file of the project's own, a
// link that leads out among them, is left as it is, named, and never written through.
export function moveCalls(pin, tmp, own, onMain = mainCalls(), write = true) {
  const moved = [], unread = [];
  for (const p of own.listed.filter(workflowFile)) {
    const file = p.slice(".github/workflows/".length), raw = own.read(p, true);
    const calls = workflowPins(raw);
    if (!calls || (!write && checkedCalls(raw) === null)
      || ownText(p, { linked: false, single: true, bound: READ_MOST }) !== raw) { unread.push(p); continue; }
    const main = onMain(p);
    if (main === null) { unread.push(p); continue; }
    const paths = dependencies(calls);
    const out = rewritePins(raw, calls, ({ name, sha }) => {
      const from = main.get(name)?.size === 1 ? [...main.get(name)][0] : sha;
      let same = false;
      try { git(["diff", "--quiet", from, pin, "--", ...paths(name)], tmp); same = true; } catch {}
      const to = same ? from : pin;
      if (to === sha) return sha;
      moved.push(`${file}: ${name} ${sha.slice(0, 7)} -> ${to.slice(0, 7)}${to === pin ? "" : ", as main holds it, its workflow the same there and at the new pin"}`);
      return to;
    });
    if (write && out !== raw) fs.writeFileSync(p, out);
  }
  if (write && unread.length) {
    if (requireInstall) fail(ownMend`The full upgrade could not read all workflow calls. Mend: discard this clone and resolve the unread workflows under review`);
    if (!installed("yaml")) console.log(notInstalled("yaml"));
    console.log(ownMend`Workflows not read in the checkout or on main, their calls left alone: ${unread.join(", ")}. Mend: check the selected main and use regular YAML workflows up to ${LONGEST} characters with direct literal calls at full pins and reconcile the pins under review`);
  }
  return { moved, unread };
}

// Take one snapshot for the whole run. A missing ref or file permits the branch's pins.
// A failed read must never silently choose another source, especially for --entries.
function mainCalls(report = console.log) {
  const refs = ["refs/remotes/origin/main", "refs/heads/main"];
  const env = { ...plainEnv(), GIT_NO_LAZY_FETCH: "1" };
  const read = (...args) => gitSync([...SAFE, "--no-replace-objects", "--literal-pathspecs", ...args],
    { env, encoding: "utf8", maxBuffer: READ_MOST, timeout: 5000 });
  const list = read("for-each-ref", "--format=%(refname) %(objecttype) %(objectname)", ...refs);
  if (list.status !== 0 || list.error || list.stderr) return () => null;
  const lines = list.stdout.split("\n");
  for (const ref of refs) {
    const row = lines.find(line => line.startsWith(`${ref} `));
    if (!row) {
      if (absentRef(read, ref)) continue;
      return () => null;
    }
    const commit = / commit ([0-9a-f]{40}|[0-9a-f]{64})$/u.exec(row)?.[1];
    if (!commit) return () => null;
    report(`Workflow pins use local ${ref} at ${commit}. Upstream freshness is unverified. If it is out of date, start again from an up-to-date clone.`);
    return file => callsAt(read, commit, file);
  }
  return () => new Map();
}

function callsAt(read, commit, file) {
  const entry = read("ls-tree", "-z", "-l", "--full-tree", commit, "--", file);
  if (entry.status !== 0 || entry.error) return null;
  const calls = new Map();
  if (!entry.stdout) return calls;
  const blob = /^(?:100644|100755) blob ([0-9a-f]+) +(\d+)\t([^\0]*)\0$/u.exec(entry.stdout);
  if (!blob || blob[3] !== file || Number(blob[2]) > READ_MOST) return null;
  const data = read("cat-file", "blob", blob[1]);
  if (data.status !== 0 || data.error) return null;
  const pins = workflowPins(data.stdout);
  if (!pins) return null;
  for (const { name, sha } of pins) calls.set(name, (calls.get(name) ?? new Set()).add(sha));
  return calls;
}

// What the sync moved (the copy, the manifest's line and the workflow calls): the files counted are the copy's, the
// core's trees at the two pins without the folders each keeps to itself (`KEPT` in copy-tree.mjs), which the sync never
// writes (#1361, point 7).
function sayMoved({ at, old, pin, release, manifest, moved, source }, tmp) {
  const changed = git(["diff", "--stat", "--format=", copyTree(old, tmp), copyTree(pin, tmp)], tmp).split("\n").pop() || "no files";
  if (source) console.log(source);
  console.log(`${at} ${old.slice(0, 7)} -> ${pin.slice(0, 7)}${release} (${changed.trim()}); ${manifest} moved.`);
  if (entriesOnly) console.log("The entries-only upgrade leaves workflow calls unchanged.");
  else console.log(moved.length
    ? `Workflow calls moved before rendering the kit:\n  ${moved.join("\n  ")}`
    : "The pin comparison changed no existing calls. The kit may still update its own workflows.");
}

// What a sync from `old` to `pin` asks of the project beyond the copy, and whether it jumps past two releases. An entry
// whose step the new copy reads done here is given by its lead alone, the rest in full (#1264, point 2).
function sayAsks({ at, dir, old, pin, jump }, tmp) {
  // What this sync asks of the project beyond the copy: the entries the core's sync notes gained between the two pins.
  // (A pin from before the notes gives every entry. Where the entries cannot be read, it says so: never an all-clear.)
  // (an entry whose step says it asks nothing of what stands stays in the notes and is left out here, counted: #1094)
  const read = asksLeft(old, pin, tmp), asks = read?.asks ?? null, left = read?.quiet ?? 0;
  const done = asks?.length ? doneHere(dir) : null;
  const lead = l => /^- \*\*([^*]+?)\.\*\*/u.exec(l)?.[1], given = (asks ?? []).map(l => done?.has(lead(l)) ? `- ${lead(l)}: done here, as its step reads.` : l);
  const brief = given.filter((l, i) => l !== asks[i]).length, briefly = brief ? ` Each of the ${brief} whose step reads done here (\`${at}scripts/steps.mjs\`) is given by its lead alone.` : "";
  const besides = left ? ` (${left} ${left === 1 ? "entry that asks" : "entries that ask"} nothing of what stands ${left === 1 ? "is" : "are"} left out here; ${left === 1 ? "it stands" : "they stand"} in ${at}${FOLDER}/.)` : "";
  console.log(asks === null
    ? `What this sync asks of the project beyond the copy could not be read: read the entries of ${at}${FOLDER}/ newer than the old pin.`
    : asks.length
      ? `This sync asks more of the project than the copy (${at}${NOTES}). Not in this PR, a pure sync: do each in a PR of its own once this one is merged, or file it for the queue where it is large.${briefly}${besides}\n${given.join("\n")}`
      : `This sync asks nothing of the project beyond the copy (${at}${NOTES}).${besides}`);
  // (a jump past two releases makes the next reading of the project against the core whole: #464)
  if (jump) console.log(`This sync jumps from a copy older than the core's last two releases, so the project is read against the core whole again (${at}tasks/core-reading.md, "A project is read against the core once, then for what each release changes"): once this pull request is merged, take checks/core-reading.json out in a pull request of its own, and the step that reads it asks the whole reading.`);
}

// Prepare both the earlier kits and the jump report before writing. Once the pin moves,
// a retry following releases can find nothing to sync and skip both.
function syncHistory(manifest, old, pin, tmp) {
  const pins = pinsBefore(manifest, pin, tmp), before = old === pin ? pins[0] ?? null : old;
  const releases = releasesIn(tmp);
  const kits = path.join(tmp, "kits");
  for (const sha of new Set([old, ...pins, ...releases.map(r => r.sha)])) {
    const to = path.join(kits, sha);
    fs.mkdirSync(to, { recursive: true });
    try { untar(to, inBare(tmp, ["archive", sha, "setup/template"], { encoding: "buffer", maxBuffer: 1 << 28 })); }
    catch { fs.rmSync(to, { recursive: true, force: true, ...RETRIED }); } // (a commit from before the starter kit: no kit to compare)
  }
  return { kits, before, jump: before && jumped(before, tmp, releases) };
}

// Every step not done, a standing one too, every difference from a fresh start, where the owner's inbox is and what its
// labels and openers lack, as the new copy reads them, and then whether the core is attached (#1081); for the sync PR's description. (A copy from before these scripts has neither: nothing is said of them.)
function report(at, dir, kits, old) {
  console.log("For the sync PR's description (each a task, none in this PR; nothing waits on them):");
  if (option) console.log("The steps' writers did not run. Review outstanding steps and integrations separately. All required checks and reviews still apply.");
  for (const [script, ...args] of REPORTS(kits, old, writersAsked())) {
    if (!option || !args.includes("--write")) reportOf(at, dir, script, args);
  }
}

// What one script of the new copy prints for the sync PR's description; nothing where the copy has no such script.
function reportOf(at, dir, script, args) {
  if (!fs.existsSync(path.join(dir, "scripts", script))) return;
  // (each given ten minutes, so that none can hold the sync. Of what it writes to stderr only its own "FAIL:" lines are
  // printed, which name no path of the machine: a crash's trace would, and this goes into a PR's description)
  const r = spawnSync(process.execPath, [path.join(dir, "scripts", script), ...args], { encoding: "utf8", timeout: 600000, maxBuffer: 1 << 26 });
  const said = String(r.stderr ?? "").split("\n").filter(l => l.startsWith("FAIL:")).join("\n");
  const text = `${r.stdout ?? ""}${said}`.trim() || (r.status === 0 ? `${at}scripts/${script} said nothing` : "");
  if (text) console.log(text);
  if (r.error?.code === "ETIMEDOUT") console.log(`${at}scripts/${script} was stopped after ten minutes: run it again by itself`);
  else if (r.status !== 0 && !said) console.log(`${at}scripts/${script} failed: run it again by itself to see why`);
}

// A clean status can hide skipped or assumed-unchanged files. Require the
// ordinary tracked state (H) and the same paths the project reader saw.
function completeCheckout(listed, cwd = ".") {
  const inventory = gitSync(["ls-files", "-v", "-z", "--cached"], { cwd, encoding: "utf8", maxBuffer: 1 << 28 });
  if (inventory.status !== 0) return false;
  const remaining = new Set(listed);
  for (const row of inventory.stdout.split("\0")) {
    if (row && (!row.startsWith("H ") || !remaining.delete(row.slice(2)))) return false;
  }
  return remaining.size === 0;
}

function checkUpgrade({ dir, old, pin, own, manifest }, tmp) {
  for (const file of [manifest, ...BLOCKS.filter(f => own.listed.includes(f))]) {
    if (ownText(file, { linked: false, single: true, bound: READ_MOST }) === null) fail(ownMend`${option} cannot update ${file} safely. Mend: use a regular file with no links within the size limit`);
  }
  if (!pinOnLine(old, pin, tmp)) fail(ownMend`${option} needs an upgrade. Mend: choose the current pin or a later commit on its line`);
  const status = gitSync(["--no-optional-locks", "status", "--porcelain"]), repo = gitDirOf(".");
  if (status.status !== 0 || status.stdout.length || !coreIsFolder("HEAD", repo, dir)
      || entries(`HEAD:${dir}`, repo) !== entries(copyTree(old, tmp), tmp)) {
    fail(ownMend`${option} needs a clean project with its exact pinned copy. Mend: use a clean clone and verify the copy against the manifest's pin`);
  }
  if (!completeCheckout(own.listed)) fail(ownMend`${option} needs a complete checkout. Mend: use a full clean clone with every tracked file present and checked by Git`);
  if (requireInstall) prepareTarget(pin, old);
  else checkEntries(pin, own, tmp);
}

// An entries-only upgrade needs the same limited writer and no call changes.
function checkEntries(pin, own, tmp) {
  let writer;
  try { writer = git(["show", `${pin}:scripts/converge.mjs`], tmp); } catch { /* no writer at an old pin */ }
  if (writer !== coreText("scripts/converge.mjs").replaceAll("\r\n", "\n").trim()) {
    fail(ownMend`the target's kit writer differs. Mend: run --entries from a checkout of that pin supporting it`);
  }
  if (own.listed.some(workflowFile) && (!liesOutside(".", CORE_ROOT) || !installed("yaml"))) {
    fail(ownMend`--entries needs the target checkout's YAML reader. Mend: in the separate trusted target checkout, run ${guardedStep("scripts/install.mjs")}, then use that checkout's scripts/sync.mjs from the project root`);
  }
  const { moved, unread } = moveCalls(pin, tmp, own, undefined, false);
  if (moved.length || unread.length) fail(ownMend`--entries cannot resolve workflow calls (${[...moved, ...unread].join(", ")}). Mend: check unread workflows, use the core's exact address and full SHA, and reconcile required pins with the ordinary sync under review`);
}

// The calling process keeps its original imports after replacing a copy.
// Start outside the project at the reviewed target and prepare its readers first.
function prepareTarget(pin, old) {
  const read = (...args) => gitSync(["--no-optional-locks", ...args], { cwd: CORE_ROOT, encoding: "utf8" });
  const head = read("rev-parse", "--verify", "HEAD"), status = read("status", "--porcelain");
  if (pin === old || !liesOutside(".", CORE_ROOT) || !liesOutside(CORE_ROOT, ".")
      || head.status !== 0 || head.stdout.trim() !== pin || status.status !== 0 || status.stdout
      || !completeCheckout(ownFiles(CORE_ROOT).listed, CORE_ROOT)) {
    fail(ownMend`--require-install needs a separate clean checkout of the new pin. Mend: start from fresh complete clones and run the reviewed target's sync from the project root`);
  }
  if (process.env.CORE_PACKAGES_UNREACHED === "1") fail(ownMend`The job already reported a failed fetch. Mend: resolve that failure before preparing the update`);
  const host = privateOf(process.cwd());
  if (typeof host.private !== "boolean") kitFailure(host.reason);
  installRequired(CORE_ROOT, pin, "target");
  // From here on no reader may silently repair a missing install (#1093).
  process.env.CORE_PACKAGES_UNREACHED = "1";
}

// Read only the exact lock's bounded result from its own invocation. A zero
// exit alone, diagnostic prose, extra lines or interrupted delivery prove nothing.
function installRequired(dir, pin, stage) {
  const script = path.join(dir, "scripts", "install.mjs");
  for (const name of EVERY) {
    const lock = `${INSTALLS[name]}/package-lock.json`;
    const r = spawnSync(process.execPath, [script, "--required", name], { encoding: "utf8", timeout: 660000, maxBuffer: 4096 });
    const results = ["installed", "fetch installed", "refused", "failed", "unknown", "incomplete",
      "fetch fetch", "fetch failed", "fetch unknown", "fetch incomplete"];
    const result = !r.error && !r.signal && !r.stderr && results.find(s => r.stdout === `${lock} ${s}\n`);
    const success = result === "installed" || result === "fetch installed";
    const outcome = result && r.status === (success ? 0 : 1) ? result : "unconfirmed";
    console.log(`Install ${pin} ${stage} ${lock} ${outcome}`);
    if (outcome === "fetch fetch") fail(ownMend`The registry did not answer twice. Mend: file the fetch fault and discard this proposal before further use`);
    if (!success || r.status !== 0) fail(ownMend`The required install was not proved. Mend: discard the disposable clones and resolve the reported install before further use`);
  }
}

function installAndMove(dir, pin, tmp, own) {
  if (requireInstall) installRequired(dir, pin, "copy");
  else install(dir);
  if (entriesOnly) return { moved: [], source: undefined };
  // Keep the selected ref with the move report until the required write is confirmed.
  let source;
  const onMain = requireInstall ? mainCalls(line => { source = line; }) : undefined;
  const { moved } = moveCalls(pin, tmp, own, onMain);
  return { moved, source };
}

function sync(tmp) {
  const manifest = "core-manifest.md";
  // (read as the steps read it: own-files.mjs; one that is no regular file of the project's own is none)
  let own;
  try { own = ownFiles("."); } catch { fail(ownMend`it was not run from a project's root, a git repository, beside ${manifest}. Mend: change to the folder of the project's clone that holds ${manifest}, and run it there`); }
  const text = own.read(manifest, true);
  if (text === null) fail(ownMend`${manifest} is not read here: it was not run from a project's root beside ${manifest}, a regular file of the project's own of at most ${READ_MOST} bytes. Mend: change to the folder of the project's clone that holds ${manifest}, and run it there`);
  const line = ownCopy(text);
  if (!line) return;
  const at = line.path, dir = at.slice(0, -1), old = line.pin, lineRe = new RegExp(`^Core: ${CORE} at ([0-9a-f]{40}), copied whole under `, "m");
  const first = !fs.existsSync(dir); // (the first copy: the manifest is written, the copy not yet)

  fetchCore(tmp);
  const target = targetOf({ manifest, text, old, first, at }, tmp);
  if (!target) return;
  const { pin, release } = target;
  if (!pinOnLine(pin, "refs/heads/main", tmp)) fail(ownMend`${pin} is not a commit of the core's main. Mend: give a commit the core's main holds (git log origin/main in a clone of the core), or give none to take what the manifest follows`);
  if (option) checkUpgrade({ dir, old, pin, own, manifest }, tmp);
  const history = first ? null : syncHistory(manifest, old, pin, tmp);
  if (pin === old && !first) { samePin({ at, dir, pin, manifest }, tmp, history); return; }

  fs.rmSync(dir, { recursive: true, force: true, ...RETRIED });
  fs.mkdirSync(dir, { recursive: true });
  untar(dir, inBare(tmp, ["archive", pin], { encoding: "buffer", maxBuffer: 1 << 28 }));
  fs.writeFileSync(manifest, text.replace(lineRe, line => line.replace(old, pin)));
  recordModes(dir, pin, tmp);
  const moves = installAndMove(dir, pin, tmp, own);
  if (first) { console.log(`${at} written at ${pin.slice(0, 7)}, the first copy; ${manifest} names it.`); converge(dir, null, true); reportOf(at, dir, "owner-settings.mjs", ["--report"]); return; }
  const { kits, jump } = history;
  converge(dir, kits, false, () => sayMoved({ at, old, pin, release, manifest, ...moves }, tmp));
  sayAsks({ at, dir, old, pin, jump }, tmp);
  report(at, dir, kits, old);
}

// A sync at the pin the copy stands at already: it moves nothing, and does all else a sync does, for the sync's pull
// request (#1246, point 1). A copy an older sync script moved got from it the copy and the pins alone, so this run,
// which the sync notes ask for once, gives what that script did not: the packages, the core's files and parts, what
// the sync asks since the pin before, read from the project's own history of its manifest, and every report.
function samePin({ at, dir, pin, manifest }, tmp, { kits, before, jump }) {
  console.log(`${at} is already at ${pin}: nothing to move`);
  recordModes(dir, pin, tmp);
  install(dir);
  converge(dir, kits);
  if (before) sayAsks({ at, dir, old: before, pin, jump }, tmp);
  else console.log(`The pin before ${pin.slice(0, 7)} could not be read from the history of ${manifest} (no commit of it names another pin of the core's main), so what the last sync asks beyond the copy is not listed: read the entries of ${at}${FOLDER}/ dated on or after the day of the project's sync before it, and every setting only the owner gives is listed below.`);
  report(at, dir, kits, before);
}

function kitFailure(reason = "") {
  if (reason === "origin") fail(ownMend`The project origin could not be resolved. Mend: discard the clones and use a clone whose origin identifies the project on github.com`);
  if (reason === "visibility") fail(ownMend`Repository visibility is unknown. Mend: discard the clones and restore host access or set CORE_PRIVATE to the independently verified host answer, true or false`);
  if (reason === "generation") fail(ownMend`Kit generation failed. Mend: discard the clones and check the project inputs and write permissions privately`);
  fail(ownMend`The kit write is unconfirmed. Mend: discard the clones and investigate the writer process privately before further use`);
}

// Neither a process exit alone nor diagnostic text identifies a writer result.
function confirmKit(r) {
  if (!r.signal && !r.error) {
    if (r.status === 0 && r.stderr === "written" && r.stdout?.trim()) return;
    if (r.status === 1 && r.stdout === "") kitFailure(r.stderr);
  }
  kitFailure();
}

// What the core owns, written from the new copy's own kit by the one process (#1083; converge.mjs, beside this file),
// with the earlier kits by which it knows a file of the core's that carries no mark yet; a copy from before it has none.
// What it leaves as the project's it says, for the sync PR's description; where it refuses, it says why and the mend.
// At the first copy (`first`) it writes the project's own files the kit writes too, where they are not there. Where
// the process refused, the sync says so in a line of its own and exits 1: the copy moved, the core's files did not.
function converge(dir, kits, first = false, reportMoves = () => {}) {
  const script = path.join(dir, "scripts", "converge.mjs");
  // The move report includes project paths. Keep it private on required write failures.
  if (!requireInstall) {
    reportMoves();
    if (!fs.existsSync(script)) return;
  }
  // Even an empty CONVERGE_BASE makes a check take precedence over --write.
  const env = requireInstall
    ? Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "CONVERGE_BASE"))
    : process.env;
  const args = [script, entriesOnly ? "--write-entries" : "--write", ...(kits ? ["--older", kits] : []), ...(first ? ["--first"] : [])];
  if (requireInstall) args.push("--kit-result");
  const r = spawnSync(process.execPath, args, { env, encoding: "utf8", timeout: 600000, maxBuffer: 1 << 26 });
  if (requireInstall) {
    confirmKit(r);
    reportMoves();
  }
  const said = `${r.stdout ?? ""}${String(r.stderr ?? "").split("\n").filter(l => l.startsWith("FAIL")).join("\n")}`.trim();
  console.log(said || `${dir}/scripts/converge.mjs failed: run it again by itself to see why`);
  if (r.status !== 0) {
    if (entriesOnly) console.log(ownMend`FAIL the entry update failed after the copy was prepared. Mend: resolve the refusal above and retry --entries from a clean clone`);
    else console.log(ownMend`FAIL the core's files and parts were not written: the one process refused, as it says above, though ${dir}/ moved. Mend: make the mend it names, then run \`node ${dir}/scripts/sync.mjs <the manifest's pin>\` again, which at the same pin moves nothing and writes them, and commit what it writes in this pull request.`);
    process.exitCode = 1;
  }
}

// The leads of the steps the new copy reads done in the project, after the one process wrote what the core owns
// (steps.mjs --done; #1264, point 2), or null where it cannot say: a copy from before it, or the steps not read.
function doneHere(dir) {
  const script = path.join(dir, "scripts", "steps.mjs");
  if (!fs.existsSync(script)) return null;
  const r = spawnSync(process.execPath, [script, "--done"], { encoding: "utf8", timeout: 600000, maxBuffer: 1 << 26 });
  try { const leads = JSON.parse(r.stdout); return r.status === 0 && Array.isArray(leads) ? new Set(leads.map(String)) : null; } catch { return null; }
}

// The new copy's packages, installed from its lock file by its own install script, into its .packages/node_modules/,
// which git does not track (#654); a copy from before it has none. One that fails twice leaves the copy written and says so, with the
// command to run again: the sync's pull request holds the copy alone, and no registry's silence fails it.
export function install(dir) {
  const script = path.join(dir, "scripts", "install.mjs");
  if (!fs.existsSync(script)) return;
  // (every install of the copy's, the parser's too, for the session that works in the project: #719)
  const r = spawnSync(process.execPath, [script, ...everyInstall(dir)], { encoding: "utf8" });
  process.stdout.write(r.stdout ?? "");
  if (r.status !== 0) console.log(ownMend`note the copy is written, but its packages are not installed (the installer's own words are left out of this note: a line of them can name a path on this machine; to read them, run the command below). Mend: none is needed for the checks, which install them themselves before they read (#1093); to install them now, run ${guardedStep(path.relative(process.cwd(), script))}`);
}

// The core is fetched into a temporary folder, removed however the sync ends.
if (started(import.meta.url)) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "core-sync-"));
  try {
    sync(tmp);
  } catch (e) {
    const unexpected = requireInstall ? ownMend`The update could not be verified. Mend: discard these clones and check the inputs and setup privately` : e.stack;
    console.error(`FAIL: ${e instanceof Failure || e instanceof ReleaseHistoryError ? e.message : unexpected}`);
    process.exitCode = 1;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, ...RETRIED });
  }
}
