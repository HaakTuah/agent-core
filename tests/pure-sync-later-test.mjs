// Tests of the sync (sync.mjs) and of the proof that a sync PR is pure (pure-sync.mjs), the other half of
// pure-sync-test.mjs's, on the same scratch core and project (pure-sync-fixture.mjs): the pin moved backwards, the sync
// script's own refusals (a commit given otherwise than as a full SHA, one off the core's main), its run again at the same
// pin, a file as the kit of an earlier pin wrote it, the following of the core's releases (a project that follows them
// takes a commit that is no release only through review), a release's trial reading and a sync pull request synced again
// to a newer commit. Split from it so that a Windows part takes half of the sync's time, as one whole ran 29.5 of its 30
// minutes (#2396). On Linux and on Windows. Git, tar, bash and Node's own modules.
//
//   node tests/pure-sync-later-test.mjs
import { spawnSync } from "node:child_process";
import { unlinkSync } from "node:fs";
import path from "node:path";
import { CORE, OWNER } from "../scripts/core-address.mjs";
import { SKILLS } from "../scripts/core-owned.mjs";
import { ownFiles } from "../scripts/own-files.mjs";
import { moveCalls } from "../scripts/sync.mjs";
import { A, B, GH_ORIGIN, KEPT, LEGIT, SHA, SIDE, Z, Z_LINE, base, calls, clone, commit, env, event, first, git, manifest, node, opens, origin, p, pure, read, reviewEnv, s, terms, theCore, tmp, write, ok, finish } from "./pure-sync-fixture.mjs";

// the pin moved backwards, as the sync script itself would move it given an older commit
git(p, "checkout", "-q", "-B", "back", base);
const back = node(p, "core/scripts/sync.mjs", Z);
git(p, "add", "-A");
git(p, "commit", "-q", "-m", "back");
const backwards = pure();
ok(back.status === 0 && backwards.status === 1 && backwards.out.includes("the pin goes back"), "the pin moved backwards: not a pure sync", `${back.out}\n${backwards.out}`);

// ---- the sync script's own refusals, and the releases ----
git(p, "checkout", "-q", "-B", "more", base);
const short = node(p, "core/scripts/sync.mjs", "main");
ok(short.status === 1 && short.out.includes("full SHA") && git(p, "status", "--porcelain") === "", "a commit given otherwise than as a full SHA is refused, and nothing is written", short.out);
const off = node(p, "core/scripts/sync.mjs", SIDE);
ok(off.status === 1 && off.out.includes("not a commit of the core's main") && git(p, "status", "--porcelain") === "", "so is one off the core's main", off.out);
const same = node(p, "core/scripts/sync.mjs", A);
ok(same.status === 0 && same.out.includes("already at") && git(p, "status", "--porcelain") === "", "at the pin already, there is nothing to sync", same.out);
// (#1246, point 1: a copy an older sync script moved got the copy and the pins alone; the run at the same pin gives the
// rest, what the sync asks since the pin before, read from the project's own history, and every report)
ok(/could not be read from the history of core-manifest\.md[\s\S]*For the sync PR's description[\s\S]*Steps not done/.test(same.out) && /The settings only the owner gives|setting only the owner gives/.test(same.out),
  "  and does all else a sync does, saying where no pin before it stands in the manifest's history, and listing every setting only the owner gives", same.out);
for (const [how, at] of [["committed", LEGIT], ["left in the working tree by an older script", base]]) {
  git(p, "checkout", "-q", "-B", "again", at);
  if (at === base) { git(p, "checkout", "-q", LEGIT, "--", "core"); write(p, "core-manifest.md", manifest(OWNER, B)); }
  const rerun = node(p, "core/scripts/sync.mjs", B);
  ok(rerun.status === 0 && rerun.out.includes("already at") && rerun.out.includes("a note for the test") && /For the sync PR's description[\s\S]*Steps not done[\s\S]*Beside a fresh start[\s\S]*\nattached: /.test(rerun.out),
    `  a sync at the same pin, ${how}, prints what the sync asks since the pin before, read from the manifest's history, and every report`, rerun.out);
  git(p, "reset", "-q", "--hard");
  git(p, "clean", "-qfd");
  git(p, "stash", "clear");
}
// (#1246, point 5: a file of the core's an earlier kit wrote, at a pin no release holds and no sync wrote again, is
// known by the kit of each pin the manifest's history names)
git(p, "checkout", "-q", "-B", "earlier", LEGIT);
const BUG = ".github/ISSUE_TEMPLATE/bug_report.md", bugB = read(p, BUG);
write(p, BUG, `${bugB}${Z_LINE}`);
git(p, "commit", "-qam", "as Z's kit wrote it");
const unknown = node(p, "core/scripts/sync.mjs", B);
for (const pin of [Z, B]) { write(p, "core-manifest.md", manifest(OWNER, pin)); git(p, "commit", "-qam", `the manifest at ${SHA(pin)}`); }
const known = node(p, "core/scripts/sync.mjs", B);
ok(unknown.out.includes(`${BUG} is not the core's`) && read(p, BUG) === bugB && !known.out.includes(`${BUG} is not the core's`),
  "a file as the kit of a pin the manifest's history names wrote it, and no release's, is the core's, written again as the kit writes it", `${unknown.out}\n${known.out}`);
