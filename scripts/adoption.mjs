// Taking the core, measured (core-changes/releases.md, "Taking the core is measured at each release"; #1113): the two
// numbers of a commit of the core, each beside the newest release's, run from a clone of the core. First, the seconds
// from an empty repository to the copy's verdict, the starter kit of that commit run in one (its init.mjs, which ends
// with attached.mjs; at a commit whose kit does not, attached.mjs run after it, timed too); second, the bytes a builder
// reads at its start, as that commit's size.mjs counts them. Each commit is run from a worktree of this clone, so its
// own scripts are what is timed. It writes nothing in the clone but the worktrees it takes out again. It fails where
// the commit's verdict is not `attached: yes`, or the run passes ten minutes; a number that grew past the newest
// release's it names, and fails nothing on it. Git and Node's own modules only.
//
//   node scripts/adoption.mjs [--at <commit>] [--against <commit>]
//       --at       the commit measured; left out, this clone's HEAD
//       --against  the commit it stands beside; left out, the newest release before the commit measured, and none
//                  where there is none
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { namedReleases, past, plainEnv } from "./releases.mjs";
import { started } from "./started.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const LIMIT = 600;
const git = (args, cwd = ROOT) => execFileSync("git", args, { cwd, env: plainEnv(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
// (a login of the GitHub form that names no one: the kit asks for one)
const OWNER = "an-owner";

// The verdict and the builder's bytes in what a run printed: the first line that opens "attached:", and the count of the
// size script's line for the role builder; each null where there is none.
export const verdictOf = text => /^attached: .*$/mu.exec(String(text))?.[0] ?? null;
export const bytesOf = text => Number(/^.*what the role builder reads at its start \([^)]*\): (\d+) bytes/mu.exec(String(text))?.[1]) || null;

// The two numbers of the commit `sha`, its kit run in an empty repository under `tmp`: { sha, seconds, verdict, bytes,
// wrong }, `wrong` saying what could not be run.
export function measure(sha, tmp) {
  const tree = path.join(tmp, `core-${sha.slice(0, 12)}`), project = path.join(tmp, `project-${sha.slice(0, 12)}`);
  git(["worktree", "add", "-q", "--detach", tree, sha]);
  try {
    fs.mkdirSync(project);
    git(["init", "-q", "-b", "main"], project);
    const node = (args, cwd, timeout) => spawnSync(process.execPath, args, { cwd, encoding: "utf8", timeout: timeout * 1000, maxBuffer: 1 << 26 });
    const start = Date.now();
    const kit = node([path.join(tree, "scripts", "init.mjs"), "--owner", OWNER, "--at", sha], project, LIMIT);
    let verdict = verdictOf(kit.stdout);
    if (kit.status === 0 && !verdict && fs.existsSync(path.join(project, "core", "scripts", "attached.mjs"))) {
      verdict = verdictOf(node([path.join("core", "scripts", "attached.mjs")], project, LIMIT).stdout);
    }
    const seconds = Math.round((Date.now() - start) / 100) / 10;
    const bytes = bytesOf(node([path.join(tree, "scripts", "size.mjs")], tree, 120).stdout);
    const wrong = kit.status !== 0 ? `its starter kit stopped: ${String(kit.error ?? kit.stderr ?? "").trim().split("\n").at(-1)}` : null;
    return { sha, seconds, verdict, bytes, wrong };
  } finally {
    git(["worktree", "remove", "--force", tree]);
  }
}

// The lines it prints, and whether the measured commit passes: `now` and `before` (null where there is none) as
// measure() gives them, `name` naming the second.
export function said(now, before, name) {
  const of = m => `${m.verdict ?? "no verdict"} in ${m.seconds} s from an empty repository; a builder reads ${m.bytes ?? "an uncounted number of"} bytes at its start`;
  const lines = [`taking the core at ${now.sha.slice(0, 7)}: ${of(now)}${now.wrong ? `; ${now.wrong}` : ""}`];
  if (before) lines.push(`beside ${name} (${before.sha.slice(0, 7)}): ${of(before)}${before.wrong ? `; ${before.wrong}` : ""}`);
  // (the seconds of one run move with the machine by more than a tenth: a fifth past the release's is named as grown)
  const grew = before ? [now.seconds > before.seconds * 1.2 && "the seconds", now.bytes && before.bytes && now.bytes > before.bytes && "the bytes"].filter(Boolean) : [];
  if (before) lines.push(grew.length ? `grew: ${grew.join(" and ")}, to be named to the owner with the release` : "neither grew");
  const passes = !now.wrong && now.verdict === "attached: yes" && now.seconds <= LIMIT;
  if (!passes) lines.push(`FAIL: taking the core at ${now.sha.slice(0, 7)} does not end with attached: yes within ${LIMIT / 60} minutes. Mend: run the starter kit in an empty repository (node <a clone of the core>/scripts/init.mjs --owner <login>) and mend what its verdict names`);
  return { lines, passes };
}

function run(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!["--at", "--against"].includes(argv[i]) || argv[i + 1] === undefined) throw new Error(`unknown argument: ${argv[i]}. Mend: node scripts/adoption.mjs [--at <commit>] [--against <commit>]`);
    o[argv[i].slice(2)] = argv[i + 1];
  }
  const commit = rev => git(["rev-parse", "--verify", "--end-of-options", `${rev}^{commit}`]);
  const at = commit(o.at ?? "HEAD");
  const before = sha => { try { git(["merge-base", "--is-ancestor", sha, at]); return true; } catch { return false; } };
  // (the releases on the measured commit's line, each past the one numbered before it, as releasesIn in releases.mjs
  // keeps them on main's: a tag numbered high on an older commit by mistake is not taken for the newest)
  const dir = git(["rev-parse", "--absolute-git-dir"]);
  const newest = o.against ? null : namedReleases(dir).filter(r => r.sha && r.sha !== at && before(r.sha))
    .reduce((kept, r) => (!kept.length || past(kept.at(-1).sha, r.sha, dir) ? [...kept, r] : kept), []).at(-1);
  const against = o.against ? commit(o.against) : newest?.sha ?? null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adoption-"));
  try {
    const now = measure(at, tmp), before = against && against !== at ? measure(against, tmp) : null;
    const { lines, passes } = said(now, before, newest?.name ?? o.against);
    console.log(lines.join("\n"));
    if (!passes) process.exitCode = 1;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (started(import.meta.url)) {
  try { run(process.argv.slice(2)); } catch (e) {
    console.error(`FAIL: ${e.message}`);
    process.exitCode = 1;
  }
}
