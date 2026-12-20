// The scratch core, project and proof the sync's tests share (pure-sync-test.mjs and pure-sync-later-test.mjs): a scratch
// copy of the core with a short history on its main (Z, A and B, B the core as it stands here, and a commit off it, SIDE),
// a project whose first copy is made from a clone of the core at A and synced to B (LEGIT), and the proof's runs of it
// (pure, coreCheck, attachedHere) with the stand-ins that let neither script change nor any call reach the network.
// Each test that imports this builds its own, so neither reads what the other left; the counting of assertions is its
// too, finish() printing a test's total.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CORE, OWNER } from "../scripts/core-address.mjs";
import { copyTree, entries } from "../scripts/copy-tree.mjs";
import { checkoutStandIn, ghStandIn, hostSays, scratchDir, scratchEnv } from "../scripts/scratch-core.mjs";
import { runWorkflow } from "../scripts/workflow-run.mjs";

let failed = 0, count = 0;
export const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1200).replace(/\n/g, "\n     ")}`}`); } };
export const finish = what => { console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on ${what}`); process.exitCode = failed ? 1 : 0; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = scratchDir("pure-sync-test-");
const slash = p => p.replace(/\\/g, "/");
const theCore = path.join(tmp, "the-core"), coreRepo = path.join(theCore, ".git"); // (copy-tree.mjs takes the git folder)
// (the test's own programs, git first, are never looked for in the folder they start in, as Windows would by default:
// a case below plants a program there. Node reads this from its own process, never from what a child is given; what
// the scripts under test are given there leaves it out, so each must say it itself)
process.env.NoDefaultCurrentDirectoryInExePath = "1";
const env = scratchEnv(theCore, tmp);
const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }).trim();
const node = (dir, ...args) => { const r = spawnSync(process.execPath, args, { cwd: dir, env, encoding: "utf8" }); return { status: r.status, out: `${r.stdout}${r.stderr}` }; };
const write = (dir, f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
const read = (dir, f) => fs.readFileSync(path.join(dir, f), "utf8");

// ---- the core: Z, A and B on its main, B the core as it stands; a commit off main ----
fs.cpSync(root, theCore, { recursive: true, filter: src => !["/.git", "/node_modules"].some(x => slash(src).endsWith(x)) });
git(theCore, "init", "-q", "-b", "main");
const NOTE_LINE = "- **13 November 2026, a note for the test.** Done when nothing: an entry that B gains over A.\n";
const terms = read(theCore, ".github/workflows/personal-terms.yml");
// (the core's bits, none on Windows' disk)
const x = git(root, "ls-files", "-s", "-z").split("\0").filter(e => e.startsWith("100755 ")).map(e => e.slice(50));
const commit = (message) => { git(theCore, "add", "-A"); git(theCore, "update-index", "--chmod=+x", "--", ...x); git(theCore, "commit", "-q", "--allow-empty", "-m", message); return git(theCore, "rev-parse", "HEAD"); };
write(theCore, "z.md", "only in Z\n");
write(theCore, ".github/workflows/personal-terms.yml", `${terms}# Z\n`);
const bugTmpl = read(theCore, "setup/template/issue-bug.md.tmpl"), Z_LINE = "<!-- as Z's kit writes it -->\n";
write(theCore, "setup/template/issue-bug.md.tmpl", `${bugTmpl}${Z_LINE}`); // (Z's kit writes a file of the core's otherwise: #1246, point 5)
const claudeTmpl = read(theCore, "setup/template/CLAUDE.md.tmpl"), KEPT = "@core/tasks/tools.md\n";
write(theCore, "setup/template/CLAUDE.md.tmpl", claudeTmpl.replace("@core/tools/claude.md\n", `@core/tools/claude.md\n${KEPT}`)); // (and imports a file A's and B's do not: point 4)
const Z = commit("Z");
write(theCore, "setup/template/issue-bug.md.tmpl", bugTmpl);
write(theCore, "setup/template/CLAUDE.md.tmpl", claudeTmpl);
fs.rmSync(path.join(theCore, "z.md"));
write(theCore, ".github/workflows/personal-terms.yml", `${terms}# A\n`);
const A = commit("A");
write(theCore, ".github/workflows/personal-terms.yml", terms);
write(theCore, "setup/sync-notes/999-a-note-for-the-test.md", NOTE_LINE); // (an entry is a file of the folder: #750, point 1)
// (and one whose step reads it done, which the sync gives by its lead alone: #1264, point 2)
write(theCore, "setup/sync-notes/998-a-done-note.md", "- **13 November 2026, a done note.** Done when its step reads so, as it always does.\n");
write(theCore, "scripts/steps/998-a-done-note.mjs", 'import { COST } from "../step-checks.mjs";\n\nexport default { lead: "13 November 2026, a done note", cost: COST.line, check: () => null };\n');
// (and one whose check passes but leaves a part to the review, `partly`, which stays in full: what is left is still asked)
write(theCore, "setup/sync-notes/997-a-partly-note.md", "- **13 November 2026, a partly note.** Its check reads one half; the review reads the other half.\n");
write(theCore, "scripts/steps/997-a-partly-note.mjs", 'import { COST } from "../step-checks.mjs";\n\nexport default { lead: "13 November 2026, a partly note", cost: COST.line, check: () => null, partly: "the other half, read by the review" };\n');
// (and one the manifest's "Differences" leaves undone on purpose, which no check reads done, so it stays in full)
write(theCore, "setup/sync-notes/996-a-declared-note.md", "- **13 November 2026, a declared note.** Asked of every project; this one leaves it undone on purpose.\n");
write(theCore, "scripts/steps/996-a-declared-note.mjs", 'import { COST } from "../step-checks.mjs";\n\nexport default { lead: "13 November 2026, a declared note", cost: COST.line, check: () => "the declared note is not done. Mend: do it" };\n');
write(theCore, "tests/only-in-b-test.mjs", "// a test B gains, which the copy never holds\n"); // (#1361, point 7)
const B = commit("B");
const SIDE = git(theCore, "commit-tree", `${B}^{tree}`, "-p", B, "-m", "off main");
// (packed once: every later fetch, clone and archive of the core reuses the pack, where the loose objects each time are compressed again, which was about half of a run's time in them; #812)
git(theCore, "repack", "-adq");
const SHA = sha => sha.slice(0, 7);

// ---- a project, its first copy made from a clone of the core at A ----
const clone = path.join(tmp, "core-clone");
execFileSync("git", ["clone", "-q", "--no-checkout", "--", ".", clone], { cwd: theCore, stdio: ["ignore", "pipe", "pipe"] });
git(clone, "reset", "-q", "--hard");
git(clone, "checkout", "-q", A);
const origin = path.join(tmp, "project.git"), p = path.join(tmp, "project");
// (the host says the project, and each clone of it, is public, the security-review job's clone by its address on GitHub)
hostSays(origin, false);
hostSays("https://github.com/someone/project.git", false);
git(tmp, "init", "-q", "--bare", "-b", "main", origin);
fs.mkdirSync(p);
git(p, "init", "-q", "-b", "main");
git(p, "remote", "add", "origin", origin);
const manifest = (owner, pin = A) => `# Core manifest\n\nCore: ${CORE} at ${pin}, copied whole under core/ (never edited here).\nFloor: whole. Modules: all.\n\n## Slots\n| Slot | Here |\n| --- | --- |\n| *owner's account* | \`${owner}\` |\n\n## Differences\n\n- "13 November 2026, a declared note": left undone here on purpose.\n`;
write(p, "core-manifest.md", manifest(OWNER));
const first = node(p, path.join(clone, "scripts", "sync.mjs"));
ok(first.status === 0 && first.out.includes("the first copy"), "the first copy: the sync script, run from a clone of the core, writes core/ at the manifest's pin", first.out);
write(p, ".github/workflows/core.yml", `name: core\non:\n  pull_request:\njobs:\n  core:\n    uses: ${CORE}/.github/workflows/core.yml@${A}\n  terms:\n    uses: ${CORE}/.github/workflows/personal-terms.yml@${A}\n    secrets: inherit\n`);
write(p, "README.md", "# A project\n");
git(p, "add", "-A");
git(p, "commit", "-q", "-m", "base");
git(p, "push", "-q", "origin", "main");
const base = git(p, "rev-parse", "HEAD");
ok(entries(git(p, "rev-parse", "HEAD:core"), path.join(p, ".git")) === entries(copyTree(A, coreRepo), coreRepo), "  core/ is the core's tree at A, without the folder it keeps to itself");

// ---- the sync ----
// (a project that follows main takes its newest commit whose checks all passed, as the host lists the runs its push
// started: a gh of the test's own says each passed; floor rule 12, #733. That stand-in is a script Windows does not
// start by its name, so there the sync is given B's full SHA, which takes the same commit; the green reading itself is
// core-moved-test.mjs's)
const greenBin = path.join(tmp, "green-bin");
fs.mkdirSync(greenBin);
fs.writeFileSync(path.join(greenBin, "gh"), `#!/usr/bin/env node\nconst route = process.argv.slice(2).find(x => x.includes("actions/runs")) ?? "";\nif (!route) { console.error("gh: Not Found (HTTP 404)"); process.exit(1); }\nconsole.log(JSON.stringify({ total_count: 1, workflow_runs: [{ name: "tests", path: ".github/workflows/tests.yml", event: "push", status: "completed", conclusion: "success" }] }));\n`, { mode: 0o755 });
const PATHKEY = Object.keys(env).find(k => k.toUpperCase() === "PATH") ?? "PATH";
const greenEnv = { ...env, [PATHKEY]: `${greenBin}${path.delimiter}${env[PATHKEY]}` };
git(p, "checkout", "-q", "-b", "sync");
const s = (r => ({ status: r.status, out: `${r.stdout}${r.stderr}` }))(spawnSync(process.execPath, ["core/scripts/sync.mjs", ...process.platform === "win32" ? [B] : []], { cwd: p, env: greenEnv, encoding: "utf8" }));
const calls = read(p, ".github/workflows/core.yml");
ok(s.status === 0 && s.out.includes(`${SHA(A)} -> ${SHA(B)}`) && read(p, "core-manifest.md") === manifest(OWNER, B), "the sync takes a project that follows main to the core's newest commit, and moves the manifest's pin", s.out);
const copied = git(theCore, "diff", "--name-only", copyTree(A, coreRepo), copyTree(B, coreRepo)).split("\n").filter(Boolean).length;
ok(new RegExp(`${SHA(A)} -> ${SHA(B)} \\(${copied} files? changed`).test(s.out) && copied > 0, "  it counts the files of the copy alone, never one of the tests the core keeps to itself (#1361, point 7)", s.out);
ok(calls.includes(`personal-terms.yml@${B}`) && calls.includes(`core.yml@${A}`) && s.out.includes("personal-terms.yml"), "  it moves a call whose workflow changed, and leaves one whose workflow did not", calls);
ok(s.out.includes("Done when nothing: an entry that B gains over A."), "  and prints the sync notes the core gained between the two pins", s.out);
ok(s.out.includes("- 13 November 2026, a done note: done here, as its step reads.") && !s.out.includes("as it always does"), "  each whose step the new copy reads done here by its lead alone (#1264)", s.out);
ok(s.out.includes("this one leaves it undone on purpose") && !s.out.includes("a declared note: done here"), "  one the manifest's \"Differences\" leaves undone on purpose in full, never told done (#1264)", s.out);
ok(s.out.includes("the review reads the other half") && !s.out.includes("a partly note: done here"), "  one whose check leaves a part to the review in full, though its check passes (#1264)", s.out);
ok(/The core's files and parts written[\s\S]*\.github\/workflows\/look\.yml[\s\S]*For the sync PR's description[\s\S]*Steps not done[\s\S]*Beside a fresh start/.test(s.out),
  "  then, from the copy it wrote, what the core owns written by the one process (#1083), and every step not done, a standing one too, and every difference from a fresh start, for the PR's description", s.out);
ok(/\n(No setting only the owner gives is new since [0-9a-f]{7}: the sitting is not asked again|The settings only the owner gives)/.test(s.out), "  and asks the owner's settings again only where one is new since the old pin, saying so where none is (owner-settings.mjs; #1085)", s.out);
ok(/\nattached: (yes|no, \d+ things? in the way)\s*$/u.test(s.out), "  and ends with the one line that says whether the project then holds the core whole and wired (attached.mjs; #1081)", s.out);
ok(read(p, "AGENTS.md").includes("<!-- The core's part ends. -->") && read(p, ".github/workflows/core.yml") === calls && /Left as the project's[\s\S]*\.github\/workflows\/core\.yml is not the core's/.test(s.out),
  "  the kit's files the project lacked are written (at its first copy already), each call of the core's own files pinned to the new pin, and a workflow of its own that is no kit's is left as it stands and named", s.out);
git(p, "add", "-A");
git(p, "commit", "-q", "-m", "sync");
const LEGIT = git(p, "rev-parse", "HEAD");
ok(entries(git(p, "rev-parse", "HEAD:core"), path.join(p, ".git")) === entries(copyTree(B, coreRepo), coreRepo), "  core/ is now the core's tree at B");

// the proof, from the core at B, and the core's own check of the copy, as GitHub runs core.yml
// (its host's answer as GitHub's job gives it, from the event, for the clone's origin by its address on GitHub, which
// git takes to the bare repository; pure-sync.mjs honours no test's stand-in)
const GH_ORIGIN = "https://github.com/someone/project.git", event = path.join(tmp, "event.json");
fs.writeFileSync(event, JSON.stringify({ repository: { full_name: "someone/project", private: false } }));
git(p, "config", `url.${slash(origin)}.insteadOf`, GH_ORIGIN);
// (GitHub's API through gh, a stand-in that gives the project's open pull requests: by default one whose head is the
// branch's, opened from a branch of the project's own repository, its id the host's number for it; own-head.mjs)
const { env: reviewEnv, ghData, ghLog } = ghStandIn(env, tmp, origin);
const REPO_ID = 4000 + 2, ours = { full_name: "someone/project", id: REPO_ID };
const aPull = (sha, from = ours) => ({ number: 1, head: { sha, repo: from }, base: { sha: base, repo: ours } });
const opens = (pulls = [aPull(git(p, "rev-parse", "HEAD"))]) => fs.writeFileSync(ghData, JSON.stringify(pulls ? { "pulls\\?state=open": pulls } : {}));
const pure = (...args) => {
  git(p, "remote", "set-url", "origin", GH_ORIGIN);
  opens(typeof args[0] === "string" ? undefined : args.shift());
  try {
    const r = spawnSync(process.execPath, [path.join(theCore, "scripts", "pure-sync.mjs"), ...args], { cwd: p, env: { ...reviewEnv, GITHUB_EVENT_PATH: event }, encoding: "utf8" });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  } finally { git(p, "remote", "set-url", "origin", origin); }
};
// A trusted full clone needs its own locked install. The default branch's
// project copy, tested by the workflow below, prepares itself.
const unread = pure();
ok(unread.status === 1 && unread.out.includes("workflow calls unread") && !unread.out.includes("sha=") && unread.out.includes("install.mjs"),
  "the workflow proof needs the trusted YAML reader", unread.out);
const prepared = node(theCore, "scripts/install.mjs");
ok(prepared.status === 0, "the trusted checkout installs its locked workflow reader", prepared.out);
const coreCheck = () => {
  const sha = git(p, "rev-parse", "HEAD");
  git(p, "push", "-q", "-f", "origin", "HEAD:refs/heads/check");
  const github = { event_name: "pull_request", repository: "someone/project", event: { repository: { default_branch: "main", private: false }, pull_request: { base: { sha: base } } } };
  const [job] = runWorkflow(read(theCore, ".github/workflows/core.yml"), { github, base: env, temp: tmp,
    workspace: () => { const ws = fs.mkdtempSync(path.join(tmp, "ws-")); execFileSync("git", ["clone", "-q", "--no-checkout", "--", ".", ws], { cwd: origin, stdio: ["ignore", "pipe", "pipe"] }); git(ws, "checkout", "-q", "--detach", sha); return ws; },
    uses: { "actions/checkout": checkoutStandIn(env, tmp) } });
  return { passed: job.passed, out: job.steps.map(x => x.out).join("") };
};
// (whether the core is attached, as a session runs it on the sync's branch: pure-sync.mjs among its parts, run from the
// core's side, its host's answer as above; #1081)
const attachedHere = pulls => {
  git(p, "remote", "set-url", "origin", GH_ORIGIN);
  opens(pulls);
  try {
    const r = spawnSync(process.execPath, ["core/scripts/attached.mjs"], { cwd: p, env: { ...reviewEnv, GITHUB_EVENT_PATH: event }, encoding: "utf8" });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  } finally { git(p, "remote", "set-url", "origin", origin); }
};
git(p, "push", "-q", "-f", "origin", "HEAD:refs/heads/check");
git(p, "repack", "-adq"); git(tmp, `--git-dir=${origin}`, "repack", "-adq"); // (as the core's above: each check that follows clones these; the push before it puts what they hold into origin first, so keep it)
export { A, B, GH_ORIGIN, KEPT, LEGIT, PATHKEY, REPO_ID, SHA, SIDE, Z, Z_LINE, aPull, attachedHere, base, calls, clone, commit, coreCheck, coreRepo, env, event, first, ghData, ghLog, git, manifest, node, opens, origin, ours, p, pure, read, reviewEnv, root, s, slash, terms, theCore, tmp, write, x };