// (and the proof knows it by the same kits, read from the history of the project's main: a main whose manifest named Z
// before A, the file as Z's kit wrote it, synced to B, is a pure sync)
git(p, "reset", "-q", "--hard");
git(p, "checkout", "-q", "-B", "earlier-main", base);
write(p, BUG, `${bugB}${Z_LINE}`);
// (and its CLAUDE.md holds Z's part and, outside it, an import Z's kit wrote whose path B's copy holds: the sync keeps
// it, and so does the proof, which reads a path in the copy from the core at the pin, not from the project; point 4)
write(p, "CLAUDE.md", read(p, "CLAUDE.md").replace("@core/tools/claude.md\n", `@core/tools/claude.md\n${KEPT}`).replace("<!-- The core's part:", `${KEPT}\n<!-- The core's part:`));
for (const pin of [Z, A]) { write(p, "core-manifest.md", manifest(OWNER, pin)); git(p, "commit", "-qam", `the manifest at ${SHA(pin)}, the file as Z's kit wrote it`); }
git(p, "push", "-q", "-f", "origin", "HEAD:main");
const fromZ = node(p, "core/scripts/sync.mjs", B);
git(p, "stash", "clear"); git(p, "add", "-A"); git(p, "commit", "-qm", "sync, the file as Z's kit wrote it");
const provedZ = pure();
ok(fromZ.status === 0 && read(p, BUG) === bugB && provedZ.status === 0 && provedZ.out.includes("a pure sync"),
  "  and the proof renders it by the same kits, read from the history of the project's main, so the sync is pure", `${fromZ.out}\n---\n${provedZ.out}`);
ok(read(p, "CLAUDE.md").startsWith(`# Claude's part\n`) && read(p, "CLAUDE.md").split(KEPT).length === 2 && read(p, "CLAUDE.md").includes(`${KEPT}\n<!-- The core's part:`) && provedZ.status === 0,
  "  and an earlier kit's import outside the core's part, its path in the copy, is kept by the sync and by the proof (#1246, point 4)", read(p, "CLAUDE.md"));
