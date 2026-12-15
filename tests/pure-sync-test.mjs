// Tests of the sync (sync.mjs) and of the proof that a sync PR is pure (pure-sync.mjs), the two programs run end to end
// as a project runs them: in a scratch copy of the core with a short history on its main (three commits, the newest the
// core as it stands here) and one commit off it, reached through the core's own address by a git rewrite, so neither
// script changes for the test and no call reaches the network. A project makes its first copy with the sync script from
// a clone of the core, syncs, and the sync is pure; then each way a sync branch can be made to carry more than the copy
// and its pins is tried, and the proof refuses each (the alterations the outside audit's probe tried, core archive 201,
// and more): a job added or removed, a workflow added or deleted, a file outside core/ edited, a hook's settings added,
// core/ edited, added to, made a link or a submodule (one whose id is the copy's own tree too), a workflow's mode,
// another manifest line, a call moved to an older commit of main or renamed to another core workflow, the pin off main,
// text beside a pin, carriage returns, a root .gitattributes; each is refused for the reason
// it means, so a check of pure-sync.mjs's gone fails the suite. Where the change lies under core/, the core's own
// core.yml job, run as GitHub runs it (workflow-run.mjs), fails it too; a file's executable bit the core marks, lost, is
// no difference to either, and one it does not mark is refused by the proof alone (copy-tree.mjs), which the sync run
// again at the same pin, where git records no bit, mends by recording the core's. A tool's own parts that an earlier kit
// wrote where the project uses no such tool: the deletion of one is never pure, the process's own among them, and a sync
// that keeps them is, to a pin from before the kit wrote them by use too (#2370). The pin moved backwards, the sync
// script's own refusals and its following of the core's releases are pure-sync-later-test.mjs's, which builds the same
// project (pure-sync-fixture.mjs), the two being a Windows part's time between them (#2396). On Linux and on Windows.
// Git, tar, bash and Node's own modules.
//
//   node tests/pure-sync-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { PARTS_BY_USE } from "../scripts/converge.mjs";
import { CORE, OWNER } from "../scripts/core-address.mjs";
import { FORMS } from "../scripts/kit-skills.mjs";
import { checkoutStandIn, hostSays } from "../scripts/scratch-core.mjs";
import { runWorkflow } from "../scripts/workflow-run.mjs";
import { A, B, GH_ORIGIN, LEGIT, PATHKEY, REPO_ID, SHA, SIDE, Z, aPull, attachedHere, base, calls, clone, commit, coreCheck, coreRepo, env, event, first, ghData, ghLog, git, manifest, node, opens, origin, ours, p, pure, read, reviewEnv, root, s, slash, terms, theCore, tmp, write, x, ok, finish } from "./pure-sync-fixture.mjs";