git(p, "reset", "-q", "--hard");
git(p, "checkout", "-q", "more");
write(p, "core-manifest.md", manifest("someone-else"));
git(p, "commit", "-q", "-am", "another owner");
const other = git(p, "rev-parse", "HEAD");
git(p, "push", "-q", "-f", "origin", "HEAD:main"); // (the project of another owner is now main's own)
const none = node(p, "core/scripts/sync.mjs");
ok(none.status === 0 && none.out.includes("no release yet") && git(p, "status", "--porcelain") === "", "a project of another owner follows the releases: where the core has cut none, it takes nothing", none.out);
git(theCore, "tag", "release-1", A);
const atOne = node(p, "core/scripts/sync.mjs");
ok(atOne.status === 0 && atOne.out.includes("release-1") && git(p, "status", "--porcelain") === "", "where the newest release is the project's own pin, it takes nothing", atOne.out);
git(theCore, "tag", "release-2", B);
// Lose one answer in the command itself. The third lookup follows selection and the check of what changed.
const loseRelease = (nth, script, environment, loseLog = false) => {
  const fault = `
    import child from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    const run = child.execFileSync;
    const spawn = child.spawnSync;
    const log = (cmd, args) => ${loseLog} && cmd === "git" && args.includes("log") && args.at(-1) === "core-manifest.md";
    child.spawnSync = (cmd, args, options) => log(cmd, args)
      ? { status: 128, stdout: "", stderr: "private path" } : spawn(cmd, args, options);
    let count = 0;
    child.execFileSync = (cmd, args, options) => {
      if (log(cmd, args) || (process.argv[1]?.endsWith("sync.mjs") && cmd === "git" && args.at(-1) === "refs/tags/release-2^{commit}" && ++count === ${nth}))
        throw Object.assign(new Error("private path"), { status: 128 });
      return run(cmd, args, options);
    };
    syncBuiltinESMExports();`;
  const preload = "data:text/javascript;base64," + Buffer.from(fault).toString("base64");
  // The attachment report must read the history itself and lose the answer only in its child proof.
  if (script.endsWith("attached.mjs")) return spawnSync(process.execPath, [script], { cwd: p, env: { ...environment, NODE_OPTIONS: `${environment.NODE_OPTIONS ?? ""} --import=${preload}` }, encoding: "utf8" });
  return spawnSync(process.execPath, ["--import", preload, script], { cwd: p, env: environment, encoding: "utf8" });
};
const safeFailure = r => r.status === 1 && /^FAIL: Git could not verify the history of release-2\. Mend: check that main and the release tags were fetched with their full history, then try again\.$/u.test(r.stderr.trim());
const interrupted = loseRelease(3, "core/scripts/sync.mjs", env);
ok(safeFailure(interrupted), "sync refuses unreadable release history with only the recovery instructions on stderr");
ok(git(p, "status", "--porcelain") === "", "even a late lookup failure leaves the project at its original pin with no changes");
const atTwo = node(p, "core/scripts/sync.mjs");
ok(atTwo.status === 0 && atTwo.out.includes(`${SHA(A)} -> ${SHA(B)} (release-2)`) && read(p, "core-manifest.md") === manifest("someone-else", B), "and once a newer release is cut, it takes that release", atTwo.out);
ok(atTwo.out.includes("The core's files and parts written") && atTwo.out.includes("For the sync PR's description"), "retrying the same command renders the kit and reports the work");
git(p, "add", "-A"); git(p, "commit", "-q", "-m", "to release-2"); // (with what the sync added: a new entry is a file)
git(p, "remote", "set-url", "origin", GH_ORIGIN);
try {
  opens();
  const unproved = loseRelease(1, path.join(theCore, "scripts", "pure-sync.mjs"), { ...reviewEnv, GITHUB_EVENT_PATH: event });
  ok(safeFailure(unproved) && !unproved.stdout.includes("sha="), "the proof refuses the exemption and prints only the recovery instructions on stderr");
  ok(!unproved.stdout.includes("NOT PURE"), "missing evidence is not a finding against the sync's content");
  const lost = loseRelease(0, path.join(theCore, "scripts", "pure-sync.mjs"), { ...reviewEnv, GITHUB_EVENT_PATH: event }, true);
  ok(lost.status === 1 && /Mend: .*project.*histor.*try again/iu.test(lost.stderr)
    && !/NOT PURE|sha=|a pure sync|private path|\n +at /u.test(lost.stdout + lost.stderr),
    "missing manifest history gives no exemption, content finding or private diagnostic", lost.stdout + lost.stderr);
  git(p, "branch", "-f", "main", other);
  const report = loseRelease(1, "core/scripts/attached.mjs", { ...reviewEnv, GITHUB_EVENT_PATH: event });
  const [completed, unread] = report.stdout.split(/^Not read, /mu);
  ok(report.status === 0 && !completed.includes("- the sync:") && unread?.includes(`- the sync: pure-sync.mjs from the core's side stopped: ${unproved.stderr.trim()}`),
    "the attachment report lists the child proof's retry under Not read, without advising content removal", report.stdout.match(/^- the sync: .*$/mu)?.[0]);
} finally { git(p, "branch", "-f", "main", base); git(p, "remote", "set-url", "origin", origin); }
write(theCore, ".git/shallow", A + "\n");
try {
  const incomplete = pure();
  ok(incomplete.status === 1 && /Mend: .*histor.*try again/iu.test(incomplete.out)
    && !/NOT PURE|sha=|a pure sync|\n +at /u.test(incomplete.out),
    "a shallow core gives no review exemption or content finding, only a way to retry", incomplete.out);
} finally { unlinkSync(path.join(theCore, ".git/shallow")); }
const released = pure();
ok(released.status === 0 && released.out.includes("a pure sync"), "  a sync to a release, in a project that follows the releases, is pure", released.out);
// (it takes a commit of main that is no release only through review: the sync is made, and is no pure sync; core archive 201)
write(theCore, "c.md", "only in C\n");
const C = commit("C");
git(p, "checkout", "-q", "-B", "unreleased", other);
const toC = node(p, "core/scripts/sync.mjs", C);
git(p, "add", "-A"); git(p, "commit", "-q", "-m", "to C");
const unreleased = pure();
ok(toC.status === 0 && read(p, "core-manifest.md") === manifest("someone-else", C) && unreleased.status === 1 && unreleased.out.includes(`${C} is no release of the core: the sync is reviewed like any PR`) && unreleased.out.includes(`node core/scripts/sync.mjs ${B}\` (release-2, the newest)`) && unreleased.out.includes(`ask the trial's reading instead, \`--trial ${C}\``),
  "a sync to a commit no release, where the releases are followed, is no pure sync: it is reviewed, or made again at the newest release, and in a trial asks the trial's reading", `${toC.out}\n${unreleased.out}`);
// (a release's trial asks the same proof against the commit it tries, as a reading: it reads that commit as the release
// it is to be, prints no head to merge and never exits 0, so nothing that waits on the proof takes it for one; #1261)
const answer = out => { const m = /^trial answer: (.*)$/mu.exec(out); try { return m && JSON.parse(m[1]); } catch { return null; } };
const triedC = pure("--trial", C);
ok(triedC.status === 1 && triedC.out.includes(`a pure sync against the commit tried, ${C}: a trial's reading, which proves no merge`) && !triedC.out.includes("sha=") && !triedC.out.includes("NOT PURE")
  && JSON.stringify(answer(triedC.out)) === JSON.stringify({ commit: C, pure: true, from: "release-1", main: "origin" }),
  "  a trial's reading against the commit tried finds the same sync pure, names the release main's copy stood at and the main it read, the origin's, and gives no head to merge", triedC.out);
const triedB = pure("--trial", B);
ok(triedB.status === 1 && triedB.out.includes(`moves the copy to ${C}, not to the commit tried, ${B}`) && answer(triedB.out)?.pure === false && answer(triedB.out)?.commit === B,
  "  a trial's reading against another commit than the sync's is not pure", triedB.out);
// (a trial's clone with no origin, its main a branch of its own, reads that main, where the merge's gate, which takes
// main from the origin alone, says it is not proved and its mend; #1361, point 15)
const lone = path.join(tmp, "lone");
git(tmp, "init", "-q", "-b", "lone", lone);
git(lone, "fetch", "-q", origin, "main:main");
git(lone, "fetch", "-q", p, "unreleased:unreleased");
git(lone, "checkout", "-q", "unreleased");
const inLone = (...args) => { const r = spawnSync(process.execPath, [path.join(theCore, "scripts", "pure-sync.mjs"), ...args], { cwd: lone, env, encoding: "utf8" }); return { status: r.status, out: `${r.stdout}${r.stderr}` }; };
const loneTried = inLone("--trial", C), loneGate = inLone();
ok(loneTried.status === 1 && answer(loneTried.out)?.commit === C && answer(loneTried.out)?.from === "release-1" && answer(loneTried.out)?.main === "clone" && /^read against the clone's own branch main, as the clone has no origin/mu.test(loneTried.out) && !loneTried.out.includes("NOT PURE") && !loneTried.out.includes("sha="),
  "  a trial's clone with no origin gives its reading, read against the clone's own main, which it names", loneTried.out);
ok(loneGate.status === 1 && loneGate.out.includes("NOT PURE whether this head comes from a branch of the repository could not be read: the clone's origin names no repository on github.com, so nothing was run. Mend: ") && loneGate.out.includes("in a clone whose origin is the repository's address there") && !loneGate.out.includes("sha="),
  "  and the merge's gate there says it is not proved, with its mend, never a head to merge", loneGate.out);
git(lone, "branch", "-q", "-D", "main");
const mainless = inLone("--trial", C);
ok(mainless.status === 1 && mainless.out.includes("NOT PURE the project's main (the clone's own branch main, as the clone has no origin) shares no commit") && answer(mainless.out)?.pure === false && answer(mainless.out)?.from === "unknown" && answer(mainless.out)?.main === "clone",
  "  and where that clone holds no main, its reading is not pure, with its mend", mainless.out);
const triedName = pure("--trial", "main"), triedMore = pure("--trial", C, "--merge");
ok([triedName, triedMore].every(r => r.status === 2 && !/^a pure sync/mu.test(r.out) && !r.out.includes("sha=") && answer(r.out) === null),
  "  and one that names no full SHA, or more than it, is refused before anything is read", `${triedName.out}\n${triedMore.out}`);