const legit = pure(), legitAttached = attachedHere();
ok(legit.status === 0 && legit.out.includes(`sha=${LEGIT}`), "the sync as the script makes it is pure, and the proof names the head it read", legit.out);
ok(coreCheck().passed, "  and the core's own check of the copy passes it");
ok(legitAttached.status === 0 && /^attached: /u.test(legitAttached.out) && !/^- the (sync|copy): /mu.test(legitAttached.out), "  and whether the core is attached, read on the sync's branch, finds its copy at its pin and the sync pure, run from the core's side", legitAttached.out);
// floor rule 8's proof holds only for a head opened from a branch of the project's own repository, as the host says it
// (own-head.mjs): each way that is not shown stops it at once, before anything of the head's is read, its mend said
for (const [pulls, why, what] of [[null, /could not be read: gh gave no answer for someone\/project's open pull requests/, "gh gives no answer"],
  [[aPull(LEGIT, { full_name: "stranger/project", id: REPO_ID + 1 })], /this head comes from a repository other than someone\/project, pull request #1, so nothing was run\. Mend: a sync is opened from a branch of the repository/, "its head comes from another repository"],
  [[aPull(LEGIT, { full_name: "someone/project", id: REPO_ID + 1 })], /comes from a repository other than/, "its head's repository bears the project's name but is another"],
  [[aPull(LEGIT, null)], /other than someone\/project, a fork since deleted/, "its head's repository is gone, a fork since deleted"],
  [[aPull(LEGIT, { full_name: "someone/project" })], /lacks its head's or its base's repository/, "the host's answer lacks a field"],
  [[aPull("0".repeat(40))], /no open pull request of someone\/project has this head/, "no open pull request has its head"],
  [[{ ...aPull(LEGIT), base: { sha: base, repo: { full_name: "someone/project" } } }], /lacks its head's or its base's repository/, "its base's repository has no id"],
  ...[0, -REPO_ID, String(REPO_ID), 2 ** 53].map(n => [[aPull(LEGIT, { full_name: "someone/project", id: n })], /lacks its head's or its base's repository/, `its head's repository's id is ${JSON.stringify(n)}, out of range or no number`]),
  [[{ ...aPull(LEGIT), head: { sha: 7, repo: ours } }], /lacks a field it always gives/, "a head's commit is no text"],
  [aPull(LEGIT), /lacks a field it always gives/, "a page of the answer is one pull request, no list of them"],
  [[{ ...aPull(LEGIT, { full_name: "../<b>x</b>", id: REPO_ID + 1 }), number: "<b>1</b>" }], /comes from a repository other than someone\/project, so nothing was run/, "its fields hold markup and a path"],
  [[{ ...aPull(LEGIT), title: "x".repeat(1 << 26) }], /could not be read: gh gave no answer for someone\/project's open pull requests/, "the host's answer is past 64 MB"]]) {
  const r = pure(pulls);
  ok(r.status === 1 && why.test(r.out) && (r.out.match(/NOT PURE/g) ?? []).length === 1 && !r.out.includes("sha=") && !/<b>|\.\.\//u.test(r.out), `  and where ${what}, nothing is proved, and it stops at once`, r.out.slice(0, 2000));
}
const twoPulls = pure([aPull(LEGIT), aPull(LEGIT, { full_name: "stranger/project", id: REPO_ID + 1 })]);
ok(twoPulls.status === 1 && /comes from a repository other than/.test(twoPulls.out), "  nor where one of two pull requests with that head comes from another", twoPulls.out);
// (a program of the head's own, git or gh by any name a system runs, at its root, with "." first on the PATH: none is
// run, here or by attached.mjs, as Windows would by default from the folder it starts in; own-head.mjs)
const ran = path.join(tmp, "planted-ran");
const planted = ["git", "gh"].flatMap(n => [n, `${n}.exe`, `${n}.com`, `${n}.cmd`]).map(n => path.join(p, n));
for (const f of planted) fs.writeFileSync(f, `#!/bin/sh\necho ran > "${slash(ran)}"\nexit 1\n`, { mode: 0o755 });
const dotFirst = { ...Object.fromEntries(Object.entries(reviewEnv).filter(([k]) => k !== "NoDefaultCurrentDirectoryInExePath")), [PATHKEY]: `.${path.delimiter}${reviewEnv[PATHKEY]}` };
const withPlanted = (script, args = []) => { git(p, "remote", "set-url", "origin", GH_ORIGIN); opens(); try { const r = spawnSync(process.execPath, [script, ...args], { cwd: p, env: { ...dotFirst, GITHUB_EVENT_PATH: event }, encoding: "utf8" }); return { status: r.status, out: `${r.stdout}${r.stderr}` }; } finally { git(p, "remote", "set-url", "origin", origin); } };
const plantedPure = withPlanted(path.join(theCore, "scripts", "pure-sync.mjs")), plantedAttached = withPlanted("core/scripts/attached.mjs");
for (const f of planted) fs.rmSync(f);
{
  // (nor by the proofs of a queue's lines and of comments alone, run from the core's main in a checkout of a head not
  // yet proven the repository's own, nor by the look at whether the core moved and the sync, run in the project's own
  // clone: a git and a gh of the branch's at its root, "." first on the PATH, leave their mark for none of them; on
  // Windows Node's own program as git.exe and gh.exe, which a file preloaded ahead of the gh stand-in's makes leave it
  // where it starts from that folder alone, elsewhere a script. Each planted program is run once first, so a mark that
  // cannot be left proves nothing; the scripts run from this core, whose packages are installed, the core's address
  // taken to the scratch core, so that each gets as far as its programs: the look to gh, the sync to its commit's check)
  const mark = path.join(tmp, "planted-block-ran"), win = process.platform === "win32", at = ["git", "gh"].map(n => path.join(p, win ? `${n}.exe` : n));
  const env = { ...dotFirst };
  if (win) {
    const preload = path.join(tmp, "planted.cjs");
    for (const f of at) fs.copyFileSync(process.execPath, f);
    fs.writeFileSync(preload, `const fs = require("fs"), path = require("path"); if (fs.realpathSync.native(path.dirname(process.execPath)).toLowerCase() === ${JSON.stringify(fs.realpathSync.native(p).toLowerCase())}) { fs.writeFileSync(${JSON.stringify(mark)}, "ran"); process.exit(1); }\n`);
    env.NODE_OPTIONS = `--require "${slash(preload)}" ${env.NODE_OPTIONS ?? ""}`.trim();
  } else for (const f of at) fs.writeFileSync(f, `#!/bin/sh\necho ran > "${slash(mark)}"\nexit 1\n`, { mode: 0o755 });
  const leaves = at.every(f => { spawnSync(f, ["-e", "0"], { cwd: p, env }); const left = fs.existsSync(mark); fs.rmSync(mark, { force: true }); return left; });
  const n = Number(env.GIT_CONFIG_COUNT ?? 0), toCore = { GIT_CONFIG_COUNT: String(n + 1), [`GIT_CONFIG_KEY_${n}`]: `url.${slash(coreRepo)}.insteadOf`, [`GIT_CONFIG_VALUE_${n}`]: `https://github.com/${CORE}` };
  const runs = [["queue-only.mjs", path.join(tmp, "no-pull.json"), path.join(tmp, "no-files.json")], ["comment-only.mjs"], ["core-moved.mjs"], ["sync.mjs", "no-sha"]]
    .map(([f, ...args]) => spawnSync(process.execPath, [path.join(root, "scripts", f), ...args], { cwd: p, env: { ...env, ...toCore, REPO: "someone/project", GITHUB_REPOSITORY: "someone/project" }, encoding: "utf8", timeout: 120000 }));
  const [, , moved, synced] = runs.map(r => `${r.stdout}${r.stderr}`), reached = moved.includes("gh: Not Found") && !moved.includes("could not be fetched") && synced.includes("the commit given is no full SHA");
  const ranHere = fs.existsSync(mark);
  for (const f of at) fs.rmSync(f);
  fs.rmSync(mark, { force: true });
  ok(leaves && !ranHere && reached && runs.every(r => !r.error), "  nor by the proofs of a queue's lines or of comments alone, nor by the look at whether the core moved or the sync, which call the same guard first", `${leaves} ${ranHere} ${reached}\n${runs.map(r => `${r.stdout}${r.stderr}`.slice(0, 600)).join("\n")}`);
}
ok(plantedPure.status === 0 && plantedPure.out.includes(`sha=${LEGIT}`) && plantedAttached.status === 0 && !fs.existsSync(ran),
  "  and a git or gh of the head's own at its root is never run, the folder it starts in left out of the search, \".\" first on the PATH or not", `${plantedPure.out}\n${plantedAttached.out}\n${fs.existsSync(ran)}`);
const foreignAttached = attachedHere([aPull(LEGIT, null)]), unreadAttached = attachedHere(null);
const inTheWay = out => out.split(/^Not read, /mu)[0];
ok(/^attached: no, /u.test(foreignAttached.out) && /^- the sync: this head comes from a repository other than/mu.test(inTheWay(foreignAttached.out))
  && !/^- the sync: /mu.test(inTheWay(unreadAttached.out)) && /^- the sync: whether this head comes from a branch of the repository could not be read/mu.test(unreadAttached.out),
  "  and whether the core is attached runs nothing of the sync's there: a head from another is in the way, one gh says nothing of is not read", `${foreignAttached.out}\n${unreadAttached.out}`);
{
  // (the core's side installs its own packages, never taking those that stand beside the copy, which a branch can
  // fill: each package's entry there, as the core's loader finds it, made to leave a mark where the side's pure-sync.mjs
  // loads it, is loaded by none of it, the lock files the same; a tracked file there stands in the same folder. The
  // copy's own attached.mjs loads them, as the copy's code does. Only those of .packages/: the side's run here starts
  // no parser, so a mark planted in the parser's folder could never be left; that folder is closed by the same
  // unpack, which is given no path of the copy's and installs every folder from the side's own lock files)
  const mark = path.join(tmp, "copy-package-ran"), kept = new Map();
  {
    const modules = path.join(p, "core/.packages"), need = createRequire(path.join(modules, "package.json"));
    for (const name of Object.keys(JSON.parse(read(modules, "package.json")).dependencies ?? {})) {
      let at; try { at = need.resolve(name); } catch { continue; }
      if (!fs.realpathSync(at).startsWith(fs.realpathSync(path.join(modules, "node_modules")) + path.sep)) continue;
      kept.set(at, fs.readFileSync(at));
      fs.writeFileSync(at, `if (/[\\\\/]side[\\\\/]scripts[\\\\/]pure-sync\\.mjs$/u.test(process.argv[1] ?? "")) process.getBuiltinModule("node:fs").writeFileSync(${JSON.stringify(mark)}, "ran");\n${kept.get(at)}`);
    }
  }
  const planted = attachedHere();
  for (const [at, was] of kept) fs.writeFileSync(at, was);
  const ran = fs.existsSync(mark);
  fs.rmSync(mark, { force: true });
  ok(kept.size > 0 && !ran && !/^- the sync: /mu.test(planted.out), "  and the core's side loads none of the packages that stand beside the copy, installing its own from its lock files", `${kept.size} ${ran}\n${planted.out}`);
}

// the security-review check proves the sync pure itself, as GitHub runs its workflow on the sync's pull request (#99):
// the default branch's pure-sync.mjs, in a clone of the head that checks nothing out, the token sent to the project's
// own address alone; GitHub's API is a stand-in that gives the pull request and logs the status it is given
const reviewCheck = from => {
  const sha = git(p, "rev-parse", "HEAD");
  git(p, "push", "-q", "-f", "origin", `${sha}:refs/pull/1/head`);
  const files = git(p, "diff", "--name-only", base, sha).split("\n").filter(Boolean).map(filename => ({ filename }));
  // (`from`: the head's repository as the host gives it, where the job started on an event that names none, as a
  // comment's does; the event's own is the project's, as the job's condition asks of a pull request's event)
  const pull = { number: 1, state: "open", draft: false, changed_files: files.length, commits: 1, head: { sha, repo: ours }, base: { sha: base, repo: { ...ours, owner: { login: "someone" } } }, user: { login: "someone" } };
  const given = { ...pull, head: { sha, repo: from ?? ours } };
  fs.writeFileSync(ghData, JSON.stringify({ "pulls/1$": given, "pulls\\?state=open": [given], "issues/1/comments": [], "pulls/1/comments": [], "pulls/1/commits": [{ sha, parents: [{ sha: base }] }], "pulls/1/files": files }));
  fs.writeFileSync(ghLog, "");
  const github = { event_name: "pull_request", repository: "someone/project", actor: "someone", server_url: "https://github.com", run_id: "1", token: "not-a-token",
    event: { action: "synchronize", pull_request: pull, repository: { default_branch: "main", private: false, full_name: "someone/project" } } };
  const [job] = runWorkflow(read(theCore, ".github/workflows/security-review.yml"), { github, base: reviewEnv, temp: tmp, inputs: { advisory: false },
    workspace: () => { const ws = fs.mkdtempSync(path.join(tmp, "ws-")); execFileSync("git", ["clone", "-q", "--no-checkout", "--", ".", ws], { cwd: origin, stdio: ["ignore", "pipe", "pipe"] }); git(ws, "reset", "-q", "--hard"); return ws; },
    uses: { "actions/checkout": checkoutStandIn(env, tmp), "actions/setup-node": () => {} } });
  return { passed: job.passed, out: job.steps.map(x => x.out).join(""), posted: fs.readFileSync(ghLog, "utf8") };
};
const proved = reviewCheck(), forked = reviewCheck({ full_name: "stranger/project", id: REPO_ID + 1 });
ok(proved.passed && proved.out.includes("A pure sync, as pure-sync.mjs proves") && /"state": *"success"/.test(proved.posted) && proved.posted.includes("a pure sync, as pure-sync.mjs proves"), "the security-review check runs the proof itself: the sync passes with no review and no note", proved.out + proved.posted);
ok((proved.posted.match(/"state": *"success"/gu) ?? []).length === 2 && proved.posted.includes("code-review"),
  "the exact sync proof also reaches code-review, so both statuses pass", proved.posted);
ok(forked.passed && forked.out.includes("Not proved a pure sync") && /"state": *"pending"/.test(forked.posted), "  though not where the pull request's head comes from another repository (own-head.mjs)", `${forked.passed}\n${forked.posted}\n${forked.out}`);
write(p, "core/README.md", `${read(p, "core/README.md")}more\n`);
git(p, "commit", "-q", "-am", "core/ edited");
const unproved = reviewCheck();
ok(unproved.passed && unproved.out.includes("Not proved a pure sync") && /"state": *"pending"/.test(unproved.posted) && unproved.posted.includes("no security review has run yet"), "  and one that edits core/ is not proved pure: it waits for its security review", unproved.out + unproved.posted);
git(p, "reset", "-q", "--hard", LEGIT);

// each way a sync branch can be made to carry more: refused, and where it lies under core/, failed by core.yml too
let canLink = true;
try { fs.symlinkSync("nowhere", path.join(tmp, "probe")); } catch { canLink = false; }
// (each with the refusal it means, so that a case refused for another reason, its own check gone, fails: pure-sync.mjs's
// words, and where the change lies under core/, core.yml's)
const NOT_COPY = "is not a folder holding the core's tree", DIFFERS = "core/ differs", NO_FOLDER = "core/ is no folder";
const removeCore = () => { git(p, "rm", "-q", "-r", "--cached", "core"); fs.rmSync(path.join(p, "core"), { recursive: true, force: true, ...RETRIED }); };
const outside = path.join(tmp, "same-outside.md");
const tries = [
  ["a job added to a workflow", () => write(p, ".github/workflows/core.yml", calls.replace("jobs:\n", "jobs:\n  evil:\n    runs-on: ubuntu-latest\n    steps: [{run: \"echo evil\"}]\n")), "lines added or removed, not only a pin moved"],
  ["a job removed from a workflow", () => write(p, ".github/workflows/core.yml", calls.replace(/  terms:\n[^]*$/u, "")), "lines added or removed, not only a pin moved"],
  ["a new workflow", () => write(p, ".github/workflows/new.yml", "on: push\n"), ".github/workflows/new.yml: lines added or removed"],
  ["a workflow deleted", () => fs.rmSync(path.join(p, ".github/workflows/core.yml")), "core.yml: deleted, and not a file the core's process at"],
  ["a file outside core/ edited", () => write(p, "README.md", "# A project, changed\n"), "README.md: not the core's copy, its pin, a workflow's pins or what the core's process writes"],
  ["a hook's settings added", () => write(p, ".claude/settings.json", "{}\n"), ".claude/settings.json: not the core's copy, its pin, a workflow's pins or what the core's process writes"],
  ["the core's part of a rule file written otherwise", () => write(p, "AGENTS.md", read(p, "AGENTS.md").replace("@core/roles/builder.md\n", "@core/roles/builder.md\n@evil.md\n")), "AGENTS.md: not the core's copy, its pin, a workflow's pins or what the core's process writes"],
  ["a word outside the core's part of a rule file changed", () => write(p, "AGENTS.md", read(p, "AGENTS.md").replace("## Commands", "## Commands, changed")), "AGENTS.md: not the core's copy, its pin, a workflow's pins or what the core's process writes"],
  ["a file of the core's written otherwise", () => write(p, ".github/workflows/look.yml", `${read(p, ".github/workflows/look.yml")}# more\n`), ".github/workflows/look.yml: lines added or removed"],
  ["core/ edited", () => write(p, "core/README.md", `${read(p, "core/README.md")}x\n`), NOT_COPY, DIFFERS],
  ["a file added under core/", () => write(p, "core/extra.md", "x\n"), NOT_COPY, DIFFERS],
  ["a mode change on a workflow", () => { git(p, "update-index", "--chmod=+x", ".github/workflows/core.yml"); return "staged"; }, "a file created, deleted or given a new mode"],
  ["another manifest line changed", () => write(p, "core-manifest.md", read(p, "core-manifest.md").replace("Modules: all.", "Modules: none.")), "a changed line with no pin, or one not the new pin"],
  ["a call moved to an older commit of the core's main, not the new pin", () => write(p, ".github/workflows/core.yml", calls.replace(`personal-terms.yml@${B}`, `personal-terms.yml@${Z}`)), "a changed line with no pin, or one not the new pin"],
  ["a call renamed to another core workflow at the pin", () => write(p, ".github/workflows/core.yml", calls.replace(`personal-terms.yml@${B}`, `security-review.yml@${B}`)), "a change beyond a pin"],
  ["the manifest and a call pinned to a commit not on the core's main", () => { write(p, "core-manifest.md", manifest(OWNER, SIDE)); write(p, ".github/workflows/core.yml", calls.replace(`personal-terms.yml@${B}`, `personal-terms.yml@${SIDE}`)); }, `${SIDE} is not a commit of the core's main`],
  ["text added beside a pin", () => write(p, ".github/workflows/core.yml", calls.replace(`personal-terms.yml@${B}`, `personal-terms.yml@${B} # ok`)), "a change beyond a pin"],
  ["every workflow line given a carriage return", () => write(p, ".github/workflows/core.yml", calls.replace(/\n/g, "\r\n")), "a changed line with no pin, or one not the new pin"],
  ["a .gitattributes added at the root", () => write(p, ".gitattributes", "* text eol=crlf\n"), ".gitattributes: not the core's copy, its pin, a workflow's pins or what the core's process writes"],
  ["core/ made a submodule", () => { removeCore(); git(p, "update-index", "--add", "--cacheinfo", `160000,${B},core`); return "staged"; }, NOT_COPY, NO_FOLDER],
  ["core/ made a submodule's pointer whose id is the copy's own tree", () => { const tree = git(p, "rev-parse", "HEAD:core"); removeCore(); git(p, "update-index", "--add", "--cacheinfo", `160000,${tree},core`); return "staged"; }, NOT_COPY, NO_FOLDER],
  ...(canLink ? [["a file of core/ made a link to an identical file outside the project", () => { fs.copyFileSync(path.join(p, "core/README.md"), outside); fs.rmSync(path.join(p, "core/README.md")); fs.symlinkSync(path.relative(path.join(p, "core"), outside), path.join(p, "core/README.md")); }, NOT_COPY, DIFFERS]] : []),
];
if (!canLink) console.log("not run: the link: this machine lets the test make none");
for (const [what, alter, refused, coreFails] of tries) {
  if (alter() !== "staged") git(p, "add", "-A"); // (a change made in the index alone is not undone by an add)
  git(p, "commit", "-q", "-m", what);
  const r = pure();
  ok(r.status === 1 && r.out.includes(`NOT PURE`) && r.out.includes(refused) && !r.out.includes("merge it with"), `${what}: not a pure sync ("${refused}")`, r.out);
  if (coreFails) { const c = coreCheck(); ok(!c.passed && c.out.includes(coreFails), `  and the core's own check of the copy fails it ("${coreFails}")`, c.out); }
  git(p, "reset", "-q", "--hard", LEGIT);
  git(p, "clean", "-q", "-fd");
}
// a file that is the project's from its first commit (SECURITY.md), which main lacks and the sync creates as the kit
// renders it: not pure, since floor rule 8 covers the core's own files and parts alone (#1083)
git(p, "checkout", "-q", "-B", "main-lacking", base);
git(p, "rm", "-q", "SECURITY.md");
git(p, "commit", "-q", "-m", "SECURITY.md taken out");
git(p, "push", "-q", "-f", "origin", "main-lacking:main");
git(p, "checkout", "-q", "-B", "sync-creates");
git(p, "checkout", "-q", LEGIT, "--", ".");
git(p, "commit", "-q", "-m", "the sync, SECURITY.md created");
const creates = pure(), createsAttached = attachedHere();
ok(creates.status === 1 && /NOT PURE[^\n]*SECURITY\.md: not the core's copy, its pin, a workflow's pins or what the core's process writes of the core's own files and parts/.test(creates.out) && read(p, "SECURITY.md") === git(p, "show", `${LEGIT}:SECURITY.md`) + "\n",
  "a file that is the project's own, created by the sync where main lacks it, is not pure, though it is what the kit renders", creates.out);
ok(/^attached: no, /u.test(createsAttached.out) && /^- the sync: not pure: [^\n]*SECURITY\.md[^\n]*Mend: /mu.test(createsAttached.out), "  and whether the core is attached reads no on that branch, naming the file and its mend", createsAttached.out);
git(p, "push", "-q", "-f", "origin", `${base}:main`);
// a sync's branch that changes what the project follows: nothing of the core's runs, since only what main follows may
git(p, "checkout", "-q", "-B", "sync-follows", LEGIT);
write(p, "core-manifest.md", `${read(p, "core-manifest.md").trimEnd()}\n| *follows* | \`releases\` |\n`);
git(p, "commit", "-q", "-am", "the sync, and what it follows changed");
const followsAttached = attachedHere();
ok(/^attached: no, /u.test(followsAttached.out) && /^- the sync: it changes what the project follows[^\n]*was not run\. Mend: /mu.test(followsAttached.out), "  and on a sync's branch that changes what the project follows, pure-sync.mjs is not run, and that stands in the way with its mend", followsAttached.out);
// main marks its own workflow export-ignore (a common line of .gitattributes): the proof reads main's tree blob by blob,
// as git holds it, so a sync that swaps that workflow for the kit's render is not pure (floor rule 3's second review)
git(p, "checkout", "-q", "-B", "main-ignores", base);
write(p, ".gitattributes", ".github/workflows/core.yml export-ignore\n");
git(p, "add", "-A");
git(p, "commit", "-q", "-m", "its own workflow kept out of exports");
git(p, "push", "-q", "-f", "origin", "main-ignores:main");
git(p, "checkout", "-q", "-B", "sync-swaps");
git(p, "checkout", "-q", LEGIT, "--", ".");
fs.rmSync(path.join(p, ".github/workflows/core.yml"));
const rendered = node(p, "core/scripts/converge.mjs", "--write");
git(p, "add", "-A");
git(p, "commit", "-q", "-m", "the sync, its own workflow swapped for the kit's");
const swaps = pure();
ok(rendered.status === 0 && read(p, ".github/workflows/core.yml") !== calls && swaps.status === 1 && /NOT PURE[^\n]*\.github\/workflows\/core\.yml/.test(swaps.out),
  "a workflow of the project's own that main marks export-ignore, swapped by the sync for the kit's render, is not pure", `${rendered.out}\n${swaps.out}`);
git(p, "push", "-q", "-f", "origin", `${base}:main`);
// main's part of AGENTS.md stale (an import of the kit's missing), and the sync writes it again as the process does:
// pure, proved against the render, the host's answer from GitHub's event; with the test's stand-in alone answering,
// which the proof does not honour, and gh giving none, the part is not proved and the sync is reviewed
git(p, "checkout", "-q", "-B", "main-stale", base);
write(p, "AGENTS.md", read(p, "AGENTS.md").replace("@core/roles/builder.md\n", ""));
git(p, "commit", "-q", "-am", "the core's part stale");
git(p, "push", "-q", "-f", "origin", "main-stale:main");
git(p, "checkout", "-q", "-B", "sync-mends");
git(p, "checkout", "-q", LEGIT, "--", ".");
git(p, "commit", "-q", "-m", "the sync, the core's part written again");
const mends = pure();
ok(mends.status === 0 && read(p, "AGENTS.md").includes("@core/roles/builder.md\n"), "a sync that writes the core's part of a rule file again, as the process does, is pure, proved against the kit's render", mends.out);
// (the read with no sign-in sent to a proxy that is not there, so it gives no answer and nothing leaves this machine;
// a stranger's repository of the stand-in's name never answers for it; #1246)
const offline = { HTTPS_PROXY: "http://127.0.0.1:9", https_proxy: "http://127.0.0.1:9", NO_PROXY: "", no_proxy: "" };
const unanswered = (given, ...args) => {
  git(p, "remote", "set-url", "origin", GH_ORIGIN);
  opens(); // (gh's stand-in gives the head's pull request alone, and nothing of the repository)
  try {
    const r = spawnSync(process.execPath, [path.join(theCore, "scripts", "pure-sync.mjs"), ...args], { cwd: p, env: { ...reviewEnv, ...offline, ...given }, encoding: "utf8" });
    return `${r.status}\n${r.stdout}${r.stderr}`;
  } finally { git(p, "remote", "set-url", "origin", origin); }
};
for (const [given, what] of [[{ CORE_HOST_ANSWERS: hostSays() }, "the test's stand-in for the host"], [{ CORE_PRIVATE: "false" }, "an answer given as CORE_PRIVATE"]]) {
  const out = unanswered(given);
  ok(/^1\n/.test(out) && /NOT PURE[^\n]*AGENTS\.md: the project's kind or values cannot be read/.test(out), `  and with only ${what} answering, which the proof does not honour, it is not proved`, out);
}
// (a trial's reading, which proves no merge, takes the answer given as CORE_PRIVATE where the host gave none, and says
// so; never the test's stand-in: #1361, point 16)
const pinned = /[0-9a-f]{40}/u.exec(read(p, "core-manifest.md"))[0], givenTrial = unanswered({ CORE_PRIVATE: "false" }, "--trial", pinned), standInTrial = unanswered({ CORE_HOST_ANSWERS: hostSays() }, "--trial", pinned);
ok(/^1\n/.test(givenTrial) && !/kind or values cannot be read/.test(givenTrial) && /^read as public from CORE_PRIVATE, as the host gave this machine no answer$/mu.test(givenTrial) && /^trial answer: \{"commit":"[0-9a-f]{40}","pure":true/mu.test(givenTrial) && !givenTrial.includes("sha=")
  && /NOT PURE[^\n]*kind or values cannot be read/.test(standInTrial) && !/from CORE_PRIVATE/.test(standInTrial), "  a trial's reading takes CORE_PRIVATE where the host gave no answer, and says so, never the test's stand-in", `${givenTrial}\n${standInTrial}`);
// (nor one out of its form, with no answer from the host; where the host answers, below with a private project's sync: #1420)
const unformedTrial = unanswered({ CORE_PRIVATE: "TRUE" }, "--trial", pinned);
ok(/^1\n/.test(unformedTrial) && /NOT PURE[^\n]*kind or values cannot be read/.test(unformedTrial) && !/from CORE_PRIVATE/.test(unformedTrial), "  nor where CORE_PRIVATE is out of its form (TRUE), with no answer from the host", unformedTrial);
git(p, "push", "-q", "-f", "origin", `${base}:main`);
git(p, "checkout", "-q", "sync");
git(p, "reset", "-q", "--hard", LEGIT);
git(p, "clean", "-q", "-fd");
// main imports, above CLAUDE.md's part, a module of its copy that the new pin makes a moved stub whose target the part
// imports, and the sync takes the import out, as the one process does with the copy at the new pin: pure, the stub read
// from the core at the pin, never from main's copy (#1272, point 2)
git(p, "checkout", "-q", "-B", "main-stub", base);
write(p, "core/modules/claude.md", "# Claude's part\n\nThe rules as the old pin held them.\n");
write(p, "CLAUDE.md", read(p, "CLAUDE.md").replace("<!-- The core's part: a sync writes it;", "@core/modules/claude.md\n<!-- The core's part: a sync writes it;"));
git(p, "commit", "-q", "-am", "an import of a module, before the module moved");
git(p, "push", "-q", "-f", "origin", "main-stub:main");
git(p, "checkout", "-q", "-B", "sync-stub");
git(p, "checkout", "-q", LEGIT, "--", ".");
git(p, "commit", "-q", "-m", "the sync, the moved stub's import taken out");
const stubbed = pure();
ok(stubbed.status === 0 && !read(p, "CLAUDE.md").includes("@core/modules/claude.md"), "a sync that takes out an import of a module the new pin moves is pure, the stub read from the core at the pin", stubbed.out);
git(p, "push", "-q", "-f", "origin", `${base}:main`);
git(p, "checkout", "-q", "sync");
git(p, "reset", "-q", "--hard", LEGIT);
git(p, "clean", "-q", "-fd");
// a private project whose main holds the calls its earlier kit wrote that the one job of core.yml folds: the sync that
// writes the one job and takes them out, as the process does, is pure; the same deletions with core.yml left as main
// holds it are not, nor is one of a check the one job does not run, the licence check (#1101, point 2)
const asHost = (isPrivate, run) => {
  fs.writeFileSync(event, JSON.stringify({ repository: { full_name: "someone/project", private: isPrivate } }));
  try { return run(); } finally { fs.writeFileSync(event, JSON.stringify({ repository: { full_name: "someone/project", private: false } })); }
};
const converged = isPrivate => asHost(isPrivate, () => {
  git(p, "remote", "set-url", "origin", GH_ORIGIN);
  try { const r = spawnSync(process.execPath, ["core/scripts/converge.mjs", "--write"], { cwd: p, env: { ...env, GITHUB_EVENT_PATH: event, CORE_HOST_ANSWERS: "" }, encoding: "utf8" }); return `${r.stdout}${r.stderr}`; }
  finally { git(p, "remote", "set-url", "origin", origin); }
});
// (main as the kit writes a public project, its calls of their own; pushed as main for each case)
git(p, "checkout", "-q", "-B", "main-public", base);
for (const f of ["core", "copies", "pr-description", "signatures"]) fs.rmSync(path.join(p, `.github/workflows/${f}.yml`), { force: true });
converged(false);
git(p, "add", "-A");
git(p, "commit", "-q", "-m", "the kit's calls, as a public project's");
const publicMain = git(p, "rev-parse", "HEAD");
const drops = (what, change, isPure, said, after = () => {}) => {
  git(p, "push", "-q", "-f", "origin", `${publicMain}:refs/heads/main`);
  git(p, "checkout", "-q", "-B", "sync-drops", publicMain);
  git(p, "checkout", "-q", LEGIT, "--", ".");
  git(p, "checkout", "-q", publicMain, "--", ".github/workflows/");
  const taken = converged(true);
  change();
  git(p, "add", "-A");
  git(p, "commit", "-q", "-m", "the sync, as a private project's");
  const r = asHost(true, pure);
  ok(isPure ? r.status === 0 && /taken out: [^\n]*copies\.yml/.test(taken) : r.status === 1 && said.test(r.out), `${what}: ${isPure ? "" : "not "}pure`, `${taken}\n${r.out}`);
  after();
  git(p, "push", "-q", "-f", "origin", `${base}:main`);
  git(p, "checkout", "-q", "sync");
  git(p, "reset", "-q", "--hard", LEGIT);
  git(p, "clean", "-q", "-fd");
};
// (a trial's reading of it, the host answering private while CORE_PRIVATE says false: the host's answer stands, so it is
// pure, where read as public it is not; #1420)
drops("a private project's sync that writes core.yml's one job and takes out the calls it folds", () => {}, true, undefined, () => {
  const pin = /[0-9a-f]{40}/u.exec(read(p, "core-manifest.md"))[0], trial = given => unanswered({ GITHUB_EVENT_PATH: event, ...given }, "--trial", pin);
  const over = asHost(true, () => trial({ CORE_PRIVATE: "false" })), asPublic = asHost(false, () => trial({}));
  ok(/^trial answer: \{"commit":"[0-9a-f]{40}","pure":true/mu.test(over) && !/from CORE_PRIVATE/.test(over) && /^trial answer: \{"commit":"[0-9a-f]{40}","pure":false/mu.test(asPublic),
    "  and a trial's reading of it, the host answering private while CORE_PRIVATE says false, takes the host's answer: pure, where read as public it is not", `${over}\n${asPublic}`);
});
drops("  the same deletions with core.yml left as main holds it", () => git(p, "checkout", "-q", publicMain, "--", ".github/workflows/core.yml"), false, /NOT PURE[^\n]*copies\.yml: deleted, and not a file the core's process at [0-9a-f]{40} takes out: a workflow of the core's whose check the one job/);
drops("  a deletion of the licence check, which the one job does not run", () => fs.rmSync(path.join(p, ".github/workflows/licences.yml"), { force: true }), false, /NOT PURE[^\n]*licences\.yml: deleted/);
// a file's executable bit: one the core marks, lost, is no difference to either (a copy made on Windows by a sync from
// before #1093 records none); one the core does not mark is none to the core's check, which reads no bit, but the proof
// refuses it; and the sync run again at the same pin, where git records no bit (core.fileMode off, as on Windows),
// records the core's in the index, a stray one taken off, and is pure, and where git reads the bit from the disk, a
// later `git add` keeps them, the files' own bits set too (#1093)
const mode = f => git(p, "ls-files", "-s", f).slice(0, 6);
git(p, "update-index", "--chmod=-x", "core/scripts/work-saved.sh");
fs.chmodSync(path.join(p, "core/scripts/work-saved.sh"), 0o644);
git(p, "commit", "-q", "-m", "a bit lost");
const lost = pure();
ok(lost.status === 0 && mode("core/scripts/work-saved.sh") === "100644", "a copy that lost an executable bit the core marks, as one made on Windows by an older sync, is still pure", lost.out);
ok(coreCheck().passed, "  and the core's own check of the copy passes it");
git(p, "update-index", "--chmod=+x", "core/README.md");
fs.chmodSync(path.join(p, "core/README.md"), 0o755);
git(p, "commit", "-q", "-m", "a bit added");
const added = pure();
ok(added.status === 1 && /NOT PURE core\/README\.md is marked executable, which the core at [0-9a-f]{40} does not mark it/.test(added.out), "a copy that marks executable a file the core does not mark: not pure", added.out);
ok(coreCheck().passed, "  though the core's own check of the copy, which reads no bit, passes it");
const fm = git(p, "config", "core.fileMode");
git(p, "config", "core.fileMode", "false");
const again = node(p, "core/scripts/sync.mjs", B);
git(p, "config", "core.fileMode", fm);
ok(again.status === 0 && mode("core/scripts/work-saved.sh") === "100755" && mode("core/README.md") === "100644" && mode("core/scripts/sync.mjs") === "100644",
  "the sync run again at the same pin, where git records no executable bit, stages each the core marks and takes off one it does not, read from the core's tree", `${again.out}\n${git(p, "ls-files", "-s", "core/scripts")}`);
git(p, "add", "-A");
if (process.platform !== "win32") ok(mode("core/scripts/work-saved.sh") === "100755" && mode("core/README.md") === "100644", "  and a `git add` after it, where git reads the bit from the disk, keeps them", git(p, "ls-files", "-s", "core/scripts/work-saved.sh", "core/README.md"));
git(p, "commit", "-q", "-m", "the bits recorded");
const recorded = pure();
ok(recorded.status === 0, "  and that sync is pure", recorded.out);
git(p, "reset", "-q", "--hard", LEGIT);

// a tool's own parts (#2370): main holds Kiro's as a kit from before it wrote them into every project, in one that uses
// no Kiro; the sync that takes them out, as the process does, is not pure, whether the project uses the tool being a
// reading the proof's scratch project can make otherwise than its checkout; nor the deletion of one the project
// changed, which the process leaves, nor of one in a project that uses Kiro, whose sync that keeps them is pure, as is
// one that takes out each form of a skill whose module that project leaves out, the kit writing it for no tool, save
// where its "Modules:" list is bare
const STEERING = ".kiro/steering/core.md", HOOK = ".kiro/hooks/work-saved.json", KIRO_SKILL = ".kiro/skills/core-tasks-reviews/SKILL.md";
const NOT_TAKEN = f => new RegExp(`NOT PURE[^\\n]*${f.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}: deleted, a part of a tool's own [(]kit-tool-parts[.]mjs, or a skill under [.]kiro/skills/ the kit still writes for a project that uses its tool[)], whose deletion is never proved here`, "u");
git(p, "checkout", "-q", "-B", "main-kiro", base);
{
  // (written by the kit of main's own copy for a project whose manifest names Kiro in its "Tools" table, the row then gone)
  const plain = read(p, "core-manifest.md");
  write(p, "core-manifest.md", `${plain}\n## Tools\n| Role | Preferred | When it is not at hand |\n| --- | --- | --- |\n| builder | Kiro | Claude |\n`);
  converged(false);
  write(p, "core-manifest.md", plain);
}
git(p, "add", "-A");
git(p, "commit", "-q", "-m", "Kiro's parts, as a kit that wrote every tool's wrote them");
const kiroMain = git(p, "rev-parse", "HEAD");
ok([STEERING, HOOK, KIRO_SKILL].every(f => fs.existsSync(path.join(p, f))), "a project's main that holds Kiro's parts, as a kit from before #2370 wrote every project");
// (the sync's files over main's, the workflows as main holds them, then the process, as `drops` above)
const parts = (what, onMain, change, isPure, said, to = () => { git(p, "checkout", "-q", LEGIT, "--", "."); git(p, "checkout", "-q", kiroMain, "--", ".github/workflows/"); return converged(false); }) => {
  git(p, "checkout", "-q", "-B", "main-parts", kiroMain);
  onMain();
  git(p, "add", "-A");
  git(p, "commit", "-q", "--allow-empty", "-m", "main, as the case holds it");
  git(p, "push", "-q", "-f", "origin", "HEAD:refs/heads/main");
  git(p, "checkout", "-q", "-B", "sync-parts");
  const taken = to();
  change();
  git(p, "add", "-A");
  git(p, "commit", "-q", "-m", "the sync");
  const r = pure();
  ok(isPure ? r.status === 0 && said.test(taken) : r.status === 1 && said.test(r.out), `${what}: ${isPure ? "" : "not "}pure`, `${taken.slice(-700)}\n${r.out}`);
  git(p, "push", "-q", "-f", "origin", `${base}:main`);
  git(p, "checkout", "-q", "sync");
  git(p, "reset", "-q", "--hard", LEGIT);
  git(p, "clean", "-q", "-fd");
};
const MINE = ".kiro/steering/mine.md", mine = () => write(p, MINE, "# Mine\n\nThe project's own steering.\n");
parts("a sync that takes out Kiro's parts, in a project that uses no Kiro", () => {}, () => {}, false, new RegExp([STEERING, HOOK, KIRO_SKILL].map(f => `(?=[\\s\\S]*${NOT_TAKEN(f).source})`).join(""), "su"));
parts("  the deletion of one the project changed, which the process leaves", () => write(p, STEERING, `${read(p, STEERING)}\nA line of the project's own.\n`), () => fs.rmSync(path.join(p, STEERING)), false, NOT_TAKEN(STEERING));
parts("  the deletion of one in a project that uses Kiro, by a file of its own in Kiro's folder", mine, () => fs.rmSync(path.join(p, HOOK)), false, NOT_TAKEN(HOOK));
parts("  and that project's sync, which keeps them", mine, () => {}, true, /^(?![\s\S]*\.kiro\/)/u);
parts("  the deletion there of a Kiro skill whose module the project takes", mine, () => fs.rmSync(path.join(p, KIRO_SKILL)), false, NOT_TAKEN(KIRO_SKILL));
// (that project's manifest leaving out the module of KIRO_SKILL, on main and so at the head: the process takes out its
// skill in each form, Kiro's among them, as it takes out any module's the project no longer takes)
const leaves = () => write(p, "core-manifest.md", read(p, "core-manifest.md").replace("Modules: all.", "Modules: `tasks/bugs.md`.\nNot taken: `tasks/reviews.md` (a test leaves it out)."));
const SKILL_FORMS = FORMS.map(form => form.to("core-tasks-reviews"));
const leftWithout = () => { git(p, "checkout", "-q", LEGIT, "--", "."); git(p, "checkout", "-q", kiroMain, "--", ".github/workflows/"); leaves(); return converged(false); };
parts("  and its sync that takes out each form of the skill of a module it leaves out", () => { mine(); leaves(); }, () => ok(SKILL_FORMS.every(f => !fs.existsSync(path.join(p, f))), "  (the process takes out each form of that skill)", SKILL_FORMS.join(" ")), true, /[\s\S]*/u, leftWithout);
// (the same with the list written bare, which the core's process has read otherwise at one pin than at another: no form
// of that skill's deletion is proved)
const leavesBare = () => write(p, "core-manifest.md", read(p, "core-manifest.md").replace("Modules: `tasks/bugs.md`.", "Modules: bugs."));
const BARE = f => `(?=[\\s\\S]*NOT PURE[^\\n]*${f.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}: a skill, where the manifest's "Modules:" line is a bare list)`;
parts("  nor, that list written bare, the sync that takes out each form of that skill", () => { mine(); leaves(); leavesBare(); }, () => {}, false, new RegExp(SKILL_FORMS.map(BARE).join(""), "su"), () => { const taken = leftWithout(); leavesBare(); return taken; });
// (that file tracked though the project's .gitignore matches it, which the sync keeps as main holds it: git lists it in
// the project's checkout, so the process reads Kiro as used, and the proof reads the project so too)
const ignoredMine = () => { mine(); fs.appendFileSync(path.join(p, ".gitignore"), `${MINE}\n`); git(p, "add", "-f", MINE); };
const keptIgnore = () => { git(p, "checkout", "-q", LEGIT, "--", "."); git(p, "checkout", "-q", "main-parts", "--", ".github/workflows/", ".gitignore"); return converged(false); };
parts("  nor where that file is one the project's .gitignore matches, tracked all the same", ignoredMine, () => fs.rmSync(path.join(p, HOOK)), false, NOT_TAKEN(HOOK), keptIgnore);
// (a pin from before #2370, whose tree holds no entry of the sync notes for it: its kit wrote every tool's parts into
// every project, so the proof renders it with every tool; a sync to it that keeps them is pure, one that takes them
// out is not. The core's main gains that commit here, after every other case)
for (const f of [PARTS_BY_USE, PARTS_BY_USE.replace("setup/sync-notes/", "scripts/steps/").replace(/\.md$/u, ".mjs"), PARTS_BY_USE.replace("setup/sync-notes/", "scripts/stages/").replace(/\.md$/u, ".mjs")]) fs.rmSync(path.join(theCore, f));
const BEFORE = commit("as before #2370");
const toBefore = () => { git(p, "checkout", "-q", LEGIT, "--", "."); const r = node(p, "core/scripts/sync.mjs", BEFORE); return `${r.status}\n${r.out}`; };
parts("a sync to a pin from before #2370 that keeps Kiro's parts, as that pin's kit wrote them into every project", () => {}, () => git(p, "checkout", "-q", kiroMain, "--", ".kiro"), true, /^0\n/u, toBefore);
parts("  and one to that pin that takes them out", () => {}, () => fs.rmSync(path.join(p, ".kiro"), { recursive: true, force: true, ...RETRIED }), false, NOT_TAKEN(STEERING), toBefore);

finish("the sync and the proof that it is pure");