// (and a manifest that does not say what it follows, two rows of it, is read as following nothing: no sync to a commit
// that is no release is pure there either)
git(p, "checkout", "-q", "-B", "unclear", other);
write(p, "core-manifest.md", `${manifest("someone-else")}| *follows* | \`main\` |\n| *follows* | \`releases\` |\n`);
git(p, "commit", "-q", "-am", "two rows");
git(p, "push", "-q", "-f", "origin", "HEAD:main");
const toCAgain = node(p, "core/scripts/sync.mjs", C);
git(p, "add", "-A"); git(p, "commit", "-q", "-m", "to C");
const unclear = pure();
ok(unclear.status === 1 && unclear.out.includes(`does not say what it follows, and ${C} is no release of the core`), "a sync to a commit that is no release, in a project whose manifest does not say what it follows, is no pure sync either", `${toCAgain.out}\n${unclear.out}`);

// (a release tag on a commit off the core's main comes in with the tags, so that commit is there to read: a pin at it is
// still no commit of main)
git(p, "push", "-q", "-f", "origin", `${base}:main`);
git(p, "checkout", "-q", "-B", "side", LEGIT);
git(theCore, "tag", "release-3", SIDE);
write(p, "core-manifest.md", manifest(OWNER, SIDE));
write(p, ".github/workflows/core.yml", calls.replace(`personal-terms.yml@${B}`, `personal-terms.yml@${SIDE}`));
git(p, "commit", "-q", "-am", "to the side");
const tagged = pure();
ok(tagged.status === 1 && tagged.out.includes(`${SIDE} is not a commit of the core's main`), "a pin at a commit off the core's main that a release tag names is no commit of main all the same", tagged.out);

// ---- a skill the sync writes or changes, where main's manifest names its modules bare ----
// (a skill is proved only where the list reads the same at every pin: named in backticks, or "all")
{
  const skill = git(p, "ls-tree", "-r", "--name-only", LEGIT).split("\n").find(f => SKILLS.test(f));
  const missing = () => git(p, "rm", "-q", "--ignore-unmatch", "--", skill);
  const otherwise = () => { write(p, skill, "a skill's text the kit never wrote\n"); git(p, "add", "--", skill); };
  const synced = (modules, onMain = missing) => {
    const listed = text => text.replace("Modules: all.", modules === null ? "Kinds: screens, game, repositories, teams." : `Modules: ${modules}.`);
    git(p, "checkout", "-q", "-B", "main-listed", base);
    write(p, "core-manifest.md", listed(read(p, "core-manifest.md")));
    onMain();
    git(p, "commit", "-q", "-am", "main, its modules listed, a skill missing or otherwise");
    git(p, "push", "-q", "-f", "origin", "HEAD:main");
    git(p, "checkout", "-q", "-B", "sync-listed");
    git(p, "checkout", "-q", LEGIT, "--", ".");
    write(p, "core-manifest.md", listed(read(p, "core-manifest.md")));
    git(p, "commit", "-q", "-am", "the sync, the skill written");
    return pure();
  };
  const kinds = synced(null);
  ok(kinds.status === 1 && kinds.out.includes(`NOT PURE ${skill}: a skill, where the manifest uses "Kinds:"`) && !kinds.out.includes("bare list"),
    "a skill the sync writes on a Kinds line is not proved, with the reason for that line", kinds.out);
  const theSkillAlone = run => run.status === 1 && run.out.split("\n").filter(l => l.includes("NOT PURE")).join("\n") === run.out.split("\n").find(l => l.startsWith(`  NOT PURE ${skill}: a skill, where the manifest's "Modules:" line is a bare list`));
  for (const [onMain, what, proved] of [[missing, "writes", true], [otherwise, "changes", false]]) {
    const bare = synced("builder", onMain), ticked = synced("`builder`", onMain);
    ok(skill && theSkillAlone(bare), `a skill the sync ${what} is not proved where main's manifest names its modules bare`, `${skill}\n${bare.out}`);
    // (a skill the project changed the process leaves as it is, so the sync that writes over it is not pure, for its own reason)
    ok(proved ? ticked.status === 0 && ticked.out.includes("a pure sync")
      : ticked.status === 1 && ticked.out.includes(`NOT PURE ${skill}: not the core's copy`) && !ticked.out.includes("bare list"),
      proved ? "  and is, the same sync, where the list names them in backticks" : "  and, where the list names them in backticks, is read by the proof, not set aside", ticked.out);
  }
  git(p, "push", "-q", "-f", "origin", `${base}:main`);
}

// ---- a sync pull request synced again, to a newer commit (#1361, point 24) ----
// (each call's pin read from the project's main: one an earlier run on the branch moved goes to the newer commit where its
// workflow changed since main's pin, and back to main's where it did not, as a sync from main straight to it writes, so
// the proof finds every changed line at the new pin; a project with no main reads the branch's own pins, as before)
{
  const core = path.join(tmp, "calls-core"), proj = path.join(tmp, "calls-project"), flows = ["w", "o", "u"];
  git(tmp, "init", "-q", "-b", "main", core);
  const step = texts => { flows.forEach((f, i) => write(core, `.github/workflows/${f}.yml`, texts[i])); git(core, "add", "-A"); git(core, "commit", "-q", "-m", "c"); return git(core, "rev-parse", "HEAD"); };
  const W = step(["on: push # W\n", "on: push\n", "on: push\n"]), X = step(["on: push # X\n", "on: push # X\n", "on: push\n"]), Y = step(["on: push # X\n", "on: push\n", "on: push\n"]);
  const callFile = pins => `jobs:\n${flows.map(f => `  ${f}:\n    uses: ${CORE}/.github/workflows/${f}.yml@${pins[f]}\n`).join("")}`;
  git(tmp, "init", "-q", "-b", "main", proj);
  write(proj, ".github/workflows/core.yml", callFile({ w: W, o: W, u: W }));
  git(proj, "add", "-A"); git(proj, "commit", "-q", "-m", "main");
  git(proj, "checkout", "-q", "-b", "sync");
  write(proj, ".github/workflows/core.yml", callFile({ w: X, o: X, u: W })); // (the sync to X, the commit first tried)
  git(proj, "commit", "-q", "-am", "to X");
  const here = process.cwd();
  process.chdir(proj);
  let again, alone, onY, aloneY;
  try {
    again = moveCalls(Y, path.join(core, ".git"), ownFiles(proj));
    onY = read(proj, ".github/workflows/core.yml");
    write(proj, ".github/workflows/core.yml", callFile({ w: X, o: X, u: W }));
    alone = moveCalls(Y, path.join(core, ".git"), ownFiles(proj), () => new Map());
    aloneY = read(proj, ".github/workflows/core.yml");
  } finally { process.chdir(here); }
  ok(onY === callFile({ w: Y, o: W, u: W }) && again.moved.length === 2 && again.moved.some(m => m.includes(`o.yml ${SHA(X)} -> ${SHA(W)}, as main holds it`)),
    "a sync pull request synced again to a newer commit moves a call whose workflow changed since main's pin to it, though the branch's pin holds the same workflow, and puts one back at main's pin where its workflow did not change since main's (#1361, point 24)", `${onY}\n${again.moved.join("\n")}`);
  ok(aloneY === callFile({ w: X, o: Y, u: W }) && alone.moved.length === 1, "  with no main to read, each call's own pin is read, as before", `${aloneY}\n${alone.moved.join("\n")}`);

  // The review and proof in one project-owned caller must stay on one pin
  // even when only one reusable workflow changes (#750, #2649).
  const queue = "queue-only", review = "security-review";
  flows.splice(0, flows.length, queue, review);
  const both = step(["name: proof", "name: review"]);
  const reviewOnly = step(["name: proof", "name: paired or combined"]);
  const proofOnly = step(["name: new proof", "name: paired or combined"]);
  const pair = ".github/workflows/review.yml", single = ".github/workflows/proof.yml";
  const use = at => callFile({ [queue]: at, [review]: at });
  const aloneCall = `jobs:\n  proof:\n    uses: ${CORE}/.github/workflows/queue-only.yml@${both}\n`;
  write(proj, pair, use(both));
  write(proj, single, aloneCall);
  git(proj, "add", "-A");
  process.chdir(proj);
  try {
    const move = pin => moveCalls(pin, path.join(core, ".git"), ownFiles(proj), () => new Map());
    move(reviewOnly);
    ok(read(proj, pair) === use(reviewOnly) && read(proj, single) === aloneCall,
      "a changed review moves its own queue proof with it and leaves an unchanged standalone call alone");
    move(proofOnly);
    ok(read(proj, pair) === use(proofOnly), "a changed queue proof moves the review that takes it");
  } finally { process.chdir(here); }
}

finish("the sync's own refusals, its following of the releases and the proof's reading of calls");
